-- A project manager's pages were slow enough to fail on the cloud database:
-- the rule "does the signed-in PM hold this case?" (holds_case) ran as a
-- separate look-up for every row of every table a page reads (cases, progress
-- history, assignments, agreements, ...), tens of thousands of look-ups a page.
--
-- The rule itself does not change: a PM sees a row when they hold its case
-- now (a current or shared assignment with no end date). It is only asked
-- differently: the list of the PM's cases is worked out once per read
-- (my_case_ids) and each row is checked against that list.
-- Admins and viewers are untouched (sees_all_cases, as before).

create or replace function public.my_case_ids()
returns setof uuid
language sql stable security definer
set search_path = public
as $$
  select a.case_id
  from assignments a
  where a.pm_id = public.current_pm_id()
    and a.assignment_type in ('current', 'shared')
    and a.to_date is null
$$;
revoke all on function public.my_case_ids() from public, anon;
grant execute on function public.my_case_ids() to authenticated, service_role;

alter policy cases_select on public.cases
  using ((select public.sees_all_cases()) or id in (select public.my_case_ids()));

alter policy poc_updates_select on public.poc_updates
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy assignments_select on public.assignments
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy agreements_select on public.agreements
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy case_log_select on public.case_log
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy case_holds_select on public.case_holds
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy case_links_select on public.case_links
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy case_requests_select on public.case_requests
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy case_targets_select on public.case_targets
  using (
    (select public.sees_all_cases())
    or (
      case_id in (select public.my_case_ids())
      and exists (
        select 1 from public.target_months m
        where m.month = case_targets.month and m.status = 'issued'
      )
    )
  );

alter policy contractor_targets_select on public.contractor_targets
  using (
    (select public.sees_all_cases())
    or (
      case_id in (select public.my_case_ids())
      and exists (
        select 1 from public.contractor_target_months m
        where m.month = contractor_targets.month and m.status = 'issued'
      )
    )
  );

alter policy gantt_schedules_select on public.gantt_schedules
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));

alter policy newsletter_case_ticks_select on public.newsletter_case_ticks
  using ((select public.sees_all_cases()) or case_id in (select public.my_case_ids()));
