-- 0067_cases_list_frame
-- Plan 061 step 5: what stands around the cases list, in one read.
--
-- Each opening of the cases list asked six separate questions before a row
-- was shown: the person's scope, the zones' teams, the PMs with open cases
-- (the filter), the active PMs (to give a case to), the two legacy dates and
-- the contractors (the filter). Each read costs about a millisecond of
-- processing on the free hosting plan whatever its size (plan 061 step 4).
--
-- This function answers them together: each part is what the separate read
-- gave, under the caller's own read rules (security invoker; `my_pm_scope`
-- and `list_case_contractors` keep their own). Compared part by part before
-- the list was switched, and fixed in cases_list_frame.test.sql.
-- `p_pms`: the active PMs are wanted (an admin or a project manager).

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
    'contractors', coalesce((
      select jsonb_agg(c.name order by c.at)
      from public.list_case_contractors() with ordinality as c(name, at)
    ), '[]'::jsonb)
  )
$$;

revoke all on function public.cases_list_frame(boolean) from public, anon;
grant execute on function public.cases_list_frame(boolean) to authenticated, service_role;
