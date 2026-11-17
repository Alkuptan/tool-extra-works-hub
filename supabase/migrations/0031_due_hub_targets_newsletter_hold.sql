-- 0031_due_hub_targets_newsletter_hold
-- (1) A hold on a unit's newsletter is a mark on the newsletter only.
-- (2) Progress gained this month per case, for My cases.
-- (3) The target views also carry the progress now, so the Targets and
--     Contractor targets pages can show start / now / target / difference.
-- docs/SPEC.md, plan 022. Additive only; no new table.

-- ---------------------------------------------------------------- newsletter hold
-- The PM (or an admin) marks the unit's newsletter as on hold, with a reason.
-- Nothing on the cases changes: not the status, the dates or the targets. A
-- real hold is asked for on the case page (Requests). Written through the
-- existing newsletter_units policies (can_write_nl_unit).
alter table public.newsletter_units
  add column if not exists hold_reason text
    check (hold_reason is null or char_length(btrim(hold_reason)) between 3 and 1000),
  add column if not exists hold_since date,
  add column if not exists hold_by uuid references public.profiles (id);

-- ---------------------------------------------------------------- progress gained this month
-- Per case, for the current month (Cairo): the progress it started the month
-- with, the progress now, and the gain in % and EGP before VAT. The start is
-- the figure the month's issued target was worked out from when there is one,
-- otherwise the last figure dated before the 1st. A figure typed in the tool
-- is dated the day it was typed; one loaded from a sheet, its week.
-- security_invoker: the caller's own RLS on cases, progress and targets.
create view public.case_month_progress
with (security_invoker = true) as
with m as (
  select date_trunc('month', public.schedule_today())::date as month
)
select c.id as case_id,
       m.month,
       coalesce(t.current_poc, s.poc, 0) as poc_start,
       coalesce(l.poc_current, 0) as poc_now,
       greatest(0, coalesce(l.poc_current, 0) - coalesce(t.current_poc, s.poc, 0)) as achieved_pct,
       greatest(0, coalesce(l.poc_current, 0) - coalesce(t.current_poc, s.poc, 0))
         * coalesce(c.amount_before_vat_egp, 0) as achieved_egp,
       t.final_pct as target_pct,
       t.final_pct * t.amount_before_vat_egp as target_egp
from public.cases c
cross join m
left join public.case_latest_poc l on l.case_id = c.id
left join lateral (
  select p.poc from public.poc_updates p
  where p.case_id = c.id
    and (case when p.source = 'tool' then (p.entered_at at time zone 'Africa/Cairo')::date else p.week_start end) < m.month
  order by p.entered_at desc
  limit 1
) s on true
left join lateral (
  select ct.current_poc, ct.final_pct, ct.amount_before_vat_egp
  from public.case_targets ct
  join public.target_months tm on tm.month = ct.month and tm.generation = ct.generation and tm.status = 'issued'
  where ct.case_id = c.id and ct.month = m.month
  limit 1
) t on true;

-- ---------------------------------------------------------------- PM targets: progress now and the contractor
-- Same columns as before (0013), then two more at the end.
create or replace view public.month_targets
with (security_invoker = true) as
select t.month, t.generation, t.case_id, t.stream, t.amount_before_vat_egp, t.current_poc,
       t.deadline_date, t.deadline_pct, t.raised_pct, t.proposal_pct, t.override_pct,
       t.override_note, t.override_by, t.final_pct,
       m.status as month_status,
       c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service) as scope, c.status as case_status,
       cp.pm_names, cp.pm_ids,
       t.final_pct * t.amount_before_vat_egp as final_egp,
       coalesce(l.poc_current, t.current_poc) as poc_now,
       ag.contractor
from public.case_targets t
join public.target_months m on m.month = t.month and m.generation = t.generation
join public.cases c on c.id = t.case_id
left join public.case_current_pms cp on cp.case_id = t.case_id
left join public.case_latest_poc l on l.case_id = t.case_id
left join public.case_agreement_totals ag on ag.case_id = t.case_id;

-- ---------------------------------------------------------------- contractor targets: the PM's figure beside the contractor's
-- Same columns as before (0018), then the PM's progress on the case now, to
-- review the contractor's invoiced progress against it.
create or replace view public.contractor_month_targets
with (security_invoker = true) as
select t.month, t.agreement_id, t.case_id, t.contractor, t.site_engineer, t.value_egp,
       t.current_poc, t.proposal_pct, t.override_pct, t.override_note, t.final_pct,
       greatest(0, t.final_pct - t.current_poc) * t.value_egp as target_egp,
       coalesce(lp.poc, t.current_poc) as progress_now,
       greatest(0, least(t.final_pct, coalesce(lp.poc, t.current_poc)) - t.current_poc) * t.value_egp as achieved_egp,
       m.status as month_status,
       coalesce(a.subcontract_serial, a.agreement_id::text) as agreement_ref,
       a.finance_system,
       c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service) as scope,
       cp.pm_names,
       l.poc_current as pm_poc_now
from public.contractor_targets t
join public.contractor_target_months m on m.month = t.month and m.generation = t.generation
join public.agreements a on a.id = t.agreement_id
join public.cases c on c.id = t.case_id
left join public.agreement_latest_progress lp on lp.agreement_id = t.agreement_id
left join public.case_current_pms cp on cp.case_id = t.case_id
left join public.case_latest_poc l on l.case_id = t.case_id;
