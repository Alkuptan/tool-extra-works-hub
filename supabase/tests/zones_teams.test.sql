-- Plan 049 step 5 (0054): a team per zone, team leaders assign within their
-- team, and the import gives a new case to the PMs already on the unit.
-- Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/zones_teams.test.sql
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
  select ('7a333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
create or replace function pg_temp.pms(p_case text) returns text language sql as $$
  select string_agg(pm.name, '+' order by pm.name) from public.assignments a
  join public.project_managers pm on pm.id = a.pm_id
  where a.case_id = pg_temp.c(p_case) and a.to_date is null and a.assignment_type in ('current', 'shared')
$$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a111111-0000-4000-8000-000000000001', 'zt-admin@test.local', '{"full_name":"ZT Admin"}'),
  ('7a111111-0000-4000-8000-000000000002', 'zt-leader@test.local', '{"full_name":"ZT Leader"}'),
  ('7a111111-0000-4000-8000-000000000003', 'zt-mate@test.local', '{"full_name":"ZT Mate"}'),
  ('7a111111-0000-4000-8000-000000000004', 'zt-viewer@test.local', '{"full_name":"ZT Viewer"}');
update public.profiles set role = 'admin' where id = '7a111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('7a111111-0000-4000-8000-000000000002', '7a111111-0000-4000-8000-000000000003');
insert into public.teams (id, name, leader_email) values
  ('7a444444-0000-4000-8000-000000000001', 'ZT Team Z', 'zt-leader@test.local'),
  ('7a444444-0000-4000-8000-000000000002', 'ZT Team Q', null);
insert into public.project_managers (id, name, team, profile_id, is_active) values
  ('7a222222-0000-4000-8000-00000000000a', 'ZT Leader', 'ZT Team Z', '7a111111-0000-4000-8000-000000000002', true),
  ('7a222222-0000-4000-8000-00000000000b', 'ZT Mate', 'ZT Team Z', '7a111111-0000-4000-8000-000000000003', true),
  ('7a222222-0000-4000-8000-00000000000c', 'ZT Other', 'ZT Team Q', null, true),
  ('7a222222-0000-4000-8000-00000000000d', 'ZT Left', 'ZT Team Z', null, false);

insert into public.cases (id, finance_system, invoice_id, stream, category, status, unit_code, zone, sector,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_date) values
  -- nobody holds these
  (pg_temp.c('a1'), 'GS', 990900001, 'after_delivery', 'works', 'unassigned', 'ZT-U1', ' north  BAY zt', null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('a2'), 'GS', 990900002, 'after_delivery', 'works', 'unassigned', 'ZT-U2', 'Elsewhere zt', null, 1000, 1140, '2026-01-01'),
  (pg_temp.c('a3'), 'GS', 990900003, 'after_delivery', 'works', 'unassigned', 'ZT-U3', null, 'Tuban 1 zt', 1000, 1140, '2026-01-01'),
  -- a closed one in the team's zone: not something to give out
  (pg_temp.c('a4'), 'GS', 990900004, 'after_delivery', 'works', 'completed', 'ZT-U4', 'North Bay zt', null, 1000, 1140, '2026-01-01'),
  -- held: by the mate, by the other team, by both
  (pg_temp.c('b1'), 'GS', 990900005, 'after_delivery', 'works', 'in_progress', 'ZT-U5', 'Elsewhere zt', null, 1000, 1140, '2026-02-01'),
  (pg_temp.c('b2'), 'GS', 990900006, 'after_delivery', 'works', 'in_progress', 'ZT-U6', 'North Bay zt', null, 1000, 1140, '2026-02-01'),
  (pg_temp.c('b3'), 'GS', 990900007, 'after_delivery', 'works', 'in_progress', 'ZT-U7', 'Elsewhere zt', null, 1000, 1140, '2026-02-01');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000b', 'current', '2026-02-01'),
  (pg_temp.c('b2'), '7a222222-0000-4000-8000-00000000000c', 'current', '2026-02-01'),
  (pg_temp.c('b3'), '7a222222-0000-4000-8000-00000000000b', 'shared', '2026-02-01'),
  (pg_temp.c('b3'), '7a222222-0000-4000-8000-00000000000c', 'shared', '2026-02-01');

set local role authenticated;

-- ---------------------------------------------------------------- the Zones screen
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_zone_team('North Bay zt', '7a444444-0000-4000-8000-000000000001')$$,
  'a team leader cannot set a zone''s team');
select pg_temp.refused($$insert into public.zone_teams (zone_key, zone_name, team_id) values ('x zt', 'x zt', '7a444444-0000-4000-8000-000000000001')$$,
  'nor write the table directly');
select pg_temp.ok((select count(*) = 2 from public.cases where id::text like '7a333333-%'),
  'before any zone has a team a leader reads only the team''s cases');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select public.set_zone_team('North Bay ZT', '7a444444-0000-4000-8000-000000000002');
select public.set_zone_team('north bay zt ', '7a444444-0000-4000-8000-000000000001');
select public.set_zone_team('Tuban 1 zt', '7a444444-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 2 and bool_and(team_id = '7a444444-0000-4000-8000-000000000001')
                   from public.zone_teams where zone_key like '% zt'),
  'the admin sets a team per zone; the same zone written differently is one row, the last choice wins');
select pg_temp.ok((select open_cases = 2 and all_cases = 3 and team_id is not null
                   from public.list_zone_names() where zone_key = 'north bay zt'),
  'the Zones list counts the cases of a zone, open and all');
select pg_temp.ok(exists (select 1 from public.list_zone_names() where zone_key = 'elsewhere zt' and team_id is null)
                  and exists (select 1 from public.list_zone_names() where zone_key = 'tuban 1 zt'),
  'it lists zones with no team yet, and the sector of a case that has no zone');

-- ---------------------------------------------------------------- what a leader reads
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select array_agg(right(id::text, 2) order by id) = array['a1', 'a3', 'b1', 'b3']
                   from public.cases where id::text like '7a333333-%'),
  'a leader reads the team''s cases and the open cases nobody holds in the team''s zones (by zone, then sector)');
select pg_temp.ok((public.my_pm_scope() -> 'led_team_ids') ? '7a444444-0000-4000-8000-000000000001'
                  and jsonb_array_length(public.my_pm_scope() -> 'pm_ids') = 3,
  'the screens are told which team they lead and whose cases are theirs');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000003');
select pg_temp.ok((select array_agg(right(id::text, 2) order by id) = array['a1', 'a3', 'b1', 'b3']
                   from public.cases where id::text like '7a333333-%'),
  'a PM who leads nothing reads their own cases and the team''s zones'' unassigned ones (0070), not the rest of the team''s');
select pg_temp.refused($$select public.assign_case(pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000a')$$,
  'a PM who leads nothing cannot assign');
select pg_temp.refused($$select public.unassign_case(pg_temp.c('b1'), 'not mine any more')$$,
  'nor unassign');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000004');
select pg_temp.refused($$select public.assign_case(pg_temp.c('a1'), '7a222222-0000-4000-8000-00000000000b')$$,
  'a viewer cannot assign');

-- ---------------------------------------------------------------- what a leader does
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select public.assign_case(pg_temp.c('a1'), '7a222222-0000-4000-8000-00000000000b');
select pg_temp.ok(pg_temp.pms('a1') = 'ZT Mate' and (select status = 'not_started' from public.cases where id = pg_temp.c('a1')),
  'a leader gives an unassigned case of the team''s zone to a PM of the team: Not started');
select public.assign_case(pg_temp.c('a3'), '7a222222-0000-4000-8000-00000000000a');
select pg_temp.ok(pg_temp.pms('a3') = 'ZT Leader', 'also one known by its sector, and to themselves');
select public.assign_case(pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000a');
select pg_temp.ok(pg_temp.pms('b1') = 'ZT Leader', 'a leader reassigns a team case to another PM of the team');
select public.assign_case(pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000b', true);
select pg_temp.ok(pg_temp.pms('b1') = 'ZT Leader+ZT Mate', 'and shares it inside the team');
select pg_temp.refused($$select public.assign_case(pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000c')$$,
  'a leader cannot give a case to a PM of another team');
select pg_temp.refused($$select public.assign_case(pg_temp.c('b1'), '7a222222-0000-4000-8000-00000000000d')$$,
  'nor to a PM who is no longer active');
select pg_temp.refused($$select public.assign_case(pg_temp.c('a2'), '7a222222-0000-4000-8000-00000000000b')$$,
  'a leader cannot take an unassigned case outside the team''s zones');
select pg_temp.refused($$select public.assign_case(pg_temp.c('b2'), '7a222222-0000-4000-8000-00000000000b')$$,
  'nor a case another team holds, even in the team''s zone');
select pg_temp.refused($$select public.assign_case(pg_temp.c('b3'), '7a222222-0000-4000-8000-00000000000a')$$,
  'a case shared with another team is not handed over by a leader');
select pg_temp.refused($$select public.unassign_case(pg_temp.c('b3'), 'taking it off')$$,
  'nor unassigned');
select pg_temp.ok(pg_temp.pms('b3') = 'ZT Mate+ZT Other', 'the shared case kept both PMs');
select public.assign_case(pg_temp.c('b3'), '7a222222-0000-4000-8000-00000000000a', true);
select pg_temp.ok(pg_temp.pms('b3') = 'ZT Leader+ZT Mate+ZT Other', 'but a leader may add a PM of the team to it');
select public.unassign_case(pg_temp.c('a1'), 'back to the team');
select pg_temp.ok(pg_temp.pms('a1') is null and (select status = 'unassigned' from public.cases where id = pg_temp.c('a1'))
                  and exists (select 1 from public.cases where id = pg_temp.c('a1')),
  'a leader takes a case off the team''s PM: Unassigned again, and still on the leader''s list');

-- ---------------------------------------------------------------- the import
reset role;
insert into public.import_batches (id, file_name, report_type, finance_system) values
  ('7a555555-0000-4000-8000-000000000001', 'zt.xlsx', 'invoice_detail', 'GS');
insert into public.cases (id, finance_system, invoice_id, category, status, unit_code, zone, first_batch_id,
                          amount_before_vat_egp, total_incl_vat_egp) values
  -- a new invoice on the unit of b1 (held by Leader + Mate), with no stream yet
  (pg_temp.c('c1'), 'GS', 990900011, 'works', 'unassigned', ' zt-u5 ', 'Elsewhere zt', '7a555555-0000-4000-8000-000000000001', 1000, 1140),
  -- on a unit whose only other case is closed
  (pg_temp.c('c2'), 'GS', 990900012, 'works', 'unassigned', 'ZT-U4', 'North Bay zt', '7a555555-0000-4000-8000-000000000001', 1000, 1140),
  -- on a unit with nothing else
  (pg_temp.c('c3'), 'GS', 990900013, 'works', 'unassigned', 'ZT-U9', null, '7a555555-0000-4000-8000-000000000001', 1000, 1140);
set local role authenticated;
select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.import_finish('7a555555-0000-4000-8000-000000000001')$$, 'only the admin finishes an import');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select public.import_finish('7a555555-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.pms('c1') = 'ZT Leader+ZT Mate' and (select status = 'not_started' from public.cases where id = pg_temp.c('c1')),
  'a new case on a unit with a running case goes to that case''s PMs: Not started');
select pg_temp.ok((select bool_and(note like 'Given by the import: same unit%') from public.assignments where case_id = pg_temp.c('c1')),
  'its history says the import gave it');
select pg_temp.ok(pg_temp.pms('c2') is null and pg_temp.pms('c3') is null
                  and (select bool_and(status = 'unassigned') from public.cases where id in (pg_temp.c('c2'), pg_temp.c('c3'))),
  'a unit with no running case and a new unit stay Unassigned');
select pg_temp.ok((select auto_assigned = 1 and finished_at is not null from public.import_batches where id = '7a555555-0000-4000-8000-000000000001'),
  'the import records how many it gave out');
select public.unassign_case(pg_temp.c('c1'), 'testing a second finish');
select public.import_finish('7a555555-0000-4000-8000-000000000001');
select pg_temp.ok(pg_temp.pms('c1') is null, 'finishing the same import again gives nothing out');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok(exists (select 1 from public.cases where id = pg_temp.c('c2'))
                  and not exists (select 1 from public.cases where id = pg_temp.c('c3')),
  'the leader reads the new unassigned case of the team''s zone, not the one with no zone');

rollback;
