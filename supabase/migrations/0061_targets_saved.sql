-- 0061_targets_saved
-- Saved case figures, plan 054 step 5c: the targets list.
--
-- `month_targets` shows each target with its case's PMs, latest progress and
-- contractor, taken from three views that work them out for every case in the
-- register (`case_current_pms`, `case_latest_poc`, `case_agreement_totals`).
-- Measured on the live site: any one of the three costs next to nothing, all
-- three together make the read 1.0 s for the admin and 0.8 s for a PM, where
-- the plain table answers in 0.25 s. Targets reads it; My cases reads it twice.
--
-- `case_figures` already holds those three values per case (they are
-- case_overview's own: the same PMs, progress and contractor). The twins
-- below take them from there. A screen reads a twin only after
-- `case_figures_settle()` answered true, the original otherwise (DECISIONS
-- 0066). The originals stay: the feeds and the saves use them.

create view public.month_targets_saved
with (security_invoker = true) as
select
  t.month, t.generation, t.case_id, t.stream, t.amount_before_vat_egp, t.current_poc,
  t.deadline_date, t.deadline_pct, t.raised_pct, t.proposal_pct, t.override_pct, t.override_note,
  t.override_by, t.final_pct,
  m.status as month_status,
  c.case_ref,
  c.unit_code,
  coalesce(c.scope_of_work, c.service) as scope,
  c.status as case_status,
  f.pm_names,
  f.pm_ids,
  t.final_pct * t.amount_before_vat_egp as final_egp,
  coalesce(f.poc_current, t.current_poc) as poc_now,
  f.contractor,
  coalesce(h.active, false) as target_hold,
  h.note as target_hold_note
from public.case_targets t
join public.target_months m on m.month = t.month and m.generation = t.generation
join public.cases c on c.id = t.case_id
left join public.case_figures f on f.case_id = t.case_id
left join public.case_target_holds h on h.case_id = t.case_id and h.active;

comment on view public.month_targets_saved is
  'month_targets with PMs, progress and contractor from case_figures. Read only after case_figures_settle() answered true (plan 054).';

-- month_extra_progress (0048/0053) with the PMs and the contractor from
-- case_figures. Everything else is that function's text, unchanged: change
-- the two together (targets.test.sql compares their answers).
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
  where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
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
