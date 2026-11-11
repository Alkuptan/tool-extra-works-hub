-- Roadmap item 1: calculated schedule fields, worked out on read so they always
-- reflect today's date. The rules are those of the AD workbook (sheet "Main",
-- columns V, Y, AE, AF, AH, AJ, AK, AN, AO, T, U, Q, BC, BJ); the deliberate
-- differences are listed in docs/plans/002-schedule-fields.md.

-- ---------------------------------------------------------------- holidays
create table public.holidays (
  day date primary key,
  name text,
  created_at timestamptz not null default now()
);
alter table public.holidays enable row level security;

create policy holidays_select on public.holidays
  for select using (auth.uid() is not null);
create policy holidays_admin_insert on public.holidays
  for insert with check (public.is_admin());
create policy holidays_admin_update on public.holidays
  for update using (public.is_admin()) with check (public.is_admin());
create policy holidays_admin_delete on public.holidays
  for delete using (public.is_admin());

-- The 2026 list from the workbook's Holidays tab. Names are left for the admin.
insert into public.holidays (day) values
  ('2026-01-01'), ('2026-01-07'), ('2026-01-29'), ('2026-03-21'), ('2026-03-22'),
  ('2026-04-12'), ('2026-04-13'), ('2026-04-25'), ('2026-05-01'), ('2026-05-26'),
  ('2026-05-27'), ('2026-05-28'), ('2026-05-29'), ('2026-05-30'), ('2026-06-16'),
  ('2026-06-30'), ('2026-07-23'), ('2026-08-25'), ('2026-10-06');

create index agreements_quotation_idx on public.agreements (finance_system, quotation_id);

-- ---------------------------------------------------------------- dates set by hand
-- The workbook has planned starts (and a few planned finishes) typed in rather
-- than calculated. An admin may set them, with a note; they replace the rule.
alter table public.cases add column planned_start_set date;
alter table public.cases add column planned_finish_set date;

-- Same function as 0007, with the two new fields in the typed list.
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
    'planned_start_set', 'planned_finish_set'];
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

-- One-time carry-over of the workbook's typed dates (scripts/load-initial-data.ts,
-- brief/data/schedule_overrides.csv). Never replaces a date already set.
create or replace function public.seed_schedule_overrides(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer := 0; r jsonb; v_id uuid; v_ps date; v_pf date; v_old_ps date; v_old_pf date;
begin
  perform public.assert_service_caller();
  for r in select * from jsonb_array_elements(p_rows) loop
    v_ps := csv_date(r ->> 'planned_start'); v_pf := csv_date(r ->> 'planned_finish');
    select id, planned_start_set, planned_finish_set into v_id, v_old_ps, v_old_pf from cases
    where finance_system = csv_text(r ->> 'finance_system') and invoice_id = csv_num(r ->> 'invoice_id')::bigint
    for update;
    continue when v_id is null;
    if v_ps is not null and v_old_ps is null then
      update cases set planned_start_set = v_ps where id = v_id;
      perform public.write_change('cases', v_id, 'planned_start_set', null, v_ps::text, 'Typed in the AD workbook; carried over');
      v_n := v_n + 1;
    end if;
    if v_pf is not null and v_old_pf is null then
      update cases set planned_finish_set = v_pf where id = v_id;
      perform public.write_change('cases', v_id, 'planned_finish_set', null, v_pf::text, 'Typed in the AD workbook; carried over');
      v_n := v_n + 1;
    end if;
  end loop;
  return v_n;
end $$;
revoke execute on function public.seed_schedule_overrides(jsonb) from public, anon, authenticated;
grant execute on function public.seed_schedule_overrides(jsonb) to service_role;

-- ---------------------------------------------------------------- helpers

-- "Today" for every schedule rule: Cairo's date. A test may pin it with
-- set local app.schedule_today = 'YYYY-MM-DD' to compare with a saved workbook.
create or replace function public.schedule_today() returns date
language sql stable set search_path = public as $$
  select coalesce(nullif(current_setting('app.schedule_today', true), '')::date,
                  (now() at time zone 'Africa/Cairo')::date)
$$;

-- Working days from p_from to p_to inclusive: Friday, Saturday and listed
-- holidays off. Whole weeks are counted arithmetically (5 working days each),
-- so a case paid years ago costs the same as one paid last week.
create or replace function public.working_days(p_from date, p_to date) returns integer
language sql stable set search_path = public as $$
  with span as (
    select case when p_to >= p_from then p_to - p_from + 1 else 0 end as n
  )
  select (
    (select (n / 7) * 5 from span)
    + (select count(*) from span,
         generate_series(p_from + (span.n / 7) * 7, p_to, interval '1 day') g(d)
       where span.n > 0 and extract(isodow from g.d) not in (5, 6))
    - (select count(*) from public.holidays h
       where h.day between p_from and p_to and extract(isodow from h.day) not in (5, 6))
  )::integer
$$;

-- Units whose invoices, VAT included, total over 1M EGP within one finance
-- system (as the workbook sums its own sheet: 285 of 289 rows agree).
-- Security definer so the answer does not depend on which cases the caller
-- may read; it returns unit codes only.
create or replace function public.units_over_1m()
returns table (finance_system text, unit_code text)
language sql stable security definer set search_path = public as $$
  select c.finance_system, c.unit_code from public.cases c
  where c.unit_code is not null and c.record_class <> 'historic'
  group by c.finance_system, c.unit_code
  having sum(coalesce(c.total_incl_vat_egp, 0)) > 1000000
$$;

-- Columns T and U of the workbook. p_project adds the project index's extra
-- rule: more than 14 delayed days is Behind whatever the target.
create or replace function public.schedule_index(
  p_status public.case_status, p_stream public.ew_stream, p_category public.case_category,
  p_scope text, p_contractor text, p_planned_start date, p_today date,
  p_target numeric, p_poc numeric, p_delayed numeric, p_finish date, p_project boolean
) returns text
language plpgsql immutable set search_path = public as $$
declare
  v_short boolean := coalesce(p_scope, '') ~* '(tent|sog|shutters|electrical panel|pergola|tap|socket)';
begin
  if p_status in ('void', 'cancelled') then return 'cancelled'; end if;
  if p_stream is distinct from 'after_delivery' or p_category = 'fees'
     or lower(coalesce(p_scope, '')) in ('design fees', 'violation fees', 'storage fees') then
    return null;
  end if;
  if p_status in ('not_started', 'unassigned') then
    return case when p_planned_start is null or p_planned_start > p_today then 'on_schedule' else 'behind' end;
  end if;
  if p_status = 'hold' then return 'hold'; end if;
  if p_status = 'completed' then return 'completed'; end if;
  if lower(coalesce(p_contractor, '')) in ('extra-work department', 'net profit') then return 'on_schedule'; end if;
  if p_target is null then return null; end if;
  if p_target = 1 then return 'delayed'; end if;
  if (v_short and p_finish - p_today <= 15 and p_poc <= p_target)
     or (p_target > p_poc and p_delayed > 14)
     or (p_project and p_delayed > 14) then
    return 'behind';
  end if;
  if (p_target = 0 and p_poc > 0) or (p_target > 0 and p_target < p_poc and p_poc / p_target > 1.15) then
    return 'ahead';
  end if;
  return 'on_schedule';
end $$;

-- ---------------------------------------------------------------- RLS cost
-- Same rules as 0006, written so "sees everything" is asked once per query
-- (an init plan) instead of once per row. can_see_case(x) is inlined as its
-- body. Measured on the full data: an admin's list 1.5 s → 0.05 s.
alter policy cases_select on public.cases
  using ((select public.sees_all_cases()) or public.holds_case(id));
alter policy assignments_select on public.assignments
  using ((select public.sees_all_cases()) or public.holds_case(case_id));
alter policy agreements_select on public.agreements
  using ((select public.sees_all_cases()) or (case_id is not null and public.holds_case(case_id)));
alter policy poc_updates_select on public.poc_updates
  using ((select public.sees_all_cases()) or public.holds_case(case_id));

-- ---------------------------------------------------------------- the views
-- case_overview is re-created with the schedule columns at the end. It is
-- rebuilt from scratch rather than replaced: cases has two new columns, so c.*
-- no longer lines up, and the per-case figures (latest POC, agreement totals,
-- current PMs) are now looked up per case (lateral) instead of through the
-- whole-table views of 0006. Under a PM's RLS those views evaluated the access
-- check on every POC and agreement row of every case before filtering, which
-- doubled with the schedule and passed the 8 s statement timeout.
-- security_invoker: the caller's RLS applies to every table read here.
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
         u.id is not null as unit_found, u.delivery_date, u.handover_date,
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
            else d.pm_names end as updates_by
from delays d;

-- The schedule fields alone, one row per case the caller can read.
create view public.case_schedule
with (security_invoker = true) as
select id as case_id, schedule_duration_days, planned_start, planned_finish, contract_finish,
       max_planned, max_contractual, target_today, pm_target_today, delayed_days,
       contractual_index, project_index, open_agreement_days, project_weight, updates_by
from public.case_overview;

revoke execute on function public.units_over_1m() from public, anon;
grant execute on function public.units_over_1m() to authenticated, service_role;
revoke execute on function public.working_days(date, date) from public, anon;
grant execute on function public.working_days(date, date) to authenticated, service_role;
revoke execute on function public.schedule_today() from public, anon;
grant execute on function public.schedule_today() to authenticated, service_role;
revoke execute on function public.schedule_index(public.case_status, public.ew_stream, public.case_category,
  text, text, date, date, numeric, numeric, numeric, date, boolean) from public, anon;
grant execute on function public.schedule_index(public.case_status, public.ew_stream, public.case_category,
  text, text, date, date, numeric, numeric, numeric, date, boolean) to authenticated, service_role;
