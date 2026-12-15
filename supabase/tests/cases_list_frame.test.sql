-- What stands around the cases list, in one read (0067, plan 061 step 5):
-- each part is what its separate read gives, for an admin, a project manager
-- and a viewer. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/cases_list_frame.test.sql
begin;

create or replace function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
end $$;
create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('8d111111-0000-4000-8000-000000000001', 'lf-admin@test.local', '{"full_name":"LF Admin"}'),
  ('8d111111-0000-4000-8000-000000000002', 'lf-pm@test.local', '{"full_name":"LF PM"}'),
  ('8d111111-0000-4000-8000-000000000004', 'lf-viewer@test.local', '{"full_name":"LF Viewer"}');
update public.profiles set role = 'admin' where id = '8d111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '8d111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id, is_active, is_legacy) values
  ('8d222222-0000-4000-8000-00000000000a', 'LF PM', '8d111111-0000-4000-8000-000000000002', true, false),
  ('8d222222-0000-4000-8000-00000000000b', 'LF Idle', null, true, false),
  ('8d222222-0000-4000-8000-00000000000c', 'LF Gone', null, false, false),
  ('8d222222-0000-4000-8000-00000000000d', 'LF Old sheet', null, true, true);
insert into public.teams (id, name) values ('8d444444-0000-4000-8000-000000000001', 'LF Team');
insert into public.zone_teams (zone_key, zone_name, team_id) values ('lf zone', 'LF Zone', '8d444444-0000-4000-8000-000000000001');
insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('8d333333-0000-4000-8000-0000000000a1', 'GS', 990930001, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000, 1140),
  ('8d333333-0000-4000-8000-0000000000a2', 'GS', 990930002, 'after_delivery', 'works', 'not_started', 'Pool', 1000, 1140),
  ('8d333333-0000-4000-8000-0000000000a3', 'GS', 990930003, 'after_delivery', 'works', 'cancelled', 'Jetty', 1000, 1140);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('8d333333-0000-4000-8000-0000000000a1', '8d222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  ('8d333333-0000-4000-8000-0000000000a2', '8d222222-0000-4000-8000-00000000000a', 'current', '2026-03-01'),
  ('8d333333-0000-4000-8000-0000000000a3', '8d222222-0000-4000-8000-00000000000c', 'current', '2026-03-01');
update public.app_settings set value = to_jsonb('2025-06-30'::text) where key = 'legacy_finished_before';

-- each part against its separate read, for one person
create or replace function pg_temp.same_as_separate() returns boolean language sql as $$
  select f -> 'scope' = public.my_pm_scope()
     and f -> 'pms_open' = (select jsonb_agg(jsonb_build_object('id', o.id, 'name', o.name, 'open_cases', o.open_cases) order by o.name)
                            from public.pm_overview o)
     and f -> 'pms_active' = (select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.name) order by p.name)
                              from public.project_managers p where p.is_active and not p.is_legacy)
     and f -> 'contractors' = coalesce((select jsonb_agg(c.name order by c.at)
                                        from public.list_case_contractors() with ordinality as c(name, at)), '[]'::jsonb)
  from (select public.cases_list_frame() as f) x
$$;

set local role authenticated;
select pg_temp.act_as('8d111111-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.same_as_separate(), 'the admin: scope, PMs and contractors as the separate reads give them');
select pg_temp.ok((select f -> 'zone_teams' ->> 'lf zone' = 'LF Team' from (select public.cases_list_frame() as f) x),
  'a zone''s team is named');
select pg_temp.ok((select (select (o ->> 'open_cases')::int from jsonb_array_elements(f -> 'pms_open') o where o ->> 'name' = 'LF PM') = 2
                     and (select (o ->> 'open_cases')::int from jsonb_array_elements(f -> 'pms_open') o where o ->> 'name' = 'LF Gone') = 0
                     and (select (o ->> 'open_cases')::int from jsonb_array_elements(f -> 'pms_open') o where o ->> 'name' = 'LF Idle') = 0
                   from (select public.cases_list_frame() as f) x),
  'each PM with their open cases: two running, none for a cancelled case');
select pg_temp.ok((select exists (select 1 from jsonb_array_elements(f -> 'pms_active') p where p ->> 'name' = 'LF Idle')
                     and not exists (select 1 from jsonb_array_elements(f -> 'pms_active') p where p ->> 'name' in ('LF Gone', 'LF Old sheet'))
                   from (select public.cases_list_frame() as f) x),
  'a case can be given to an active PM, not to one who left or one from an old sheet');
select pg_temp.ok((select (select s ->> 'value' from jsonb_array_elements(f -> 'settings') s where s ->> 'key' = 'legacy_finished_before') = '2025-06-30'
                     and jsonb_array_length(f -> 'settings') = 2
                   from (select public.cases_list_frame() as f) x),
  'the two legacy dates, as set');
select pg_temp.ok((select f -> 'pms_active' = '[]'::jsonb and f - 'pms_active' = public.cases_list_frame() - 'pms_active'
                   from (select public.cases_list_frame(false) as f) x),
  'without the PM list: it is left out, the rest is the same');

-- the zones (projects) for the filter (0075, plan 066): one name whatever the
-- capitals, the spelling most cases carry; a PM gets their own cases' zones
reset role;
insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, zone) values
  ('8d333333-0000-4000-8000-0000000000b1', 'GS', 990930011, 'after_delivery', 'works', 'in_progress', 'Deck', 1000, 1140, 'LF Hill'),
  ('8d333333-0000-4000-8000-0000000000b2', 'GS', 990930012, 'after_delivery', 'works', 'in_progress', 'Deck', 1000, 1140, 'LF Hill'),
  ('8d333333-0000-4000-8000-0000000000b3', 'GS', 990930013, 'after_delivery', 'works', 'in_progress', 'Deck', 1000, 1140, 'LF hill'),
  ('8d333333-0000-4000-8000-0000000000b4', 'GS', 990930014, 'after_delivery', 'works', 'in_progress', 'Deck', 1000, 1140, 'LF Bay');
update public.cases set zone = 'LF Hill' where id = '8d333333-0000-4000-8000-0000000000a1';
set local role authenticated;
select pg_temp.act_as('8d111111-0000-4000-8000-000000000001');
select pg_temp.ok((select (select array_agg(z order by z) from jsonb_array_elements_text(f -> 'zones') z where z ilike 'LF %')
                          = array['LF Bay', 'LF Hill']
                   from (select public.cases_list_frame() as f) x),
  'the admin gets each zone once, in the spelling most cases carry');
select pg_temp.act_as('8d111111-0000-4000-8000-000000000002');
select pg_temp.ok((select (select array_agg(z) from jsonb_array_elements_text(f -> 'zones') z where z ilike 'LF %') = array['LF Hill']
                   from (select public.cases_list_frame() as f) x),
  'a project manager gets the zones of their own cases');

select pg_temp.act_as('8d111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.same_as_separate(), 'a project manager: the same parts under their own read rules');
select pg_temp.ok((select f #>> '{scope,own_name}' = 'LF PM' and not (f #>> '{scope,leads}')::boolean
                   from (select public.cases_list_frame() as f) x),
  'their scope names them');

select pg_temp.act_as('8d111111-0000-4000-8000-000000000004');
select pg_temp.ok(pg_temp.same_as_separate(), 'a viewer: the same parts under their own read rules');

-- signed out: refused
reset role;
set local role anon;
do $$
begin
  begin
    perform public.cases_list_frame();
    raise exception 'FAILED: a signed-out caller read the list frame';
  exception when insufficient_privilege then
    raise notice 'ok   a signed-out caller is refused';
  end;
end $$;

rollback;
