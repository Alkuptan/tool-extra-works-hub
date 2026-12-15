-- 0075_cases_list_zones
-- Plan 066: the cases list is filtered by project (the case's zone).
--
-- `cases_list_frame` (0067) also gives the zones of the cases the caller may
-- read (security invoker: a PM gets the zones of their own cases), the
-- historic invoices left out as on the list. One name per zone whatever its
-- capitals ("Ancient Hill" and "Ancient hill" are one choice: the spelling
-- most cases carry); the list then matches the zone without minding capitals.
-- The rest of the function is 0067's, word for word.

create or replace function public.cases_list_frame(p_pms boolean default true)
returns jsonb
language sql
stable
security invoker
set search_path = public
as $$
  select jsonb_build_object(
    'scope', public.my_pm_scope(),
    'zone_teams', coalesce((
      select jsonb_object_agg(z.zone_key, t.name)
      from public.zone_teams z
      join public.teams t on t.id = z.team_id
      where t.name is not null and t.name <> ''
    ), '{}'::jsonb),
    'pms_open', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'open_cases', o.open_cases)
                       order by o.name)
      from public.pm_overview o
    ), '[]'::jsonb),
    'pms_active', case when p_pms then coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
      from public.project_managers p
      where p.is_active and not p.is_legacy
    ), '[]'::jsonb) else '[]'::jsonb end,
    'settings', coalesce((
      select jsonb_agg(jsonb_build_object('key', s.key, 'value', s.value))
      from public.app_settings s
      where s.key in ('legacy_finished_before', 'legacy_paid_before')
    ), '[]'::jsonb),
    'zones', coalesce((
      select jsonb_agg(z.name order by lower(z.name))
      from (
        select mode() within group (order by btrim(c.zone)) as name
        from public.cases c
        where c.record_class <> 'historic' and btrim(coalesce(c.zone, '')) <> ''
        group by lower(btrim(c.zone))
      ) z
    ), '[]'::jsonb),
    'contractors', coalesce((
      select jsonb_agg(c.name order by c.at)
      from public.list_case_contractors() with ordinality as c(name, at)
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.cases_list_frame(boolean) from public, anon;
grant execute on function public.cases_list_frame(boolean) to authenticated, service_role;
