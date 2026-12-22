-- Worked examples for the Before Delivery status (0011, docs/SPEC.md → Before
-- Delivery status). "Today" is pinned to 2026-03-21. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/bd_status.test.sql
begin;
set local app.schedule_today = '2026-03-21';

create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;
create or replace function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
end $$;
create or replace function pg_temp.bd(p_id text) returns public.case_overview language sql as $$
  select * from public.case_overview where id = ('d3333333-0000-4000-8000-0000000000' || p_id)::uuid
$$;

-- ---- grouping from the scope
select pg_temp.ok(public.bd_group_for_scope('Swimming Pool') = 'pool_landscape', 'Swimming Pool: 6-month group');
select pg_temp.ok(public.bd_group_for_scope('Jetty') = 'pool_landscape', 'Jetty: 6-month group');
select pg_temp.ok(public.bd_group_for_scope('SOG') = 'pool_landscape', 'SOG: 6-month group');
select pg_temp.ok(public.bd_group_for_scope('Shutters') = 'pool_landscape', 'Shutters: 6-month group');
select pg_temp.ok(public.bd_group_for_scope('Interiors') = 'built_form', 'Interiors: 15-month group');
select pg_temp.ok(public.bd_group_for_scope('Swimming Pool + Unit Extension') = 'built_form',
  'a mixed scope takes the longer window');
select pg_temp.ok(public.bd_group_for_scope('Something new') = 'built_form', 'an unknown scope is built form');

-- ---- data: one unit delivering 2026-12-31, one ready early (2026-06-01)
insert into public.units (unit_code, status, delivery_date, readiness_date) values
  ('BD-LATE', 'Not Ready Not due', '2026-12-31', null),
  ('BD-READY', 'Not Ready Not due', '2026-12-31', '2026-06-01');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, scope_of_work, invoice_paid_on) values
  ('d3333333-0000-4000-8000-0000000000a1', 'RE', 990500001, 'BD-LATE', 'before_delivery', 'works', 'not_started', 'Swimming Pool', '2026-01-01'),
  ('d3333333-0000-4000-8000-0000000000b1', 'RE', 990500002, 'BD-LATE', 'before_delivery', 'works', 'not_started', 'Unit Extension', '2025-06-01'),
  ('d3333333-0000-4000-8000-0000000000b2', 'RE', 990500003, 'BD-LATE', 'before_delivery', 'works', 'in_progress', 'Unit Extension', '2025-06-01'),
  ('d3333333-0000-4000-8000-0000000000b3', 'RE', 990500004, 'BD-LATE', 'before_delivery', 'works', 'in_progress', 'Unit Extension', '2025-06-01'),
  ('d3333333-0000-4000-8000-0000000000c1', 'RE', 990500005, 'BD-READY', 'before_delivery', 'works', 'in_progress', 'Unit Extension', '2025-06-01'),
  ('d3333333-0000-4000-8000-0000000000d1', 'RE', 990500006, 'BD-LATE', 'before_delivery', 'works', 'in_progress', 'Landscape', '2026-01-01'),
  ('d3333333-0000-4000-8000-0000000000e1', 'RE', 990500007, 'BD-LATE', 'before_delivery', 'works', 'in_progress', 'Outdoor Room', '2026-01-01');
-- b2, b3, c1 record an actual start on the default window start, so the
-- window does not move to their first progress week
update public.cases set actual_start = '2025-09-30'
where id in ('d3333333-0000-4000-8000-0000000000b2', 'd3333333-0000-4000-8000-0000000000b3',
             'd3333333-0000-4000-8000-0000000000c1');
-- progress: b2 on target (40%), b3 ahead (60%), c1 50%, d1 started on 2026-03-14, e1 finished
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('d3333333-0000-4000-8000-0000000000b2', '2026-03-14', 0.40, 'migration', '2026-03-19'),
  ('d3333333-0000-4000-8000-0000000000b3', '2026-03-14', 0.60, 'migration', '2026-03-19'),
  ('d3333333-0000-4000-8000-0000000000c1', '2026-03-14', 0.50, 'migration', '2026-03-19'),
  ('d3333333-0000-4000-8000-0000000000d1', '2026-03-14', 0.20, 'migration', '2026-03-19'),
  ('d3333333-0000-4000-8000-0000000000e1', '2026-03-14', 1.00, 'migration', '2026-03-19');

-- ================= rules
select pg_temp.ok((select bd_window_start = '2026-06-30' and bd_window_end = '2026-12-01' from pg_temp.bd('a1')),
  'pool: window from 6 months before delivery to 30 days before');
select pg_temp.ok((select bd_status = 'not_due' from pg_temp.bd('a1')),
  'before its window, with no progress: Not due');

select pg_temp.ok((select bd_window_start = '2025-09-30' from pg_temp.bd('b1')),
  'built form: window from 15 months before delivery');
select pg_temp.ok((select round(bd_target_today, 3) = 0.403 from pg_temp.bd('b1')),
  'target = 172 of 427 days = 40%');
select pg_temp.ok((select bd_status = 'behind' from pg_temp.bd('b1')),
  '0% against 40% is more than 14 days behind: Behind');
select pg_temp.ok((select bd_status = 'on_track' from pg_temp.bd('b2')), '40% against 40%: On track');
select pg_temp.ok((select bd_status = 'ahead' from pg_temp.bd('b3')), '60% against 40%: Ahead (more than 15 points)');

select pg_temp.ok((select bd_status = 'at_risk' from pg_temp.bd('c1')),
  'unit ready (1 Jun) before the expected finish (1 Dec): At risk for handover');

select pg_temp.ok((select bd_window_start = '2026-03-14' from pg_temp.bd('d1')),
  'progress already entered: the window starts at the first progress week');

select pg_temp.ok(public.bd_status('in_progress', 0.10, '2026-12-20', '2026-09-27', 1, '2026-12-22', null, null) = 'behind',
  'first progress after the window ended (0085): Behind, not On track');
select pg_temp.ok(public.bd_status('in_progress', 0.97, '2026-01-01', '2026-03-01', 1, '2026-03-02', null, null) = 'behind'
                  and public.bd_status('in_progress', 0.97, '2026-01-01', '2026-03-01', 1, '2026-03-01', null, null) = 'on_track',
  'the day after the window ends, anything short of 100% is Behind; on its last day the 14 days still count');
select pg_temp.ok(public.bd_status('in_progress', 0.5, '2026-01-01', '2026-03-01', 1, '2026-04-01', '2026-02-01', null) = 'at_risk'
                  and public.bd_status('hold', 0.5, '2026-01-01', '2026-03-01', 1, '2026-04-01', null, null) = 'hold',
  'At risk for handover and Hold still come first');

select pg_temp.ok((select bd_status = 'completed' from pg_temp.bd('e1')), 'at 100%: Completed');

select pg_temp.ok((select schedule_status = 'behind' from pg_temp.bd('b1')),
  'the All cases column shows the Before Delivery status for BD cases');

-- an admin moves a case to the other group, with a note
insert into auth.users (id, email, raw_user_meta_data) values
  ('d1111111-0000-4000-8000-000000000001', 'bd-admin@test.local', '{"full_name":"BD Admin"}'),
  ('d1111111-0000-4000-8000-000000000002', 'bd-pm@test.local', '{"full_name":"BD PM"}');
update public.profiles set role = 'admin' where id = 'd1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'd1111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('d2222222-0000-4000-8000-000000000002', 'BD PM', 'd1111111-0000-4000-8000-000000000002');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('d3333333-0000-4000-8000-0000000000b1', 'd2222222-0000-4000-8000-000000000002', 'current', '2026-01-05');

set local role authenticated;
select pg_temp.act_as('d1111111-0000-4000-8000-000000000002');
do $$ begin
  perform public.admin_update_case_field('d3333333-0000-4000-8000-0000000000b1', 'bd_product_group', 'pool_landscape', 'try');
  raise exception 'FAILED: a PM changed the group';
exception when others then
  if sqlerrm like 'FAILED%' then raise; end if;
  raise notice 'ok   a PM cannot change the group (refused: %)', sqlerrm;
end $$;
select pg_temp.ok((select bd_status is not null from pg_temp.bd('b1')), 'the PM sees the status of their own case');

select pg_temp.act_as('d1111111-0000-4000-8000-000000000001');
select public.admin_update_case_field('d3333333-0000-4000-8000-0000000000b1', 'bd_product_group', 'pool_landscape',
  'Small extension, built with the pool');
select pg_temp.ok((select bd_group = 'pool_landscape' and bd_window_start = '2026-06-30' and bd_status = 'not_due'
                   from pg_temp.bd('b1')),
  'the admin''s group replaces the scope''s, and the window follows');

-- 0086: a contract finish set by hand moves the Before Delivery window
select public.admin_update_case_field('d3333333-0000-4000-8000-0000000000a1', 'contract_finish_set', '2027-03-31', 'Sold late');
select pg_temp.ok((select contract_finish = '2027-03-31' and bd_window_start = '2026-09-30' and bd_window_end = '2027-03-01'
                   from pg_temp.bd('a1')),
  'the window is measured to the contract finish set by hand: 6 months before, to 30 days before');
select pg_temp.act_as('d1111111-0000-4000-8000-000000000002');
do $$ begin
  perform public.admin_update_case_field('d3333333-0000-4000-8000-0000000000a1', 'contract_finish_set', '2027-01-01', 'try');
  raise exception 'FAILED: a PM set the contract finish';
exception when insufficient_privilege then
  raise notice 'ok   a PM cannot set the contract finish (refused: %)', sqlerrm;
end $$;

rollback;
