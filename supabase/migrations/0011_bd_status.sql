-- Roadmap item 3: the Before Delivery status (docs/SPEC.md → Case → Before
-- Delivery status). Worked out on read in case_overview, like the schedule.

-- ---------------------------------------------------------------- product group
-- 'built_form' = built form and modifications, window from 15 months before
-- delivery; 'pool_landscape' = pools, landscape, outdoor rooms, jetty, SOG,
-- shutters, from 6 months. An admin may set it by hand; otherwise the scope decides.
alter table public.cases add column bd_product_group text
  check (bd_product_group in ('built_form', 'pool_landscape'));

-- A mixed scope takes the longer window, so built-form words are checked first.
-- Anything not recognised is built form (the broad group).
create or replace function public.bd_group_for_scope(p_scope text) returns text
language sql immutable set search_path = public as $$
  select case
    when coalesce(p_scope, '') ~* '(extension|interior|roof ?room|arch|modification)' then 'built_form'
    when coalesce(p_scope, '') ~* '(pool|landscape|softscape|pergola|outdoor|garden room|jetty|sog|shutter|jacuzzi|heater)'
      then 'pool_landscape'
    else 'built_form'
  end
$$;

-- First match wins (spec order).
create or replace function public.bd_status(
  p_status public.case_status, p_poc numeric, p_start date, p_end date, p_target numeric,
  p_today date, p_readiness date, p_revised date
) returns text
language sql immutable set search_path = public as $$
  select case
    when p_start is null or p_end is null then null
    when p_status = 'completed' or p_poc >= 1 then 'completed'
    when p_status = 'hold' then 'hold'
    when p_status in ('cancelled', 'void') then 'cancelled'
    when p_today < p_start and coalesce(p_poc, 0) = 0 then 'not_due'
    when p_readiness is not null and p_readiness < greatest(p_revised, p_end) then 'at_risk'
    when p_poc - p_target > 0.15 then 'ahead'
    when (p_target - p_poc) * greatest(p_end - p_start, 0) > 14 then 'behind'
    else 'on_track'
  end
$$;

-- Same function as 0009, with the product group in the typed list.
create or replace function public.admin_update_case_field(
  p_case_id uuid, p_field text, p_value text, p_note text
) returns void
language plpgsql security definer
set search_path = public
as $$
declare
  v_old text;
  v_imported constant text[] := array[
    'amount_before_vat_egp', 'total_incl_vat_egp', 'agreement_subtotal_egp', 'agreement_total_egp',
    'client_name', 'unit_code', 'quotation_id', 'invoice_date', 'service', 'sector', 'unit_type'];
  v_typed constant text[] := array[
    'stream', 'category', 'fee_type', 'record_class', 'status', 'scope_of_work', 'zone',
    'invoice_paid_on', 'actual_start', 'contractual_duration_days', 'duration_days', 'revised_finish',
    'contractual_revised_finish', 'actual_finish', 'ew_expected_finish', 'client_email',
    'planned_start_set', 'planned_finish_set', 'bd_product_group'];
  v_type text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change this.' using errcode = '42501';
  end if;
  if not (p_field = any (v_imported) or p_field = any (v_typed) or p_field = 'dry_cost_egp') then
    raise exception 'That field cannot be changed here.' using errcode = '23514';
  end if;
  p_value := nullif(btrim(coalesce(p_value, '')), '');

  if p_field = 'dry_cost_egp' then
    select dry_cost_egp::text into v_old from case_financials where case_id = p_case_id;
    insert into case_financials (case_id, dry_cost_egp, dry_cost_source)
    values (p_case_id, p_value::numeric, 'manual')
    on conflict (case_id) do update set dry_cost_egp = excluded.dry_cost_egp, dry_cost_source = 'manual';
    perform public.write_change('case_financials', p_case_id, p_field, v_old, p_value, p_note);
    return;
  end if;

  perform 1 from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  execute format('select %I::text from cases where id = $1', p_field) into v_old using p_case_id;
  if v_old is not distinct from p_value then return; end if;

  select format_type(a.atttypid, a.atttypmod) into v_type
  from pg_attribute a where a.attrelid = 'public.cases'::regclass and a.attname = p_field;

  -- category and fee type move together (table check: fees <=> fee_type set)
  if p_field = 'category' and p_value = 'works' then
    update cases set category = 'works', fee_type = null where id = p_case_id;
  elsif p_field = 'category' and p_value = 'fees' then
    update cases set category = 'fees', fee_type = coalesce(fee_type, public.guess_fee_type(service, scope_of_work), 'other'),
                     status = 'fees' where id = p_case_id;
  elsif p_field = 'fee_type' and p_value is not null then
    update cases set category = 'fees', fee_type = p_value::public.fee_type, status = 'fees' where id = p_case_id;
  else
    execute format('update cases set %I = $1::%s where id = $2', p_field, v_type) using p_value, p_case_id;
  end if;

  if p_field = any (v_imported) then
    update cases set overridden_fields = array(select distinct unnest(overridden_fields || p_field)),
                     value_changed_flag = false
    where id = p_case_id;
  end if;
  perform public.write_change('cases', p_case_id, p_field, v_old, p_value, p_note);
end
$$;


-- ---------------------------------------------------------------- the views
-- case_overview as in 0009, plus the Before Delivery columns at the end.
drop view public.case_schedule;
drop view public.case_overview;
create view public.case_overview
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
              when m.max_contractual is null or m.line_start is null
                   or m.max_contractual = m.line_start then null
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
select (d.cr).*,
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


-- The schedule fields alone (as 0009), with the Before Delivery ones.
create view public.case_schedule
with (security_invoker = true) as
select id as case_id, schedule_duration_days, planned_start, planned_finish, contract_finish,
       max_planned, max_contractual, target_today, pm_target_today, delayed_days,
       contractual_index, project_index, open_agreement_days, project_weight, updates_by,
       bd_group, bd_window_start, bd_window_end, bd_target_today, bd_status, schedule_status
from public.case_overview;

revoke execute on function public.bd_group_for_scope(text) from public, anon;
grant execute on function public.bd_group_for_scope(text) to authenticated, service_role;
revoke execute on function public.bd_status(public.case_status, numeric, date, date, numeric, date, date, date) from public, anon;
grant execute on function public.bd_status(public.case_status, numeric, date, date, numeric, date, date, date) to authenticated, service_role;
