-- A team's project managers read and work on the open cases nobody holds in
-- the team's zones; giving a case to someone stays with the leader and the
-- admin (0070, plan 062 step 3). Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/team_unassigned.test.sql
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
create or replace function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % was allowed', p_what;
end $$;
create or replace function pg_temp.c(p_case text) returns uuid language sql as $$
  select ('7b333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
-- the test cases the signed-in person reads, in order
create or replace function pg_temp.reads() returns text language sql as $$
  select coalesce(string_agg(right(id::text, 2), ',' order by id), '') from public.cases where id::text like '7b333333-%'
$$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7b111111-0000-4000-8000-000000000001', 'tu-admin@test.local', '{"full_name":"TU Admin"}'),
  ('7b111111-0000-4000-8000-000000000002', 'tu-leader@test.local', '{"full_name":"TU Leader"}'),
  ('7b111111-0000-4000-8000-000000000003', 'tu-member@test.local', '{"full_name":"TU Member"}'),
  ('7b111111-0000-4000-8000-000000000004', 'tu-viewer@test.local', '{"full_name":"TU Viewer"}'),
  ('7b111111-0000-4000-8000-000000000005', 'tu-other@test.local', '{"full_name":"TU Other"}'),
  ('7b111111-0000-4000-8000-000000000006', 'tu-left@test.local', '{"full_name":"TU Left"}');
update public.profiles set role = 'admin' where id = '7b111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in
  ('7b111111-0000-4000-8000-000000000002', '7b111111-0000-4000-8000-000000000003',
   '7b111111-0000-4000-8000-000000000005', '7b111111-0000-4000-8000-000000000006');
insert into public.teams (id, name, leader_email) values
  ('7b444444-0000-4000-8000-000000000001', 'TU Team A', 'tu-leader@test.local'),
  ('7b444444-0000-4000-8000-000000000002', 'TU Team B', null);
insert into public.project_managers (id, name, team, profile_id, is_active) values
  ('7b222222-0000-4000-8000-00000000000a', 'TU Leader', 'TU Team A', '7b111111-0000-4000-8000-000000000002', true),
  ('7b222222-0000-4000-8000-00000000000b', 'TU Member', ' tu team a ', '7b111111-0000-4000-8000-000000000003', true),
  ('7b222222-0000-4000-8000-00000000000c', 'TU Other', 'TU Team B', '7b111111-0000-4000-8000-000000000005', true),
  ('7b222222-0000-4000-8000-00000000000d', 'TU Left', 'TU Team A', '7b111111-0000-4000-8000-000000000006', false);
insert into public.zone_teams (zone_key, zone_name, team_id) values
  ('tu zone a', 'TU Zone A', '7b444444-0000-4000-8000-000000000001'),
  ('tu zone b', 'TU Zone B', '7b444444-0000-4000-8000-000000000002');

insert into public.cases (id, finance_system, invoice_id, stream, category, status, unit_code, zone, sector,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_date) values
  (pg_temp.c('a1'), 'GS', 990960001, 'after_delivery', 'works', 'unassigned', 'TU-U1', 'TU Zone A', null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('a2'), 'GS', 990960002, 'after_delivery', 'works', 'unassigned', 'TU-U2', null, 'TU zone A', 1000, 1140, '2026-01-01'),
  -- the other team's zone, no zone at all, closed, held by the other team
  (pg_temp.c('b1'), 'GS', 990960003, 'after_delivery', 'works', 'unassigned', 'TU-U3', 'TU Zone B', null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('b2'), 'GS', 990960004, 'after_delivery', 'works', 'unassigned', null, null, null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('b3'), 'GS', 990960005, 'after_delivery', 'works', 'completed', 'TU-U5', 'TU Zone A', null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('b4'), 'GS', 990960006, 'after_delivery', 'works', 'in_progress', 'TU-U6', 'TU Zone A', null, 1000, 1140, '2026-01-01');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('b4'), '7b222222-0000-4000-8000-00000000000c', 'current', '2026-02-01');

set local role authenticated;

-- ---------------------------------------------------------------- reading
select pg_temp.act_as('7b111111-0000-4000-8000-000000000003');
select pg_temp.ok(pg_temp.reads() = 'a1,a2', 'a member reads the open cases nobody holds in the team''s zones (by zone, then sector), nothing else');
select pg_temp.ok(public.holds_case(pg_temp.c('a1')) and not public.holds_case(pg_temp.c('b1'))
                  and not public.holds_case(pg_temp.c('b3')) and not public.holds_case(pg_temp.c('b4')),
  'and may work on those only: not another zone''s, a closed one or one another team holds');
select pg_temp.ok((select (public.my_pm_scope() ->> 'leads')::boolean = false
                     and jsonb_array_length(public.my_pm_scope() -> 'team_ids') = 1),
  'a member leads nobody and belongs to one team');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.reads() = 'a1,a2', 'the leader reads the same, as before');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000005');
select pg_temp.ok(pg_temp.reads() = 'b1,b4', 'a PM of the other team reads their own zone''s unassigned case and their own case');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000006');
select pg_temp.ok(pg_temp.reads() = '', 'a PM who is no longer active reads none of them');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000004');
select pg_temp.ok(not public.holds_case(pg_temp.c('a1')), 'a viewer works on nothing');

-- ---------------------------------------------------------------- working
select pg_temp.act_as('7b111111-0000-4000-8000-000000000003');
select public.record_poc(pg_temp.c('a1'), 0.2, null);
select public.add_case_note(pg_temp.c('a1'), 'Visited the unit');
select pg_temp.ok((select count(*) = 1 from public.poc_updates where case_id = pg_temp.c('a1'))
                  and (select notes like '%Visited the unit%' from public.cases where id = pg_temp.c('a1')),
  'a member records progress and a note on the team''s unassigned case');
select pg_temp.refused($$select public.record_poc(pg_temp.c('b1'), 0.2, null)$$, 'a member records progress on another team''s unassigned case');
select pg_temp.refused($$select public.record_poc(pg_temp.c('b4'), 0.6, null)$$, 'a member records progress on a case another team holds');

-- ---------------------------------------------------------------- assigning
select pg_temp.refused($$select public.assign_case(pg_temp.c('a1'), '7b222222-0000-4000-8000-00000000000b')$$,
  'a member gives the case to themselves');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000002');
select public.assign_case(pg_temp.c('a1'), '7b222222-0000-4000-8000-00000000000a');
select pg_temp.ok((select status = 'in_progress' from public.cases where id = pg_temp.c('a1')),
  'the leader gives it to a PM: its status follows the progress already recorded');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000003');
select pg_temp.ok(pg_temp.reads() = 'a2' and not public.holds_case(pg_temp.c('a1')),
  'once it is someone''s, the other members no longer read it or work on it');
select pg_temp.act_as('7b111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.reads() = 'a1,a2' and public.holds_case(pg_temp.c('a1')), 'the PM who got it (here the leader) keeps it');

rollback;
