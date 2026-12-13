-- Plan 062 step 3 (owner, 2026-12-13): "the team to see all the unassigned
-- cases for them and work on it", giving a case to someone stays with the
-- team leader and the admin.
--
-- Until now only the team's LEADER read the open cases nobody holds in the
-- team's zones (0054), and nobody but the admin could work on them. Now every
-- project manager of the team reads them and works on them (progress, notes,
-- hold, updates, client emails) until the leader gives the case to someone;
-- from then on it is that person's, as any assigned case.
-- `assign_refusal` and `unassign_case` are not touched: leader and admin.

-- the teams I belong to: the one my PM record names, and the ones I lead
create or replace function public.my_team_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select t.id
  from project_managers me
  join teams t on lower(btrim(t.name)) = lower(btrim(me.team))
  where me.id = public.current_pm_id() and me.is_active
  union
  select public.my_led_team_ids()
$$;

revoke all on function public.my_team_ids() from public, anon;
grant execute on function public.my_team_ids() to authenticated, service_role;

-- reading: as 0054, for the team's members and not only its leader
create or replace function public.my_case_ids()
returns setof uuid
language sql
stable
security definer
set search_path = public
as $$
  select a.case_id from assignments a
  where a.pm_id in (select public.my_pm_ids())
    and a.assignment_type in ('current', 'shared') and a.to_date is null
  union all
  select c.id
  from (select array_agg(t) as teams from public.my_team_ids() t) mine
  join cases c
    on c.category = 'works' and c.record_class <> 'historic'
   and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
  where mine.teams is not null
    and public.zone_team_id(c.zone, c.sector) = any (mine.teams)
    and not exists (select 1 from assignments a where a.case_id = c.id and a.to_date is null
                    and a.assignment_type in ('current', 'shared'))
$$;

-- working on a case: its PM (or their leader), or, while nobody holds it, any
-- project manager of the team its zone belongs to
create or replace function public.holds_case(p_case_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from assignments a
    where a.case_id = p_case_id
      and a.pm_id in (select public.my_pm_ids())
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  ) or exists (
    select 1 from cases c
    where c.id = p_case_id
      and c.category = 'works' and c.record_class <> 'historic'
      and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
      and not exists (select 1 from assignments a where a.case_id = c.id and a.to_date is null
                      and a.assignment_type in ('current', 'shared'))
      and public.zone_team_id(c.zone, c.sector) in (select public.my_team_ids())
  )
$$;

-- the screens ask who I am once: tell them my teams too
create or replace function public.my_pm_scope()
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'own_pm_id', public.current_pm_id(),
    'own_name', (select name from project_managers where id = public.current_pm_id()),
    'leads', exists (select 1 from public.my_pm_ids() x where x is distinct from public.current_pm_id()),
    'pm_ids', coalesce((select jsonb_agg(x) from public.my_pm_ids() x), '[]'::jsonb),
    'led_team_ids', coalesce((select jsonb_agg(x) from public.my_led_team_ids() x), '[]'::jsonb),
    'team_ids', coalesce((select jsonb_agg(x) from public.my_team_ids() x), '[]'::jsonb)
  )
$$;
