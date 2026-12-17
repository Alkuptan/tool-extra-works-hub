-- 0076_added_case_counts_on_targets
-- Plan 067: a case added during the month counts on Targets even when it has
-- no stream, and a handed-over unit with no dates gives its cases a stream.
--
-- Found on the live register (2026-12-17): GS-11438, added on 10 December on a
-- unit marked "Handover" with no delivery and no handover date, took no stream
-- (0039 leaves it empty when the unit has no dates). `month_extra_progress`
-- lists only cases with a stream, so its 85% counted nowhere on Targets, and
-- "Reset and recalculate" could give it no target either. Nine works cases
-- stood like that, six of them added in December; 996 units are handed over
-- with no dates, so every new invoice on one of them would have done the same.

-- ---------------------------------------------------------------- 1. the stream of a handed-over unit
-- 0039's function with one rule more: a unit with no delivery and no handover
-- date whose status says it is handed over is After Delivery, whenever the
-- case was paid. The words are the ones `case_overview` already reads as
-- handed over. A unit with a date keeps the rules by the dates, unchanged.
create or replace function public.stream_by_dates(p_paid date, p_unit_code text)
returns public.ew_stream
language plpgsql stable security definer set search_path = public as $$
declare
  u units%rowtype;
  v_ref date;
begin
  if p_unit_code is null then return null; end if;
  select * into u from units where unit_code = p_unit_code;
  if u.id is null then
    select * into u from units where lower(btrim(unit_code)) = lower(btrim(p_unit_code)) limit 1;
  end if;
  if u.id is null then return null; end if;
  if u.is_legacy_unit then return 'after_delivery'; end if;
  if u.delivery_date is null and u.handover_date is null
     and lower(btrim(coalesce(u.status, ''))) in ('handover', 'ho to client', 'handed-over', 'handedover') then
    return 'after_delivery';
  end if;
  if p_paid is null then return null; end if;
  if u.handover_date is not null and p_paid >= u.handover_date then return 'after_delivery'; end if;
  v_ref := coalesce(u.delivery_date, u.handover_date);
  if v_ref is null then return null; end if;
  if p_paid >= (v_ref - interval '6 months')::date then return 'after_delivery'; end if;
  return 'before_delivery';
end $$;
revoke execute on function public.stream_by_dates(date, text) from public, anon;
grant execute on function public.stream_by_dates(date, text) to authenticated, service_role;

-- The cases already in the register that the rule now answers (the trigger
-- `cases_stream_default` fills an empty stream on any change of the case: this
-- is that change). Historic cases are left as they are.
update public.cases c
set stream = public.stream_by_dates(c.invoice_paid_on, c.unit_code)
where c.stream is null
  and c.category = 'works'
  and c.record_class <> 'historic'
  and public.stream_by_dates(c.invoice_paid_on, c.unit_code) is not null;

-- ---------------------------------------------------------------- 2. progress with no target: a case with no stream too
-- 0053's function without `c.stream is not null`: the progress is the PM's
-- whatever the stream. The page lists such a case with "Not set" and counts it
-- in the list's totals; the two stream boxes cannot hold it.
create or replace function public.month_extra_progress(p_month date)
returns table (
  case_id uuid, case_ref text, unit_code text, scope text, stream public.ew_stream, case_status public.case_status,
  pm_names text, pm_ids uuid[], contractor text, amount_before_vat_egp numeric, poc_start numeric, poc_now numeric
)
language sql stable set search_path = public as $$
  with dated as (
    select p.case_id, p.poc, p.entered_at,
           case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end as day
    from poc_updates p
  ),
  moved as (
    select distinct d.case_id from dated d
    where d.day >= p_month and d.day < (p_month + interval '1 month')::date
  ),
  figures as (
    select m.case_id,
           coalesce((select d.poc from dated d where d.case_id = m.case_id and d.day < p_month
                     order by d.entered_at desc limit 1), 0) as poc_start,
           (select d.poc from dated d where d.case_id = m.case_id and d.day < (p_month + interval '1 month')::date
            order by d.entered_at desc limit 1) as poc_now
    from moved m
  )
  select c.id, c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service), c.stream, c.status,
         cp.pm_names, cp.pm_ids, ag.contractor, c.amount_before_vat_egp, f.poc_start, f.poc_now
  from figures f
  join cases c on c.id = f.case_id
  left join case_current_pms cp on cp.case_id = c.id
  left join case_agreement_totals ag on ag.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
    and f.poc_now > f.poc_start
    -- External furniture is out of Targets: its progress is not counted either (0053)
    and not public.target_excluded(coalesce(c.scope_of_work, c.service))
    and not exists (
      select 1 from case_targets t
      join target_months tm on tm.month = t.month and tm.generation = t.generation
      where t.month = p_month and t.case_id = c.id)
$$;
revoke execute on function public.month_extra_progress(date) from public, anon;
grant execute on function public.month_extra_progress(date) to authenticated;

-- Its twin over the saved figures (0061), with the same change.
create or replace function public.month_extra_progress_saved(p_month date)
returns table (
  case_id uuid, case_ref text, unit_code text, scope text, stream ew_stream,
  case_status case_status, pm_names text, pm_ids uuid[], contractor text,
  amount_before_vat_egp numeric, poc_start numeric, poc_now numeric
)
language sql stable set search_path = public as $$
  with dated as (
    select p.case_id, p.poc, p.entered_at,
           case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end as day
    from poc_updates p
  ),
  moved as (
    select distinct d.case_id from dated d
    where d.day >= p_month and d.day < (p_month + interval '1 month')::date
  ),
  figures as (
    select m.case_id,
           coalesce((select d.poc from dated d where d.case_id = m.case_id and d.day < p_month
                     order by d.entered_at desc limit 1), 0) as poc_start,
           (select d.poc from dated d where d.case_id = m.case_id and d.day < (p_month + interval '1 month')::date
            order by d.entered_at desc limit 1) as poc_now
    from moved m
  )
  select c.id, c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service), c.stream, c.status,
         cf.pm_names, cf.pm_ids, cf.contractor, c.amount_before_vat_egp, f.poc_start, f.poc_now
  from figures f
  join cases c on c.id = f.case_id
  left join case_figures cf on cf.case_id = c.id
  where c.category = 'works' and c.record_class <> 'historic'
    and f.poc_now > f.poc_start
    -- External furniture is out of Targets: its progress is not counted either (0053)
    and not public.target_excluded(coalesce(c.scope_of_work, c.service))
    and not exists (
      select 1 from case_targets t
      join target_months tm on tm.month = t.month and tm.generation = t.generation
      where t.month = p_month and t.case_id = c.id)
$$;

revoke all on function public.month_extra_progress_saved(date) from public, anon;
grant execute on function public.month_extra_progress_saved(date) to authenticated, service_role;
