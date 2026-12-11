-- 0059_newsletter_unit_rules_fast
-- Who may READ a unit's newsletter rows, asked once per read instead of once
-- per row.
--
-- `newsletter_units`, `unit_photos` and `edition_units` let a PM read the rows
-- of the units they (or, for a team leader, their team's PMs) hold a case on:
-- `can_read_nl_unit(unit_id)` -> `pm_reads_unit(unit_id)` (0045), called for
-- every row. On the live site a PM holding 982 cases waited 1.3 to 1.7 s for
-- each of these reads on the Newsletters screen; the admin, who skips the
-- question, did not.
--
-- `my_nl_unit_ids()` answers the same question from the PM's side, once: the
-- units of the cases held by `my_pm_ids()`. It is the rule of pm_reads_unit
-- turned round: that function accepts a unit when a held case's
-- `unit_id_for_code(unit_code)` is the unit, and this one lists exactly those
-- ids. (Its join on the loose key only narrowed the search: the unit that
-- unit_id_for_code returns always shares the case's loose key.)
--
-- Only the three SELECT rules change, and only in how they ask. Who may write
-- is untouched (`can_write_nl_unit`, asked for the one row written), as are
-- `can_read_nl_unit` / `pm_reads_unit` themselves, which the photo files'
-- rule keeps using. `newsletters.test.sql` compares the old and the new answer
-- for every unit and every kind of person.

create or replace function public.my_nl_unit_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select distinct public.unit_id_for_code(c.unit_code)
  from assignments a
  join cases c on c.id = a.case_id
  where a.pm_id in (select public.my_pm_ids())
    and a.assignment_type in ('current', 'shared')
    and a.to_date is null
$$;

comment on function public.my_nl_unit_ids() is
  'The units whose newsletter rows the caller reads as a PM or team leader: pm_reads_unit asked once for all units (0059).';

revoke all on function public.my_nl_unit_ids() from public, anon;
grant execute on function public.my_nl_unit_ids() to authenticated, service_role;

alter policy newsletter_units_select on public.newsletter_units
  using ((select public.sees_all_cases()) or unit_id in (select public.my_nl_unit_ids()));

alter policy unit_photos_select on public.unit_photos
  using ((select public.sees_all_cases()) or unit_id in (select public.my_nl_unit_ids()));

alter policy edition_units_select on public.edition_units
  using ((select public.sees_all_cases()) or unit_id in (select public.my_nl_unit_ids()));
