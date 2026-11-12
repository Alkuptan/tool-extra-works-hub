-- Review fixes (2026-11-12, plan 012). Each block replaces the latest
-- definition of one function or view, changing only what its comment says.

-- ---------------------------------------------------------------- a PM's access needs an active PM login
-- (a deactivated account, or one changed to another role, no longer holds cases)
create or replace function public.current_pm_id()
returns uuid
language sql security definer stable
set search_path = public
as $$
  select pm.id
  from project_managers pm
  join profiles p on p.id = pm.profile_id
  where pm.profile_id = auth.uid() and pm.is_active
    and p.is_active and p.role = 'project_manager'
$$;

-- ---------------------------------------------------------------- newsletter helpers: signed-in callers only
revoke execute on function public.pm_holds_unit(uuid) from public, anon;
revoke execute on function public.can_read_nl_unit(uuid) from public, anon;
revoke execute on function public.can_write_nl_unit(uuid) from public, anon;
revoke execute on function public.can_write_case(uuid) from public, anon;
revoke execute on function public.case_of_schedule(uuid) from public, anon;
revoke execute on function public.unit_loose_key(text) from public, anon;
grant execute on function public.pm_holds_unit(uuid) to authenticated, service_role;
grant execute on function public.can_read_nl_unit(uuid) to authenticated, service_role;
grant execute on function public.can_write_nl_unit(uuid) to authenticated, service_role;
grant execute on function public.can_write_case(uuid) to authenticated, service_role;
grant execute on function public.case_of_schedule(uuid) to authenticated, service_role;
grant execute on function public.unit_loose_key(text) to authenticated, service_role;

-- ---------------------------------------------------------------- the contractual target is 100% once Max Contractual has passed
-- (a late start after a short contractual end gave 0% and read "Ahead")
create or replace view public.case_overview
with (security_invoker = true) as
with base as (
  select c as cr,
         c.id as case_id, c.status, c.stream, c.category, c.fee_type, c.scope_of_work,
         c.invoice_paid_on, c.actual_start, c.revised_finish, c.contractual_revised_finish,
         c.planned_start_set, c.planned_finish_set, c.amount_before_vat_egp,
         c.contractual_duration_days as cd, c.duration_days,
         lp.poc_current, lp.poc_week_start, lp.poc_entered_at, pp.poc_previous,
         ag.agreement_value_egp, ag.agreement_count, tc.contractor, tc.contractor_serials,
         cp.pm_names, cp.pm_ids,
         u.id is not null as unit_found, u.delivery_date, u.handover_date, u.readiness_date,
         c.bd_product_group, fp.first_progress_week,
         lower(coalesce(u.status, '')) in ('handover', 'ho to client', 'handed-over', 'handedover') as handed,
         coalesce(lp.poc_current, 0) as poc,
         ag.agreement_count is not null as has_agreement,
         coalesce(ag.agreement_value_egp, 0) as agreement_value,
         ap.max_period,
         ov.unit_code is not null as unit_over_1m,
         case lower(coalesce(c.scope_of_work, ''))
           when 'outdoor room' then 60 when 'unit extension' then 70 when 'roof room' then 70
           when 'landscape works' then 70 when 'swimming pool' then 80 when 'sog' then 15
           when 'shutters' then 25 when 'jetty' then 25 when 'arch. modifications' then 80
           else 0 end as scope_days,
         public.schedule_today() as today
  from public.cases c
  left join public.units u on u.unit_code = c.unit_code
  left join lateral (
    select p.poc as poc_current, p.week_start as poc_week_start, p.entered_at as poc_entered_at
    from public.poc_updates p where p.case_id = c.id
    order by p.entered_at desc limit 1
  ) lp on true
  left join lateral (
    select p.poc as poc_previous
    from public.poc_updates p where p.case_id = c.id
    order by p.entered_at desc offset 1 limit 1
  ) pp on true
  left join lateral (
    select sum(a.total * coalesce(a.rate, 1)) as agreement_value_egp,
           nullif(count(*), 0) as agreement_count
    from public.agreements a where a.case_id = c.id
  ) ag on true
  -- the contractor holding the largest share of the agreement value
  left join lateral (
    select a.subcontractor as contractor,
           string_agg(a.subcontract_serial, ', ' order by a.agreement_id) as contractor_serials
    from public.agreements a where a.case_id = c.id
    group by a.subcontractor
    order by sum(a.total * coalesce(a.rate, 1)) desc nulls last, a.subcontractor
    limit 1
  ) tc on true
  left join lateral (
    select string_agg(pm.name, ' / ' order by a.assignment_type, pm.name) as pm_names,
           array_agg(pm.id) as pm_ids
    from public.assignments a
    join public.project_managers pm on pm.id = a.pm_id
    where a.case_id = c.id and a.to_date is null and a.assignment_type in ('current', 'shared')
  ) cp on true
  left join lateral (
    select max(coalesce(a.period_days, 0)) as max_period
    from public.agreements a
    where a.finance_system = c.finance_system and a.quotation_id = c.quotation_id
  ) ap on true
  left join public.units_over_1m() ov on ov.finance_system = c.finance_system and ov.unit_code = c.unit_code
  left join lateral (
    select min(p.week_start) as first_progress_week
    from public.poc_updates p where p.case_id = c.id and p.poc > 0
  ) fp on true
),
dates as (
  select b.*,
         -- column Y, as its saved values show it (765 of 825 rows): the longest
         -- agreement period for the quotation; else the scope's default; else
         -- contractual duration − 30, at least 30. Never above the contractual
         -- duration. (The formula text reads as a MAX with cd − 30, but the
         -- workbook's values do not follow that.)
         coalesce(
           case when b.cd is not null then least(b.cd,
             case when b.max_period > 0 then b.max_period
                  when b.scope_days > 0 then b.scope_days
                  else greatest(b.cd - 30, 30) end) end,
           b.duration_days, b.cd) as duration,
         -- column V; a planned start set by hand wins
         case
           when b.planned_start_set is not null then b.planned_start_set
           when not b.unit_found then b.invoice_paid_on + 30
           when b.stream = 'before_delivery' then
             case when b.handed then null
                  else greatest(b.invoice_paid_on + 30, (b.delivery_date - interval '6 months')::date) end
           when b.stream = 'after_delivery' then
             case when b.handed then
                    case when b.handover_date is null then b.invoice_paid_on + 30
                         else greatest(b.invoice_paid_on + 30, b.handover_date + 30) end
                  when b.handover_date is null or b.today > b.handover_date then b.today + 30
                  else b.handover_date + 30 end
         end as planned_start
  from base b
),
finishes as (
  select d.*,
         case when d.stream = 'after_delivery' then d.planned_start + d.cd else d.delivery_date end as contract_finish
  from dates d
),
planned as (
  select f.*,
         case when f.planned_finish_set is not null then f.planned_finish_set
              when f.stream = 'before_delivery' then f.contract_finish - 30
              else f.planned_start + f.duration end as planned_finish,
         case when f.actual_start > f.planned_start + 30 then f.actual_start else f.planned_start end as line_start
  from finishes f
),
maxes as (
  select p.*,
         greatest(p.revised_finish, p.planned_finish) as max_planned,
         greatest(p.contractual_revised_finish, p.contract_finish) as max_contractual
  from planned p
),
targets as (
  select m.*,
         case when m.status in ('not_started', 'unassigned', 'cancelled') then 0
              when m.max_planned is null or m.line_start is null then null
              when m.today >= m.max_planned then 1
              when m.max_planned - m.line_start <= 0 then 1
              else greatest(0, least(1, (m.today - m.line_start)::numeric / (m.max_planned - m.line_start)))
         end as pm_target_today,
         case when m.status in ('not_started', 'unassigned', 'cancelled') then 0
              when m.max_contractual is null or m.line_start is null then null
              when m.today >= m.max_contractual then 1
              when m.max_contractual <= m.line_start then 1
              else greatest(0, least(1, (m.today - m.line_start)::numeric / (m.max_contractual - m.line_start)))
         end as target_today
  from maxes m
),
delays as (
  select t.*,
         case when t.status in ('completed', 'hold') then 0
              when t.revised_finish is not null then
                case when t.today > t.revised_finish then (t.today - t.revised_finish)::numeric
                     when t.planned_finish is null then 0
                     else greatest((t.pm_target_today - t.poc) * t.duration, 0) end
              when t.planned_finish is null then null
              when t.today > t.planned_finish then (t.today - t.planned_finish)::numeric
              else greatest((t.pm_target_today - t.poc) * t.duration, 0)
         end as delayed_days
  from targets t
),
bd_window as (
  select d.*,
         case when d.stream = 'before_delivery' and d.category = 'works'
              then coalesce(d.bd_product_group, public.bd_group_for_scope(d.scope_of_work)) end as bd_group
  from delays d
),
bd_dates as (
  select w.*,
         case when w.bd_group is not null and w.delivery_date is not null then
           coalesce(w.actual_start, w.first_progress_week,
                    (w.delivery_date - case w.bd_group when 'built_form' then interval '15 months'
                                                      else interval '6 months' end)::date)
         end as bd_window_start,
         case when w.bd_group is not null then w.delivery_date - 30 end as bd_window_end
  from bd_window w
),
bd_target as (
  select b.*,
         case when b.bd_window_start is null or b.bd_window_end is null then null
              when b.bd_window_end <= b.bd_window_start then case when b.today >= b.bd_window_end then 1 else 0 end
              else greatest(0, least(1, (b.today - b.bd_window_start)::numeric / (b.bd_window_end - b.bd_window_start)))
         end as bd_target_today
  from bd_dates b
)
select (d.cr).id,
       (d.cr).finance_system,
       (d.cr).invoice_id,
       (d.cr).case_ref,
       (d.cr).quotation_id,
       (d.cr).invoice_date,
       (d.cr).client_id,
       (d.cr).client_name,
       (d.cr).igouna_unit_id,
       (d.cr).unit_code,
       (d.cr).sector,
       (d.cr).unit_type,
       (d.cr).service,
       (d.cr).subtotal_currency,
       (d.cr).vat_currency,
       (d.cr).total_currency,
       (d.cr).rate,
       (d.cr).discount,
       (d.cr).amount_before_vat_egp,
       (d.cr).total_incl_vat_egp,
       (d.cr).agreement_subtotal_egp,
       (d.cr).agreement_total_egp,
       (d.cr).igouna_completion_ratio,
       (d.cr).igouna_completion_date,
       (d.cr).in_igouna_report,
       (d.cr).placeholder_invoice_number,
       (d.cr).stream,
       (d.cr).category,
       (d.cr).fee_type,
       (d.cr).record_class,
       (d.cr).status,
       (d.cr).sheet_status,
       (d.cr).scope_of_work,
       (d.cr).zone,
       (d.cr).invoice_paid_on,
       (d.cr).actual_start,
       (d.cr).contractual_duration_days,
       (d.cr).duration_days,
       (d.cr).revised_finish,
       (d.cr).contractual_revised_finish,
       (d.cr).actual_finish,
       (d.cr).ew_expected_finish,
       (d.cr).client_email,
       (d.cr).handover_email_status,
       (d.cr).hold_reason,
       (d.cr).action_required,
       (d.cr).notes,
       (d.cr).overridden_fields,
       (d.cr).value_changed_flag,
       (d.cr).first_batch_id,
       (d.cr).last_batch_id,
       (d.cr).created_at,
       (d.cr).updated_at,
       (d.cr).planned_start_set,
       (d.cr).planned_finish_set,
       (d.cr).bd_product_group,
       d.poc_current,
       d.poc_previous,
       d.poc_week_start,
       d.poc_entered_at,
       d.agreement_value_egp,
       d.agreement_count,
       d.contractor,
       d.contractor_serials,
       d.pm_names,
       d.pm_ids,
       case when d.category = 'works' and d.amount_before_vat_egp is not null
            then (1 - coalesce(d.poc_current, 0)) * d.amount_before_vat_egp end as backlog_egp,
       d.duration as schedule_duration_days,
       d.planned_start,
       d.planned_finish,
       d.contract_finish,
       d.max_planned,
       d.max_contractual,
       d.target_today,
       d.pm_target_today,
       d.delayed_days,
       public.schedule_index(d.status, d.stream, d.category, d.scope_of_work, d.contractor,
         d.planned_start, d.today, d.target_today, d.poc, d.delayed_days, d.max_contractual, false)
         as contractual_index,
       public.schedule_index(d.status, d.stream, d.category, d.scope_of_work, d.contractor,
         d.planned_start, d.today, d.pm_target_today, d.poc, d.delayed_days, d.max_planned, true)
         as project_index,
       case when d.category = 'works' and not d.has_agreement and d.invoice_paid_on is not null
            then public.working_days(d.invoice_paid_on, d.today + 1) - 1 end as open_agreement_days,
       case when d.agreement_value < 100000 then 1 when d.agreement_value < 500000 then 2
            when d.agreement_value < 1000000 then 3 else 4 end as project_weight,
       case when d.status in ('hold', 'cancelled', 'completed', 'void') or d.fee_type = 'design'
                 or lower(coalesce(d.scope_of_work, '')) = 'design fees' then 'No need'
            when d.unit_over_1m then 'PC Team'
            else d.pm_names end as updates_by,
       d.bd_group,
       d.bd_window_start,
       d.bd_window_end,
       d.bd_target_today,
       public.bd_status(d.status, d.poc, d.bd_window_start, d.bd_window_end, d.bd_target_today,
                        d.today, d.readiness_date, d.revised_finish) as bd_status,
       -- one column for the All cases list: the contractual index for After
       -- Delivery, the Before Delivery status for Before Delivery
       coalesce(
         public.schedule_index(d.status, d.stream, d.category, d.scope_of_work, d.contractor,
           d.planned_start, d.today, d.target_today, d.poc, d.delayed_days, d.max_contractual, false),
         public.bd_status(d.status, d.poc, d.bd_window_start, d.bd_window_end, d.bd_target_today,
           d.today, d.readiness_date, d.revised_finish)) as schedule_status
from bd_target d;

-- ---------------------------------------------------------------- progress: the week in El Gouna time; reopening a handed-over case
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
begin
  if not (v_admin or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'fees' then
    raise exception 'Fees have no progress to record.' using errcode = '23514';
  end if;
  if v_case.record_class = 'historic' or v_case.status in ('cancelled', 'void') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_poc is null or p_poc < 0 or p_poc > 1 then
    raise exception 'Progress must be between 0 and 100%%.' using errcode = '23514';
  end if;

  select poc into v_last from poc_updates where case_id = p_case_id order by entered_at desc limit 1;
  if v_last is not null and p_poc < v_last then
    if not v_admin then
      raise exception 'Progress cannot go down. Ask an admin to correct it.' using errcode = '42501';
    end if;
    if p_reason is null or char_length(btrim(p_reason)) < 3 then
      raise exception 'A reason is required to lower the progress.' using errcode = '23514';
    end if;
  end if;

  insert into poc_updates (case_id, week_start, poc, reason, entered_by)
  values (p_case_id, public.week_start_of(public.schedule_today()), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc > 0 and v_case.status = 'not_started' then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, public.schedule_today()) where id = p_case_id;
  elsif p_poc > 0 and p_poc < 1 and v_case.status = 'completed' then
    update cases set status = 'in_progress', actual_finish = null, dlp_end = null where id = p_case_id;
    -- its handover will be due again when the case is back at 100%
    update client_emails
       set undone_at = now(), undone_by = auth.uid(),
           undo_note = 'Progress lowered after the handover: ' || coalesce(btrim(p_reason), '')
     where kind = 'handover' and undone_at is null and p_case_id = any (case_ids);
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;

-- ---------------------------------------------------------------- undo a handover: log only the cases that changed
create or replace function public.undo_email_sent(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare e client_emails%rowtype; v_case uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can undo this.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  select * into e from client_emails where id = p_id and undone_at is null for update;
  if not found then raise exception 'That email is not marked sent.' using errcode = 'P0002'; end if;
  update client_emails set undone_at = now(), undone_by = auth.uid(), undo_note = btrim(p_note) where id = p_id;
  if e.kind = 'handover' then
    foreach v_case in array e.case_ids loop
      update cases set status = 'in_progress', actual_finish = null, dlp_end = null
      where id = v_case and status = 'completed';
      if found then
        perform public.write_change('cases', v_case, 'status', 'completed', 'in_progress', btrim(p_note));
      end if;
    end loop;
  end if;
end $$;

-- ---------------------------------------------------------------- the day 100% was reached, in El Gouna time; read without the schedule
create or replace view public.case_email_status
with (security_invoker = true) as
with tracked as (
  select (value #>> '{}')::date as since from public.app_settings where key = 'emails_tracked_from'
),
reached as (
  select p.case_id, (min(p.entered_at) at time zone 'Africa/Cairo')::date as reached_on
  from public.poc_updates p where p.poc >= 1 group by p.case_id
),
cur as (
  select a.case_id, max(a.from_date) as assigned_on
  from public.assignments a where a.to_date is null and a.assignment_type = 'current'
  group by a.case_id
),
base as (
  select c.id as case_id, c.case_ref, c.unit_code, c.client_name, c.client_email, c.status, c.stream,
         coalesce(c.scope_of_work, c.service) as scope, c.quotation_id, c.pm_names, c.pm_ids,
         c.poc_current, cur.assigned_on, r.reached_on
  -- the cases with their PMs and latest progress, without the schedule
  -- figures (case_overview worked out every case's schedule: 0.56 s per page)
  from (
    select c0.*, cp.pm_names, cp.pm_ids, lp.poc as poc_current
    from public.cases c0
    left join public.case_current_pms cp on cp.case_id = c0.id
    left join lateral (
      select p.poc from public.poc_updates p where p.case_id = c0.id order by p.entered_at desc limit 1
    ) lp on true
  ) c
  left join cur on cur.case_id = c.id
  left join reached r on r.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
)
select b.*, k.kind,
       s.id as email_id, s.sent_on, s.marked_by,
       case when s.id is not null then 'sent' else 'due' end as email_state,
       case when s.id is null then
         public.schedule_today() - case k.kind when 'welcome' then b.assigned_on else b.reached_on end
       end as days_waiting
from base b
cross join (values ('welcome'), ('handover')) k(kind)
left join lateral (
  select e.id, e.sent_on, e.marked_by from public.client_emails e
  where e.kind = k.kind and e.undone_at is null and b.case_id = any (e.case_ids)
  order by e.marked_at desc limit 1
) s on true
where s.id is not null
   or (k.kind = 'welcome' and b.status = 'not_started' and b.assigned_on is not null
       and b.assigned_on >= (select since from tracked))
   or (k.kind = 'handover' and coalesce(b.poc_current, 0) >= 1 and b.status in ('in_progress', 'not_started'));

-- ---------------------------------------------------------------- margin and dry cost for every case (fallback: the agreement value)
create or replace view public.case_margins
with (security_invoker = true) as
select c.id as case_id,
       coalesce(f.dry_cost_egp, at.agreement_value_egp) as dry_cost_egp,
       coalesce(f.dry_cost_source, case when at.agreement_value_egp is not null then 'agreement_total' end) as dry_cost_source,
       c.amount_before_vat_egp,
       at.agreement_value_egp,
       -- before tax on both sides; falls back to the agreement report's
       -- tax-inclusive total only when iGouna gave no subtotal
       case when c.amount_before_vat_egp > 0
                 and coalesce(c.agreement_subtotal_egp, at.agreement_value_egp) is not null
            then (c.amount_before_vat_egp - coalesce(c.agreement_subtotal_egp, at.agreement_value_egp))
                 / c.amount_before_vat_egp end as margin,
       case when c.amount_before_vat_egp > 0 and coalesce(f.dry_cost_egp, at.agreement_value_egp) is not null
            then (c.amount_before_vat_egp - coalesce(f.dry_cost_egp, at.agreement_value_egp))
                 / c.amount_before_vat_egp end as target_margin
from public.cases c
left join public.case_financials f on f.case_id = c.id
left join public.case_agreement_totals at on at.case_id = c.id
-- admin-only, as before (reading case_financials used to be the gate)
where public.is_admin();

-- ---------------------------------------------------------------- dashboard: monthly sales and logs follow the filters
create or replace function public.dashboard(
  p_stream public.ew_stream, p_year integer, p_month integer,
  p_zone text, p_product text, p_contractor text, p_pm uuid
) returns jsonb
language sql stable set search_path = public as $$
  with base_all as (
    select c.*,
           coalesce(nullif(btrim(c.zone), ''), nullif(btrim(c.sector), ''), 'Not set') as d_zone,
           coalesce(initcap(nullif(btrim(c.scope_of_work), '')), case when c.category = 'fees' then 'Fees' end,
                    'Not set') as d_product,
           coalesce(c.contractor, 'Pending agreement') as d_contractor,
           coalesce(c.pm_names, 'Unassigned') as d_pm,
           case when c.stream = 'before_delivery' then c.bd_status else c.contractual_index end as d_schedule
    from case_overview c
    where c.stream = p_stream
  ),
  base as (select * from base_all where record_class <> 'historic'),
  -- the zone / product / contractor / PM filters, without the year and month
  dimmed as (
    select * from base_all b
    where (p_zone is null or b.d_zone = p_zone)
      and (p_product is null or b.d_product = p_product)
      and (p_contractor is null or b.d_contractor = p_contractor)
      and (p_pm is null or p_pm = any (b.pm_ids))
  ),
  filtered as (
    select * from base b
    where (p_year is null or extract(year from b.invoice_date) = p_year)
      and (p_month is null or extract(month from b.invoice_date) = p_month)
      and (p_zone is null or b.d_zone = p_zone)
      and (p_product is null or b.d_product = p_product)
      and (p_contractor is null or b.d_contractor = p_contractor)
      and (p_pm is null or p_pm = any (b.pm_ids))
  ),
  open_cases as (
    select * from filtered where status in ('unassigned', 'not_started', 'in_progress', 'hold')
  ),
  breakdown as (
    select dim, name, count(*) as cases, sum(coalesce(amount_before_vat_egp, 0)) as value,
           sum(case when status in ('unassigned', 'not_started', 'in_progress', 'hold')
                    then coalesce(backlog_egp, 0) else 0 end) as active
    from filtered,
         lateral (values ('zone', d_zone), ('product', d_product), ('contractor', d_contractor), ('pm', d_pm)) v(dim, name)
    group by dim, name
  ),
  months as (select generate_series(1, 12) as m),
  y as (select coalesce(p_year, extract(year from public.schedule_today())::integer) as yr),
  sales as (
    -- sales: the register's invoices of the month, before VAT, historic included
    select extract(month from c.invoice_date)::integer as m, sum(c.amount_before_vat_egp) as sales
    from dimmed c, y
    where extract(year from c.invoice_date) = y.yr
    group by 1
  ),
  logs as (
    select extract(month from l.logged_on)::integer as m,
           count(*) filter (where l.kind in ('baseline', 'update')) as updates,
           count(*) filter (where l.kind = 'appreciation') as appreciations,
           count(*) filter (where l.kind = 'escalation') as escalations
    from case_log l, y
    where l.removed_at is null and extract(year from l.logged_on) = y.yr
      and exists (select 1 from dimmed c where c.unit_code = l.unit_code)
    group by 1
  )
  select jsonb_build_object(
    'year', (select yr from y),
    'cases', (select count(*) from filtered),
    'invoice_value', (select coalesce(sum(amount_before_vat_egp), 0) from filtered),
    'agreement_value', (select coalesce(sum(agreement_value_egp), 0) from filtered),
    'active_volume', (select coalesce(sum(backlog_egp), 0) from open_cases),
    'open_cases', (select count(*) from open_cases),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from
                    (select status, count(*) as n from filtered group by status) s),
    'by_schedule', (select coalesce(jsonb_object_agg(coalesce(d_schedule, 'none'), n), '{}') from
                      (select d_schedule, count(*) as n from filtered group by d_schedule) s),
    'breakdown', (select coalesce(jsonb_agg(jsonb_build_object('dim', dim, 'name', name, 'cases', cases,
                                                               'value', value, 'active', active)
                                            order by dim, value desc), '[]') from breakdown),
    'monthly', (select jsonb_agg(jsonb_build_object(
                  'm', months.m,
                  'sales', coalesce(s.sales, 0),
                  'sales_target', t.sales_target,
                  'revenue', f.revenue,
                  'revenue_target', f.revenue_target,
                  'deferred', f.deferred,
                  'gp_revenue', g.revenue,
                  'cogs', g.cogs,
                  'updates', coalesce(l.updates, 0),
                  'appreciations', coalesce(l.appreciations, 0),
                  'escalations', coalesce(l.escalations, 0)) order by months.m)
                from months cross join y
                left join sales s on s.m = months.m
                left join logs l on l.m = months.m
                left join monthly_sales_targets t on t.stream = p_stream and t.month = make_date(y.yr, months.m, 1)
                left join monthly_finance f on f.stream = p_stream and f.month = make_date(y.yr, months.m, 1)
                left join monthly_gross_profit g on g.month = make_date(y.yr, months.m, 1)),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'studied', studied, 'paid', paid)
                                           order by product), '[]')
                 from (select p.product, sum(p.studied) as studied, sum(p.paid) as paid
                       from monthly_product_counts p, y
                       where extract(year from p.month) = y.yr group by p.product) pc),
    'options', jsonb_build_object(
      'zones', (select coalesce(jsonb_agg(distinct d_zone), '[]') from base),
      'products', (select coalesce(jsonb_agg(distinct d_product), '[]') from base),
      'contractors', (select coalesce(jsonb_agg(distinct d_contractor), '[]') from base))
  )
$$;

-- ---------------------------------------------------------------- imports report values kept because an admin changed them
alter table public.import_batches add column if not exists overrides_kept jsonb not null default '[]'::jsonb;
create or replace function public.import_cases_chunk(p_batch_id uuid, p_rows jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_batch import_batches%rowtype;
  r jsonb;
  v_case cases%rowtype;
  v_new cases%rowtype;
  v_added int := 0; v_changed int := 0; v_same int := 0; v_rejected int := 0;
  v_rej jsonb := '[]'::jsonb;
  v_kept jsonb := '[]'::jsonb;
  v_inv bigint;
  v_fee public.fee_type;
  v_fields constant text[] := array[
    'quotation_id', 'invoice_date', 'client_id', 'client_name', 'igouna_unit_id', 'unit_code', 'sector',
    'unit_type', 'service', 'subtotal_currency', 'vat_currency', 'total_currency', 'rate', 'discount',
    'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
    'igouna_completion_ratio', 'igouna_completion_date'];
  f text;
  v_diff boolean;
  v_dry numeric;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  select * into v_batch from import_batches where id = p_batch_id for update;
  if not found or v_batch.finished_at is not null or v_batch.report_type = 'agreement' then
    raise exception 'That import is not open for invoices.' using errcode = '23514';
  end if;

  for r in select public.jsonb_drop_blanks(e) from jsonb_array_elements(p_rows) e
  loop
    begin
      v_inv := nullif(r ->> 'invoice_id', '')::bigint;
      if v_inv is null or v_inv <= 0 then
        raise exception 'no invoice number';
      end if;
      select * into v_case from cases where finance_system = v_batch.finance_system and invoice_id = v_inv for update;

      if not found then
        v_new := jsonb_populate_record(null::cases, r);
        v_fee := public.guess_fee_type(v_new.service, null);
        insert into cases (finance_system, invoice_id, quotation_id, invoice_date, client_id, client_name,
          igouna_unit_id, unit_code, sector, unit_type, service, subtotal_currency, vat_currency, total_currency,
          rate, discount, amount_before_vat_egp, total_incl_vat_egp, agreement_subtotal_egp, agreement_total_egp,
          igouna_completion_ratio, igouna_completion_date, category, fee_type, status, record_class,
          first_batch_id, last_batch_id)
        values (v_batch.finance_system, v_inv, v_new.quotation_id, v_new.invoice_date, v_new.client_id, v_new.client_name,
          v_new.igouna_unit_id, v_new.unit_code, v_new.sector, v_new.unit_type, v_new.service, v_new.subtotal_currency,
          v_new.vat_currency, v_new.total_currency, v_new.rate, v_new.discount, v_new.amount_before_vat_egp,
          v_new.total_incl_vat_egp, v_new.agreement_subtotal_egp, v_new.agreement_total_egp,
          v_new.igouna_completion_ratio, v_new.igouna_completion_date,
          case when v_fee is null then 'works' else 'fees' end::public.case_category, v_fee,
          case when v_fee is null then 'unassigned' else 'fees' end::public.case_status, 'active',
          p_batch_id, p_batch_id)
        returning * into v_case;
        v_added := v_added + 1;
        v_diff := true;
      else
        v_diff := false;
        v_new := jsonb_populate_record(v_case, r);
        foreach f in array v_fields loop
          -- a value an admin changed by hand is kept, and the difference reported
          if (r ? f) and nullif(r ->> f, '') is not null and f = any (v_case.overridden_fields)
             and (to_jsonb(v_new) -> f) is distinct from (to_jsonb(v_case) -> f) then
            if jsonb_array_length(v_kept) < 200 then
              v_kept := v_kept || jsonb_build_object('invoice_id', v_inv, 'field', f,
                'kept', to_jsonb(v_case) -> f, 'file', to_jsonb(v_new) -> f);
            end if;
            if f = 'amount_before_vat_egp' then
              update cases set value_changed_flag = true where id = v_case.id;
            end if;
          end if;
          if (r ? f) and nullif(r ->> f, '') is not null and not (f = any (v_case.overridden_fields)) then
            if (to_jsonb(v_new) -> f) is distinct from (to_jsonb(v_case) -> f) then
              execute format('update cases set %I = ($1).%I where id = $2', f, f) using v_new, v_case.id;
              v_diff := true;
              if f = 'amount_before_vat_egp' and v_case.amount_before_vat_egp is not null then
                update cases set value_changed_flag = true where id = v_case.id;
              end if;
            end if;
          end if;
        end loop;
        if v_diff then
          update cases set last_batch_id = p_batch_id, in_igouna_report = true where id = v_case.id;
          v_changed := v_changed + 1;
        else
          v_same := v_same + 1;
        end if;
      end if;

      -- dry cost: iGouna's figure when given; never replaces a manual one
      v_dry := nullif(r ->> 'dry_cost_egp', '')::numeric;
      if v_dry is not null then
        insert into case_financials (case_id, dry_cost_egp, dry_cost_before_tax_egp, dry_cost_source)
        values (v_case.id, v_dry, nullif(r ->> 'dry_cost_before_tax_egp', '')::numeric, 'igouna')
        on conflict (case_id) do update
          set dry_cost_egp = excluded.dry_cost_egp,
              dry_cost_before_tax_egp = excluded.dry_cost_before_tax_egp,
              dry_cost_source = 'igouna'
          where case_financials.dry_cost_source <> 'manual';
      end if;

      -- agreements that arrived before their invoice
      update agreements set case_id = v_case.id
      where finance_system = v_batch.finance_system and invoice_id = v_inv and case_id is null;
    exception when others then
      v_rejected := v_rejected + 1;
      if jsonb_array_length(v_rej) < 50 then
        v_rej := v_rej || jsonb_build_object('invoice_id', r ->> 'invoice_id', 'reason', sqlerrm);
      end if;
    end;
  end loop;

  update import_batches set
    rows_added = rows_added + v_added, rows_changed = rows_changed + v_changed,
    rows_unchanged = rows_unchanged + v_same, rows_rejected = rows_rejected + v_rejected,
    overrides_kept = (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
                        select e from jsonb_array_elements(overrides_kept || v_kept) e limit 500) t),
    rejected = (select coalesce(jsonb_agg(e), '[]'::jsonb) from (
                  select e from jsonb_array_elements(rejected || v_rej) e limit 200) t)
  where id = p_batch_id;
  return jsonb_build_object('added', v_added, 'changed', v_changed, 'unchanged', v_same, 'rejected', v_rejected,
                            'kept', jsonb_array_length(v_kept));
end
$$;

-- ---------------------------------------------------------------- newsletters: the schedule figures case by case (0.6 s to 0.1 s)
create or replace view public.newsletter_quotations
with (security_invoker = true) as
select c.id,
       u.id as unit_id,
       c.case_ref,
       c.finance_system,
       coalesce(c.quotation_id::text, c.case_ref) as quote_number,
       c.invoice_id::text as invoice_number,
       -- the follow-up sheet's "Value Of Invoice" (DATA-DICTIONARY)
       coalesce(c.total_incl_vat_egp, 0) as invoice_value,
       coalesce(c.scope_of_work, c.service, '') as scope_of_work,
       least(greatest(coalesce(o.poc_current, 0), 0), 1) as progress,
       o.planned_start as planned_start_date,
       o.max_contractual as max_contractual_date,
       case
         when c.status = 'completed' then 'Completed'
         when coalesce(o.poc_current, 0) >= 1 then 'Completed'
         when c.status = 'hold' then 'Hold'
         when c.status = 'in_progress' then 'In Progress'
         else 'Not Started'
       end as project_status,
       c.status,
       c.notes,
       coalesce(t.include, c.status <> 'completed') as include_in_newsletter,
       c.stream,
       c.zone,
       c.client_name,
       c.client_email,
       o.pm_names as assigned_pm,
       o.bd_window_start,
       greatest(c.revised_finish, o.bd_window_end) as bd_expected_finish,
       u.delivery_date as contractual_delivery_date,
       o.bd_status,
       c.actual_finish,
       c.updated_at
from public.cases c
-- matched once per case (a join on the function would test every unit)
cross join lateral (select public.unit_id_for_code(c.unit_code) as unit_id) m
join public.units u on u.id = m.unit_id
-- one case at a time (offset 0 keeps it so): joining the whole view computed every case's schedule first
cross join lateral (select * from public.case_overview o2 where o2.id = c.id offset 0) o
left join public.newsletter_case_ticks t on t.case_id = c.id
where c.category = 'works'
  and c.record_class = 'active'
  and c.status not in ('void', 'cancelled', 'fees')
  and (c.status <> 'completed' or c.actual_finish >= current_date - 30);
