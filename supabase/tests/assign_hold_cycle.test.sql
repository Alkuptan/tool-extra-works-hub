-- Unassigning, a PM's hold from the newsletter page, and the day as the
-- newsletter cycle (0027, plan 018). Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/assign_hold_cycle.test.sql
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
declare v_rows integer;
begin
  begin
    execute p_sql;
    get diagnostics v_rows = row_count;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  if p_sql ~* '^\s*(update|delete)' and v_rows = 0 then
    raise notice 'ok   % (no rows affected)', p_what;
    return;
  end if;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('ab111111-0000-4000-8000-000000000001', 'ah-admin@test.local', '{"full_name":"AH Admin"}'),
  ('ab111111-0000-4000-8000-000000000002', 'ah-pm@test.local', '{"full_name":"AH PM"}'),
  ('ab111111-0000-4000-8000-000000000003', 'ah-viewer@test.local', '{"full_name":"AH Viewer"}'),
  ('ab111111-0000-4000-8000-000000000004', 'ah-pm2@test.local', '{"full_name":"AH Other PM"}');
update public.profiles set role = 'admin' where id = 'ab111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in ('ab111111-0000-4000-8000-000000000002', 'ab111111-0000-4000-8000-000000000004');
insert into public.project_managers (id, name, profile_id) values
  ('ab222222-0000-4000-8000-000000000001', 'AH PM', 'ab111111-0000-4000-8000-000000000002'),
  ('ab222222-0000-4000-8000-000000000002', 'AH Other PM', 'ab111111-0000-4000-8000-000000000004');
insert into public.units (id, unit_code) values ('ab444444-0000-4000-8000-000000000001', 'ZZT-91');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, invoice_date) values
  ('ab333333-0000-4000-8000-000000000001', 'GS', 990500001, 'ZZT-91', 'after_delivery', 'works', 'not_started', 100000, '2026-03-10'),
  ('ab333333-0000-4000-8000-000000000002', 'GS', 990500002, 'ZZT-91', 'after_delivery', 'works', 'in_progress', 200000, '2026-03-11'),
  ('ab333333-0000-4000-8000-000000000003', 'GS', 990500003, 'ZZT-91', 'after_delivery', 'works', 'in_progress', 300000, '2026-03-12'),
  ('ab333333-0000-4000-8000-000000000004', 'GS', 990500004, 'ZZT-91', 'after_delivery', 'works', 'completed', 400000, '2026-03-13');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('ab333333-0000-4000-8000-000000000001', 'ab222222-0000-4000-8000-000000000001', 'current', '2026-03-11'),
  ('ab333333-0000-4000-8000-000000000002', 'ab222222-0000-4000-8000-000000000001', 'current', '2026-03-11'),
  ('ab333333-0000-4000-8000-000000000003', 'ab222222-0000-4000-8000-000000000002', 'current', '2026-03-12'),
  ('ab333333-0000-4000-8000-000000000004', 'ab222222-0000-4000-8000-000000000001', 'current', '2026-03-13');

set local role authenticated;

-- ================= a PM holds and resumes their own cases of a unit
select pg_temp.act_as('ab111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', true, 'Viewer tries')$$,
  'a viewer cannot put a unit on hold');
select pg_temp.act_as('ab111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', true, ' ')$$,
  'a hold needs a reason');
select pg_temp.ok((select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', true, 'Client travelling until January') = 2),
  'a PM puts their two open cases of the unit on hold');
select pg_temp.ok((
    select count(*) filter (where status = 'hold' and hold_reason = 'Client travelling until January') = 2
       and count(*) filter (where id = 'ab333333-0000-4000-8000-000000000004' and status = 'completed') = 1
    from cases where unit_code = 'ZZT-91'),
  'the case page shows Hold and the reason; a completed case is untouched');
select pg_temp.ok((select count(*) = 2 from case_holds where ended_on is null
                     and case_id in ('ab333333-0000-4000-8000-000000000001', 'ab333333-0000-4000-8000-000000000002'))
                  and (select count(*) = 2 from case_requests where status = 'direct' and kind = 'hold'
                         and requested_by = 'ab111111-0000-4000-8000-000000000002'),
  'each hold has its record, made directly by the PM');
select pg_temp.ok((select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', true, 'Again') = 0),
  'holding again changes nothing');
-- the status after a hold follows the progress (0051): this case has some
reset role;
insert into public.poc_updates (case_id, week_start, poc, source) values ('ab333333-0000-4000-8000-000000000002', public.week_start_of(current_date), 0.3, 'tool');
set local role authenticated;
select pg_temp.ok((select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', false, 'Client is back') = 2),
  'the PM resumes them');
select pg_temp.ok((
    select count(*) filter (where id = 'ab333333-0000-4000-8000-000000000001' and status = 'not_started') = 1
       and count(*) filter (where id = 'ab333333-0000-4000-8000-000000000002' and status = 'in_progress') = 1
    from cases where unit_code = 'ZZT-91'),
  'each case goes back to the status its progress gives');
select pg_temp.act_as('ab111111-0000-4000-8000-000000000001');
select pg_temp.ok((select status = 'in_progress' from cases where id = 'ab333333-0000-4000-8000-000000000003')
                  and (select count(*) = 0 from case_holds where case_id = 'ab333333-0000-4000-8000-000000000003'),
  'another PM''s case on the same unit was never touched');
select pg_temp.ok((select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', true, 'Admin holds the unit') = 3),
  'an admin holds every open case of the unit');
select public.set_unit_hold('ab444444-0000-4000-8000-000000000001', false, 'Admin resumes');

-- ================= unassign
select pg_temp.act_as('ab111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.unassign_case('ab333333-0000-4000-8000-000000000001', 'PM tries')$$,
  'a PM cannot unassign a case');
select pg_temp.act_as('ab111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.unassign_case('ab333333-0000-4000-8000-000000000001', '')$$,
  'unassigning needs a note');
select public.unassign_case('ab333333-0000-4000-8000-000000000001', 'Given back to the pool');
select public.unassign_case('ab333333-0000-4000-8000-000000000002', 'Given back to the pool');
select pg_temp.ok((
    select count(*) filter (where id = 'ab333333-0000-4000-8000-000000000001' and status = 'unassigned' and pm_names is null) = 1
       and count(*) filter (where id = 'ab333333-0000-4000-8000-000000000002' and status = 'in_progress' and pm_names is null) = 1
    from case_overview where unit_code = 'ZZT-91'),
  'a case not started goes back to Unassigned; one in progress keeps its status with no PM');
select pg_temp.ok((select count(*) = 2 from assignments where assignment_type = 'previous' and to_date is not null
                     and pm_id = 'ab222222-0000-4000-8000-000000000001'
                     and case_id in ('ab333333-0000-4000-8000-000000000001', 'ab333333-0000-4000-8000-000000000002')),
  'the former PM stays on the history');
select pg_temp.ok((select count(*) = 2 from change_log where field = 'pm' and new_value = 'unassigned' and note = 'Given back to the pool'),
  'the unassignment is in the change history');
create temporary table bulk as
  select public.admin_bulk_save('{"assignments":[
    {"case_id":"ab333333-0000-4000-8000-000000000003","pm_id":""},
    {"case_id":"ab333333-0000-4000-8000-000000000001","pm_id":"ab222222-0000-4000-8000-000000000002"}]}'::jsonb, 'Bulk reshuffle') as o;
select pg_temp.ok((select (o ->> 'assigned')::int = 2 from bulk)
    and (select pm_names is null from case_overview where id = 'ab333333-0000-4000-8000-000000000003')
    and (select pm_names = 'AH Other PM' from case_overview where id = 'ab333333-0000-4000-8000-000000000001'),
  'the bulk sheet unassigns one case and assigns another in one save');

-- ================= the cycle is the day
select pg_temp.act_as('ab111111-0000-4000-8000-000000000002');
create temporary table ed as select public.todays_edition() as id;
select pg_temp.ok((select e.footer_date = public.schedule_today() from editions e, ed where e.id = ed.id),
  'a PM opening the newsletters gets today''s cycle, made by itself');
select pg_temp.ok((select public.todays_edition() = id from ed)
                  and (select count(*) = 1 from editions where footer_date = public.schedule_today()),
  'asking again gives the same one');
select pg_temp.act_as(null);
select pg_temp.refused($$select public.todays_edition()$$, 'nobody signed out gets a cycle');

rollback;
