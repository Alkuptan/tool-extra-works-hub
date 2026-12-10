-- 0058_newsletters_saved
-- Saved case figures, step 4 (plan 054): what the newsletter lists read.
--
-- `newsletter_quotations` (0043) asks case_overview for each case's progress,
-- dates, PMs and Before Delivery window; `newsletter_unit_index` groups it by
-- unit. Both are worked out for every case the reader sees on each read: about
-- 1 s each on the live site for a PM with 982 cases, on Newsletters and on Due
-- actions.
--
-- The two views below are the same lists with those seven figures taken from
-- `case_figures` instead. Like `case_saved` (0057) they never name
-- case_overview, and a screen reads them only after `case_figures_settle()`
-- answered true; otherwise it reads the two views of 0043, which stay as they
-- are (the single-case reads and the tests keep using them).

create view public.newsletter_quotations_saved
with (security_invoker = true) as
select
  c.id,
  u.id as unit_id,
  c.case_ref,
  c.finance_system,
  coalesce(c.quotation_id::text, c.case_ref) as quote_number,
  c.invoice_id::text as invoice_number,
  coalesce(c.total_incl_vat_egp, 0::numeric) as invoice_value,
  coalesce(c.scope_of_work, c.service, ''::text) as scope_of_work,
  least(greatest(coalesce(f.poc_current, 0::numeric), 0::numeric), 1::numeric) as progress,
  f.planned_start as planned_start_date,
  f.max_contractual as max_contractual_date,
  case
    when c.status = 'completed'::case_status then 'Completed'::text
    when coalesce(f.poc_current, 0::numeric) >= 1::numeric then 'Completed'::text
    when c.status = 'hold'::case_status then 'Hold'::text
    when c.status = 'in_progress'::case_status then 'In Progress'::text
    else 'Not Started'::text
  end as project_status,
  c.status,
  c.notes,
  coalesce(t.include, c.status <> 'completed'::case_status) as include_in_newsletter,
  c.stream,
  c.zone,
  c.client_name,
  c.client_email,
  f.pm_names as assigned_pm,
  f.bd_window_start,
  greatest(c.revised_finish, f.bd_window_end) as bd_expected_finish,
  u.delivery_date as contractual_delivery_date,
  f.bd_status,
  c.actual_finish,
  c.updated_at
from public.cases c
cross join lateral (select public.unit_id_for_code(c.unit_code) as unit_id offset 0) m
join public.units u on u.id = m.unit_id
left join public.case_figures f on f.case_id = c.id
left join public.newsletter_case_ticks t on t.case_id = c.id
where c.category = 'works'::case_category
  and c.record_class = 'active'::record_class
  and (c.status <> all (array['void'::case_status, 'cancelled'::case_status, 'fees'::case_status]))
  and (c.status <> 'completed'::case_status or c.actual_finish >= (current_date - 30));

comment on view public.newsletter_quotations_saved is
  'newsletter_quotations with the worked-out figures from case_figures. Read only after case_figures_settle() answered true (plan 054).';

create view public.newsletter_unit_index_saved
with (security_invoker = true) as
select
  u.id as unit_id,
  u.unit_code,
  u.project,
  min(q.zone) as zone,
  bool_or(q.stream = 'after_delivery'::ew_stream) as has_after_delivery,
  bool_or(q.stream = 'before_delivery'::ew_stream) as has_before_delivery,
  string_agg(distinct q.assigned_pm, ' / '::text) as assigned_pm,
  count(*)::integer as case_count,
  bool_and(q.project_status = 'Completed'::text) as all_completed
from public.newsletter_quotations_saved q
join public.units u on u.id = q.unit_id
group by u.id, u.unit_code, u.project;

comment on view public.newsletter_unit_index_saved is
  'newsletter_unit_index over newsletter_quotations_saved. Read only after case_figures_settle() answered true (plan 054).';
