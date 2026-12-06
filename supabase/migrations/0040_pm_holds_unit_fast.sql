-- A PM holding hundreds of cases could not open the newsletter pages: the
-- rule "does this PM hold a case on this unit?" (pm_holds_unit) is asked once
-- per row of newsletter_units, unit_photos and edition_units, and each time it
-- matched every case the PM holds to its unit. With ~600 cases and ~400 rows
-- that passed the 8-second limit and the page failed.
--
-- Same answer, asked from the unit's side: only the cases whose code can match
-- this unit are looked at (found by an index), then checked with the very same
-- matching rule as before (unit_id_for_code).

create index if not exists cases_unit_loose_key on public.cases (public.unit_loose_key(unit_code));

create or replace function public.pm_holds_unit(p_unit_id uuid)
returns boolean
language sql stable security definer
set search_path = public
as $$
  select exists (
    select 1
    from units u
    join cases c on public.unit_loose_key(c.unit_code) = public.unit_loose_key(u.unit_code)
    join assignments a on a.case_id = c.id
    where u.id = p_unit_id
      and public.unit_id_for_code(c.unit_code) = p_unit_id
      and a.pm_id = public.current_pm_id()
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;
