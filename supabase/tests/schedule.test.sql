-- Worked examples for the schedule fields (0009, docs/SPEC.md → Schedule fields)
-- and the holiday list's access rules. "Today" is pinned to 2026-03-21.
-- Runs on a reset database (seed users only); everything is rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/schedule.test.sql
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
-- A write counts as refused when it raises, or when RLS silently touches no rows.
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

-- ---- people (ids distinct from the seed's)
insert into auth.users (id, email, raw_user_meta_data) values
  ('b1111111-0000-4000-8000-000000000001', 'sched-admin@test.local', '{"full_name":"Sched Admin"}'),
  ('b1111111-0000-4000-8000-000000000002', 'sched-pm@test.local', '{"full_name":"Sched PM"}'),
  ('b1111111-0000-4000-8000-000000000003', 'sched-viewer@test.local', '{"full_name":"Sched Viewer"}');
update public.profiles set role = 'admin' where id = 'b1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'b1111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('b2222222-0000-4000-8000-000000000002', 'Sched PM', 'b1111111-0000-4000-8000-000000000002');

-- ---- units: one handed over, one still waiting
insert into public.units (unit_code, status, handover_date, delivery_date) values
  ('SCHED-HANDED', 'Handover', '2026-01-10', '2025-12-01'),
  ('SCHED-WAIT', 'Not Ready Not due', null, '2027-06-30');

-- ---- cases
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status,
                          scope_of_work, invoice_paid_on, contractual_duration_days, amount_before_vat_egp, total_incl_vat_egp) values
  -- A: After Delivery on a handed-over unit, half done
  ('b3333333-0000-4000-8000-00000000000a', 'GS', 990100001, 990200001, 'SCHED-HANDED', 'after_delivery', 'works',
   'in_progress', 'Swimming Pool', '2026-01-01', 100, 500000, 570000),
  -- B: After Delivery on a unit not yet handed over, no handover date
  ('b3333333-0000-4000-8000-00000000000b', 'GS', 990100002, 990200002, 'SCHED-WAIT', 'after_delivery', 'works',
   'not_started', 'Pergola', '2026-01-01', 45, 100000, 114000),
  -- C: Before Delivery on the waiting unit
  ('b3333333-0000-4000-8000-00000000000c', 'RE', 990100003, 990200003, 'SCHED-WAIT', 'before_delivery', 'works',
   'not_started', 'Outdoor Room', '2026-01-01', 120, 300000, 342000),
  -- D: like A, but the planned start was set by hand
  ('b3333333-0000-4000-8000-00000000000d', 'GS', 990100004, 990200004, 'SCHED-HANDED', 'after_delivery', 'works',
   'in_progress', 'Landscape', '2026-01-01', 100, 300000, 342000);
update public.cases set planned_start_set = '2026-03-01' where id = 'b3333333-0000-4000-8000-00000000000d';
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('b3333333-0000-4000-8000-00000000000a', '2026-03-14', 0.5, 'migration', '2026-03-19');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('b3333333-0000-4000-8000-00000000000a', 'b2222222-0000-4000-8000-000000000002', 'current', '2026-01-05');

-- ================= rules (as the database owner)
select pg_temp.ok((select planned_start = '2026-02-09' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'AD, handed over: planned start = later of paid + 30 and handover + 30');
select pg_temp.ok((select schedule_duration_days = 80 from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'no agreement: duration = the scope default (Swimming Pool 80)');
select pg_temp.ok((select planned_finish = '2026-04-30' and contract_finish = '2026-05-20'
                   from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'planned finish = start + duration; contract finish = start + contractual duration');
select pg_temp.ok((select round(pm_target_today, 3) = 0.5 and round(target_today, 3) = 0.4
                   from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'targets are straight lines to Max Planned (50%) and Max Contractual (40%)');
select pg_temp.ok((select delayed_days = 0 from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'on the PM line: no delayed days');
select pg_temp.ok((select contractual_index = 'ahead' and project_index = 'on_schedule'
                   from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  '50% done vs 40% target is Ahead; vs 50% PM target is On schedule');
select pg_temp.ok((select open_agreement_days = 52 from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'open agreement days skip Fridays, Saturdays and listed holidays');
select pg_temp.ok((select project_weight = 1 from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'no agreement value: project weight 1');

select pg_temp.ok((select planned_start = '2026-04-20' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000b'),
  'AD, unit not handed over and no handover date: today + 30');
select pg_temp.ok((select contractual_index = 'on_schedule' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000b'),
  'Not started before its planned start is On schedule');

select pg_temp.ok((select planned_start = '2026-12-30' and contract_finish = '2027-06-30' and planned_finish = '2027-05-31'
                   from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000c'),
  'BD: start 6 months before delivery, contract finish = delivery, planned finish 30 days before');
select pg_temp.ok((select contractual_index is null and project_index is null
                   from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000c'),
  'BD has no schedule index');

select pg_temp.ok((select planned_start = '2026-03-01' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000d'),
  'a planned start set by hand replaces the calculated one');

select pg_temp.ok((select working_days('2026-05-24', '2026-06-01') = 4),
  'working days over Eid week: 4');

-- Over 1M incl. VAT on one unit within one finance system → PC Team.
update public.cases set total_incl_vat_egp = 700000 where id = 'b3333333-0000-4000-8000-00000000000d';
select pg_temp.ok((select updates_by = 'PC Team' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000a'),
  'a unit whose invoices pass 1M EGP is updated by the PC Team');

set local role authenticated;

-- ================= PM: schedule of own cases only, cannot change holidays
select pg_temp.act_as('b1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from case_schedule where case_id::text like 'b3333333-%'),
  'a PM sees the schedule of their own case only');
select pg_temp.ok((select count(*) > 0 from holidays), 'a PM can read the holiday list');
select pg_temp.refused($$insert into holidays (day) values ('2026-12-31')$$, 'a PM cannot add a holiday');
select pg_temp.refused($$delete from holidays where day = '2026-01-01'$$, 'a PM cannot remove a holiday');
select pg_temp.refused($$update cases set planned_start_set = '2027-01-01' where id = 'b3333333-0000-4000-8000-00000000000a'$$,
  'a PM cannot set a planned start, even on their own case');

-- ================= viewer: reads, cannot change holidays
select pg_temp.act_as('b1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 4 from case_schedule where case_id::text like 'b3333333-%'),
  'a viewer sees the schedule of every case');
select pg_temp.refused($$insert into holidays (day) values ('2026-12-31')$$, 'a viewer cannot add a holiday');

-- ================= admin: changes holidays, sets a planned start with a note
select pg_temp.act_as('b1111111-0000-4000-8000-000000000001');
insert into holidays (day, name) values ('2026-12-31', 'Test day');
select pg_temp.ok((select count(*) = 1 from holidays where day = '2026-12-31'), 'an admin adds a holiday');
select public.admin_update_case_field('b3333333-0000-4000-8000-00000000000b', 'planned_start_set', '2026-06-01', 'Client travelling');
select pg_temp.ok((select planned_start = '2026-06-01' from case_schedule where case_id = 'b3333333-0000-4000-8000-00000000000b'),
  'an admin sets a planned start by hand');
-- 0086: the contract finish set by hand replaces the worked-out one, earlier or later
select public.admin_update_case_field('b3333333-0000-4000-8000-00000000000a', 'contract_finish_set', '2026-05-01', 'Agreed with the client');
select pg_temp.ok((select contract_finish = '2026-05-01' and max_contractual = '2026-05-01' and contract_finish_set = '2026-05-01'
                          and planned_finish = '2026-04-30'
                   from case_overview where id = 'b3333333-0000-4000-8000-00000000000a'),
  'an admin sets the contract finish by hand, earlier than the worked-out one; the planned finish stays');
select public.admin_update_case_field('b3333333-0000-4000-8000-00000000000a', 'contract_finish_set', '', 'Back to the rule');
select pg_temp.ok((select contract_finish = '2026-05-20' and contract_finish_set is null
                   from case_overview where id = 'b3333333-0000-4000-8000-00000000000a'),
  'cleared: the worked-out contract finish is back');
select pg_temp.ok((select count(*) = 1 from change_log where record_id = 'b3333333-0000-4000-8000-00000000000b'
                   and field = 'planned_start_set' and note = 'Client travelling'),
  'the change is kept in the history with its note');

-- the cases list narrows a schedule filter to the running cases (plan 046):
-- no other case may carry one of those schedules
select pg_temp.ok((select count(*) = 0 from case_overview
    where schedule_status in ('behind', 'delayed', 'on_schedule', 'ahead', 'not_due', 'on_track', 'at_risk')
      and status not in ('unassigned', 'not_started', 'in_progress')),
  'only a running case is behind, delayed, on schedule, ahead, not due, on track or at risk');

rollback;
