-- Finish-date requests and holds (0010, docs/SPEC.md → things 8 and 9), as
-- PM, other PM, viewer and admin. Runs on a reset database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/requests.test.sql
begin;
set local app.schedule_today = '2026-03-21';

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

-- ---- people
insert into auth.users (id, email, raw_user_meta_data) values
  ('c1111111-0000-4000-8000-000000000001', 'req-admin@test.local', '{"full_name":"Req Admin"}'),
  ('c1111111-0000-4000-8000-000000000002', 'req-pm@test.local', '{"full_name":"Req PM"}'),
  ('c1111111-0000-4000-8000-000000000003', 'req-viewer@test.local', '{"full_name":"Req Viewer"}'),
  ('c1111111-0000-4000-8000-000000000004', 'req-other@test.local', '{"full_name":"Other PM"}');
update public.profiles set role = 'admin' where id = 'c1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('c1111111-0000-4000-8000-000000000002', 'c1111111-0000-4000-8000-000000000004');
insert into public.project_managers (id, name, profile_id) values
  ('c2222222-0000-4000-8000-000000000002', 'Req PM', 'c1111111-0000-4000-8000-000000000002'),
  ('c2222222-0000-4000-8000-000000000004', 'Other PM', 'c1111111-0000-4000-8000-000000000004');

insert into public.units (unit_code, status, handover_date, delivery_date) values
  ('REQ-UNIT', 'Handover', '2026-01-10', '2025-12-01');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status,
                          scope_of_work, invoice_paid_on, contractual_duration_days, hold_reason) values
  -- planned start 2026-02-09, duration 80 → planned finish 2026-04-30, contract finish 2026-05-20
  ('c3333333-0000-4000-8000-00000000000a', 'GS', 990300001, 990400001, 'REQ-UNIT', 'after_delivery', 'works',
   'in_progress', 'Swimming Pool', '2026-01-01', 100, null),
  -- already on Hold before this feature (no hold record)
  ('c3333333-0000-4000-8000-00000000000b', 'GS', 990300002, 990400002, 'REQ-UNIT', 'after_delivery', 'works',
   'hold', 'Pergola', '2026-01-01', 45, 'Client abroad');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('c3333333-0000-4000-8000-00000000000a', 'c2222222-0000-4000-8000-000000000002', 'current', '2026-01-05'),
  ('c3333333-0000-4000-8000-00000000000b', 'c2222222-0000-4000-8000-000000000002', 'current', '2026-01-05');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('c3333333-0000-4000-8000-00000000000b', '2026-01-10', 0.3, 'migration', '2026-01-12');

set local role authenticated;

-- ================= finish-date request
select pg_temp.act_as('c1111111-0000-4000-8000-000000000004');
select pg_temp.refused($$select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'finish_date', 'planned', '2026-06-01', 'Rain delay')$$,
  'another PM cannot ask about a case they do not hold');

select pg_temp.act_as('c1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'finish_date', 'planned', '2026-06-01', '')$$,
  'a request needs a reason');
select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'finish_date', 'planned', '2026-06-01', 'Tiles arrived late');
select pg_temp.ok((select count(*) = 1 from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'),
  'the PM''s request is waiting');
select pg_temp.refused($$select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'hold', null, null, 'Client asked to stop')$$,
  'only one waiting request per case');
select pg_temp.refused($$select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, null, 'ok by me')$$,
  'a PM cannot approve');
select public.withdraw_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'));
select pg_temp.ok((select count(*) = 0 from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'),
  'the PM withdraws their waiting request');
select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'finish_date', 'planned', '2026-06-01', 'Tiles arrived late');

select pg_temp.act_as('c1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 2 from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a'),
  'a viewer reads the requests');
select pg_temp.refused($$select public.request_case_change('c3333333-0000-4000-8000-00000000000b', 'resume', null, null, 'viewer try')$$,
  'a viewer cannot ask');

select pg_temp.act_as('c1111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, 'both', '')$$,
  'a decision needs a note');
-- the admin switches "planned" to "both"
select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, 'both', 'Agreed with client');
select pg_temp.ok((select revised_finish = '2026-06-01' and contractual_revised_finish = '2026-06-01'
                   from cases where id = 'c3333333-0000-4000-8000-00000000000a'),
  'approval moves the finish the admin chose (both)');
select pg_temp.ok((select max_planned = '2026-06-01' and max_contractual = '2026-06-01'
                   from case_overview where id = 'c3333333-0000-4000-8000-00000000000a'),
  'the schedule recalculates from the new finish');
select pg_temp.ok((select finish = 'planned' and approved_finish = 'both' and status = 'approved'
                   from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'approved'),
  'what was asked and what was approved are both kept');
select pg_temp.ok((select count(*) = 2 from change_log where record_id = 'c3333333-0000-4000-8000-00000000000a'
                   and field in ('revised_finish', 'contractual_revised_finish') and note = 'Agreed with client'),
  'both date changes are in the change history with the note');

-- a direct change by the admin, backwards
select public.admin_case_change('c3333333-0000-4000-8000-00000000000a', 'finish_date', 'planned', '2026-05-15', 'Scope reduced');
select pg_temp.ok((select revised_finish = '2026-05-15' from cases where id = 'c3333333-0000-4000-8000-00000000000a'),
  'the admin moves a finish directly, earlier too');
select pg_temp.ok((select status = 'direct' from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a'
                   order by requested_at desc limit 1),
  'the direct change is listed with the requests');

-- ================= hold
select pg_temp.act_as('c1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.pm_update_case('c3333333-0000-4000-8000-00000000000a', 'hold', null, 'Client asked to stop', null)$$,
  'the status box cannot put a case on Hold');
select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'hold', null, null, 'Client travelling until April');

select pg_temp.act_as('c1111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, null, 'Approved')$$,
  'approving a hold needs the admin to choose which dates it moves');
select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, 'contractual', 'Client hold: extends the contract');
select pg_temp.ok((select status = 'hold' and hold_reason = 'Client travelling until April' from cases where id = 'c3333333-0000-4000-8000-00000000000a'),
  'approval puts the case on Hold with the PM''s reason');
select pg_temp.refused($$select public.admin_update_case_field('c3333333-0000-4000-8000-00000000000a', 'status', 'in_progress', 'skip the flow')$$,
  'not even the admin field form moves a case out of Hold');

-- 20 days later
set local app.schedule_today = '2026-04-10';
select pg_temp.ok((select hold_days_current = 20 and hold_days_total = 20 from case_hold_totals where case_id = 'c3333333-0000-4000-8000-00000000000a'),
  'the counter shows 20 days on the current hold');
create temp table before_resume as
  select max_planned, max_contractual from case_overview where id = 'c3333333-0000-4000-8000-00000000000a';

select pg_temp.act_as('c1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.pm_update_case('c3333333-0000-4000-8000-00000000000a', 'in_progress', null, null, null)$$,
  'the status box cannot take a case out of Hold');
select public.request_case_change('c3333333-0000-4000-8000-00000000000a', 'resume', null, null, 'Client back, works restart');

select pg_temp.act_as('c1111111-0000-4000-8000-000000000001');
select public.decide_case_request((select id from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and status = 'waiting'), true, null, 'Resume approved');
select pg_temp.ok((select status = public.status_for_progress((select poc from poc_updates where case_id = 'c3333333-0000-4000-8000-00000000000a' order by entered_at desc limit 1))
                   from cases where id = 'c3333333-0000-4000-8000-00000000000a'),
  'resuming returns the case to the status its progress gives');
select pg_temp.ok((select c.contractual_revised_finish = b.max_contractual + 20 from cases c, before_resume b
                   where c.id = 'c3333333-0000-4000-8000-00000000000a'),
  'the contractual finish moves forward by the 20 days held');
select pg_temp.ok((select revised_finish = '2026-05-15' from cases where id = 'c3333333-0000-4000-8000-00000000000a'),
  'the planned finish does not move (this hold was contractual only)');
select pg_temp.ok((select hold_days = 20 from case_requests where case_id = 'c3333333-0000-4000-8000-00000000000a' and kind = 'resume'),
  'the resume records the days held');
select pg_temp.ok((select hold_days_total = 20 and hold_days_current is null from case_hold_totals where case_id = 'c3333333-0000-4000-8000-00000000000a'),
  'after resuming, the total stays at 20 and nothing is running');

-- a case on Hold from before the feature
select public.admin_case_change('c3333333-0000-4000-8000-00000000000b', 'resume', null, null, 'Client back');
select pg_temp.ok((select status = 'in_progress' and revised_finish is null and contractual_revised_finish is null
                   from cases where id = 'c3333333-0000-4000-8000-00000000000b'),
  'an old hold resumes to In progress (it has progress) and moves no dates');

-- the admin puts a case on hold directly, choosing which dates it will move
select public.admin_case_change('c3333333-0000-4000-8000-00000000000b', 'hold', 'both', null, 'Contractor strike');
select pg_temp.ok((select status = 'hold' from cases where id = 'c3333333-0000-4000-8000-00000000000b')
                  and (select shift = 'both' from case_holds where case_id = 'c3333333-0000-4000-8000-00000000000b' and ended_on is null),
  'the admin puts a case on Hold directly');

-- nobody writes the tables around the functions
select pg_temp.act_as('c1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$insert into case_requests (case_id, kind, reason) values ('c3333333-0000-4000-8000-00000000000a', 'hold', 'direct insert')$$,
  'a PM cannot write the request table directly');
select pg_temp.refused($$update case_requests set status = 'approved' where case_id = 'c3333333-0000-4000-8000-00000000000a'$$,
  'a PM cannot approve by editing the table');

rollback;
