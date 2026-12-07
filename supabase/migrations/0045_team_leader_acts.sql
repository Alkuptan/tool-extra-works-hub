-- Plan 039 (owner, 2026-12-07): a team leader acts on their team's cases too,
-- not only reads them (0044). Every write rule asks holds_case (a case) or
-- pm_holds_unit (a unit's newsletter); both now count the cases of the PMs in
-- my_pm_ids(): the PM's own, and the team's when they lead it. Who did it is
-- still recorded under the person signed in.

create or replace function public.holds_case(p_case_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from assignments a
    where a.case_id = p_case_id
      and a.pm_id in (select public.my_pm_ids())
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;

create or replace function public.pm_holds_unit(p_unit_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from units u
    join cases c on public.unit_loose_key(c.unit_code) = public.unit_loose_key(u.unit_code)
    join assignments a on a.case_id = c.id
    where u.id = p_unit_id
      and public.unit_id_for_code(c.unit_code) = p_unit_id
      and a.pm_id in (select public.my_pm_ids())
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;
