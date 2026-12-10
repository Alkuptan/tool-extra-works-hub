-- Plan 054 step 1 (0056): the saved figures of a case. A change to anything a
-- case's figures depend on marks it (and its unit's cases) as waiting; the
-- job's batch works it out again and the saved figures equal the live ones.
-- Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/case_figures.test.sql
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
-- is the case waiting to be worked out?
create or replace function pg_temp.waits(p_case text) returns boolean language sql as $$
  select stale from public.case_figures where case_id = pg_temp.c(p_case)
$$;
-- the job's batches until nothing waits, then the full check
create or replace function pg_temp.settle() returns integer language plpgsql as $$
begin
  while public.case_figures_batch(500) > 0 loop null; end loop;
  return public.case_figures_drift(null);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7b111111-0000-4000-8000-000000000001', 'cf-admin@test.local', '{"full_name":"CF Admin"}'),
  ('7b111111-0000-4000-8000-000000000002', 'cf-pm@test.local', '{"full_name":"CF PM"}'),
  ('7b111111-0000-4000-8000-000000000003', 'cf-other@test.local', '{"full_name":"CF Other"}'),
  ('7b111111-0000-4000-8000-000000000004', 'cf-viewer@test.local', '{"full_name":"CF Viewer"}');
update public.profiles set role = 'admin' where id = '7b111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('7b111111-0000-4000-8000-000000000002', '7b111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id, is_active) values
  ('7b222222-0000-4000-8000-00000000000a', 'CF PM', '7b111111-0000-4000-8000-000000000002', true),
  ('7b222222-0000-4000-8000-00000000000b', 'CF Other', '7b111111-0000-4000-8000-000000000003', true);
insert into public.units (id, unit_code) values
  ('7b444444-0000-4000-8000-000000000001', 'CF-U1'), ('7b444444-0000-4000-8000-000000000002', 'CF-U2');

-- settle whatever the database holds first, so the checks below are about this file's rows
select pg_temp.ok(pg_temp.settle() = 0, 'before: the saved figures equal the live calculation');

-- ---------------------------------------------------------------- a new case gets a waiting row
insert into public.cases (id, finance_system, invoice_id, quotation_id, stream, category, status, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_date, invoice_paid_on,
                          contractual_duration_days) values
  (pg_temp.c('a1'), 'GS', 990800001, 880800001, 'after_delivery', 'works', 'unassigned', 'CF-U1', 100000, 114000, '2026-01-01', '2026-01-05', 60),
  (pg_temp.c('a2'), 'GS', 990800002, 880800002, 'after_delivery', 'works', 'unassigned', 'CF-U1', 50000, 57000, '2026-01-01', '2026-01-05', 30),
  (pg_temp.c('b1'), 'GS', 990800003, 880800003, 'after_delivery', 'works', 'unassigned', 'CF-U2', 70000, 79800, '2026-01-01', '2026-01-05', 45);
select pg_temp.ok(pg_temp.waits('a1') and pg_temp.waits('a2') and pg_temp.waits('b1'), 'a new case has a row that waits');
select pg_temp.ok(pg_temp.settle() = 0, 'the batch works the new cases out: saved = live');
select pg_temp.ok(not pg_temp.waits('a1')
                  and (select worked_day = public.schedule_today() from public.case_figures where case_id = pg_temp.c('a1')),
                  'a worked-out row does not wait and carries today');

-- ---------------------------------------------------------------- each kind of change marks the case and its unit
update public.cases set contractual_duration_days = 90 where id = pg_temp.c('a1');
select pg_temp.ok(pg_temp.waits('a1'), 'a change to the case marks it');
select pg_temp.ok(pg_temp.waits('a2'), '... and the other case of its unit');
select pg_temp.ok(not pg_temp.waits('b1'), '... and not a case of another unit');
select pg_temp.ok(pg_temp.settle() = 0, 'case change: saved = live after the batch');

insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('a1'), '7b222222-0000-4000-8000-00000000000a', 'current', current_date);
select pg_temp.ok(pg_temp.waits('a1'), 'giving the case to a PM marks it');
select pg_temp.ok(pg_temp.settle() = 0, 'assignment: saved = live after the batch');
select pg_temp.ok((select pm_names = 'CF PM' from public.case_figures where case_id = pg_temp.c('a1')),
                  'the saved PM name is the PM''s');

insert into public.poc_updates (case_id, week_start, poc, source) values
  (pg_temp.c('a1'), public.week_start_of(current_date), 0.4, 'tool');
select pg_temp.ok(pg_temp.waits('a1'), 'a progress entry marks the case');
select pg_temp.ok(pg_temp.settle() = 0, 'progress: saved = live after the batch');
select pg_temp.ok((select poc_current = 0.4 from public.case_figures where case_id = pg_temp.c('a1')),
                  'the saved progress is the new one');

insert into public.agreements (finance_system, agreement_id, case_id, quotation_id, subcontractor, total, rate, period_days) values
  ('GS', 770800001, pg_temp.c('b1'), 880800003, 'CF Contractor', 40000, 1, 40);
select pg_temp.ok(pg_temp.waits('b1'), 'an agreement on the case marks it');
select pg_temp.settle();
-- one that names only the quotation (no case yet) reaches the case through it
insert into public.agreements (finance_system, agreement_id, quotation_id, subcontractor, total, rate, period_days) values
  ('GS', 770800002, 880800001, 'CF Contractor', 1000, 1, 75);
select pg_temp.ok(pg_temp.waits('a1'), 'an agreement on the quotation marks the case');
select pg_temp.ok(pg_temp.settle() = 0, 'agreement: saved = live after the batch');
select pg_temp.ok((select contractor = 'CF Contractor' and agreement_value_egp = 40000
                   from public.case_figures where case_id = pg_temp.c('b1')),
                  'the saved contractor and agreement value are the new ones');

insert into public.case_links (case_id, predecessor_id, relation, lag_days) values
  (pg_temp.c('a2'), pg_temp.c('a1'), 'FS', 0);
select pg_temp.ok(pg_temp.waits('a1') and pg_temp.waits('a2'), 'a sequence of works marks both cases');
select pg_temp.ok(pg_temp.settle() = 0, 'sequence: saved = live after the batch');

update public.units set readiness_date = current_date + 30 where unit_code = 'CF-U2';
select pg_temp.ok(pg_temp.waits('b1'), 'a unit date marks the unit''s cases');
select pg_temp.ok(not pg_temp.waits('a1'), '... and not another unit''s');
select pg_temp.ok(pg_temp.settle() = 0, 'unit date: saved = live after the batch');

update public.project_managers set name = 'CF PM Renamed' where id = '7b222222-0000-4000-8000-00000000000a';
select pg_temp.ok(pg_temp.waits('a1'), 'renaming a PM marks the cases that show the name');
select pg_temp.ok(not pg_temp.waits('b1'), '... and no other');
select pg_temp.ok(pg_temp.settle() = 0, 'PM renamed: saved = live after the batch');

update public.cases set unit_code = 'CF-U2' where id = pg_temp.c('a2');
select pg_temp.ok(pg_temp.waits('a1') and pg_temp.waits('b1'), 'a case moved between units marks the unit it left and the one it joined');
select pg_temp.ok(pg_temp.settle() = 0, 'unit move: saved = live after the batch');

insert into public.holidays (day, name) values (current_date + 3, 'CF holiday');
select pg_temp.ok((select bool_and(stale) from public.case_figures), 'a holiday marks every case');
select pg_temp.ok(pg_temp.settle() = 0, 'holiday: saved = live after the batch');

-- ---------------------------------------------------------------- a new day: every row waits without being touched
select set_config('app.schedule_today', (current_date + 1)::text, true);
select pg_temp.ok(not pg_temp.waits('a1')
                  and (select worked_day <> public.schedule_today() from public.case_figures where case_id = pg_temp.c('a1')),
                  'on the next day a row is from an earlier day (a reader must not use it)');
select pg_temp.ok(public.case_figures_batch(100000) >= 3, 'the batch takes the rows of an earlier day');
select pg_temp.ok(public.case_figures_drift(null) = 0, 'next day: saved = live after the batch');
update public.case_figures_state set checked_at = null; -- the hourly look is due
select public.case_figures_after_run();
select pg_temp.ok((select full_day = public.schedule_today() from public.case_figures_state), 'the job notes the finished day');
select pg_temp.ok((select count(*) >= 1 and bool_and(drift = 0) from public.case_figures_checks
                   where checked_at >= now()), 'the job''s look at a sample is recorded, with no difference');

-- ---------------------------------------------------------------- the check sees a wrong figure
update public.case_figures set target_today = 0.123456 where case_id = pg_temp.c('a1');
select pg_temp.ok(public.case_figures_drift(null) = 1, 'a wrong saved figure is counted');
select public.case_figures_refresh(array[pg_temp.c('a1')]);
select pg_temp.ok(public.case_figures_drift(null) = 0, '... and gone once worked out again');

-- ---------------------------------------------------------------- who reads, who writes
set local role authenticated;
select pg_temp.act_as('7b111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) from public.case_figures where case_id in (pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('b1'))) = 1,
                  'a PM reads the figures of their own case only');
select pg_temp.ok((select count(*) from public.case_figures) = (select count(*) from public.cases),
                  'a PM reads exactly as many figure rows as cases');
update public.case_figures set target_today = 0.99 where case_id = pg_temp.c('a1');
reset role;
select pg_temp.ok((select target_today is distinct from 0.99 from public.case_figures where case_id = pg_temp.c('a1')),
                  'a PM cannot change a saved figure');
set local role authenticated;
select pg_temp.refused($$select public.case_figures_refresh(null)$$, 'a PM cannot run the refresh');
select pg_temp.refused($$select public.case_figures_batch(10)$$, 'a PM cannot run the job''s batch');
select pg_temp.refused($$select public.case_figures_mark_all()$$, 'a PM cannot mark every case');
select pg_temp.refused($$select public.case_figures_work_out_again()$$, 'a PM cannot ask for everything again');
select pg_temp.ok((select count(*) from public.case_figures_state) = 0, 'a PM does not read the job''s state');

select pg_temp.act_as('7b111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) from public.case_figures where case_id in (pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('b1'))) = 0,
                  'another PM reads none of them');

select pg_temp.act_as('7b111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) from public.case_figures where case_id in (pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('b1'))) = 3,
                  'a viewer reads them all, as they read the cases');
select pg_temp.refused($$select public.case_figures_work_out_again()$$, 'a viewer cannot ask for everything again');
select pg_temp.ok((select count(*) from public.case_figures_checks) = 0, 'a viewer does not read the checks');

select pg_temp.act_as('7b111111-0000-4000-8000-000000000001');
select public.case_figures_work_out_again();
select pg_temp.ok((select redo_at is not null from public.case_figures_state), 'the admin asks for everything again');
reset role;
select pg_temp.ok(public.case_figures_batch(100000) = (select count(*) from public.cases)::integer,
                  'the next batch then takes every case');
select public.case_figures_after_run();
select pg_temp.ok((select redo_at is null from public.case_figures_state), '... and the request is done');

-- ---------------------------------------------------------------- step 2 (0057): settle, then read case_saved
select pg_temp.ok(pg_temp.settle() = 0, 'before settling: nothing waits');
select pg_temp.ok(
  (select count(*) from (select * from public.case_saved except select * from public.case_overview) x) = 0
  and (select count(*) from (select * from public.case_overview except select * from public.case_saved) x) = 0,
  'with nothing waiting, case_saved is case_overview, row for row');

-- step 4 (0058): the newsletter lists over the saved figures
select pg_temp.ok((select count(*) from public.newsletter_quotations_saved
                   where id in (pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('b1'))) = 3,
                  'the test cases are on the saved newsletter list');
select pg_temp.ok(
  (select count(*) from (select * from public.newsletter_quotations_saved except select * from public.newsletter_quotations) x) = 0
  and (select count(*) from (select * from public.newsletter_quotations except select * from public.newsletter_quotations_saved) x) = 0,
  'with nothing waiting, newsletter_quotations_saved is newsletter_quotations, row for row');
select pg_temp.ok(
  (select count(*) from (select * from public.newsletter_unit_index_saved except select * from public.newsletter_unit_index) x) = 0
  and (select count(*) from (select * from public.newsletter_unit_index except select * from public.newsletter_unit_index_saved) x) = 0,
  'with nothing waiting, newsletter_unit_index_saved is newsletter_unit_index, row for row');

-- the PM's case and another PM's case both change
update public.cases set contractual_duration_days = 75 where id in (pg_temp.c('a1'), pg_temp.c('b1'));
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('b1'), '7b222222-0000-4000-8000-00000000000b', 'current', current_date);
select pg_temp.ok(pg_temp.waits('a1') and pg_temp.waits('b1'), 'two cases wait');

set local role authenticated;
select pg_temp.act_as('7b111111-0000-4000-8000-000000000002');
select pg_temp.ok(public.case_figures_settle(), 'a PM settles: their waiting case is worked out at once');
select pg_temp.ok((select count(*) from public.case_saved where id = pg_temp.c('a1')) = 1
                  and (select count(*) from public.case_saved where id = pg_temp.c('b1')) = 0,
                  'a PM reads their own case in case_saved and not another PM''s');
select pg_temp.ok(
  (select (s.contractual_duration_days, s.max_contractual, s.target_today, s.schedule_status, s.pm_names)
          is not distinct from
          (o.contractual_duration_days, o.max_contractual, o.target_today, o.schedule_status, o.pm_names)
   from public.case_saved s join public.case_overview o on o.id = s.id where s.id = pg_temp.c('a1')),
  'after settling, the PM''s saved row equals the live calculation');
select pg_temp.ok((select count(*) from public.newsletter_quotations_saved where id = pg_temp.c('a1')) = 1
                  and (select count(*) from public.newsletter_quotations_saved where id = pg_temp.c('b1')) = 0,
                  'a PM reads their own case on the saved newsletter list and not another PM''s');
select pg_temp.ok(
  (select count(*) from (select * from public.newsletter_quotations_saved except select * from public.newsletter_quotations) x) = 0
  and (select count(*) from (select * from public.newsletter_unit_index_saved except select * from public.newsletter_unit_index) x) = 0,
  'after settling, the PM''s saved newsletter lists equal the calculated ones');
reset role;
select pg_temp.ok(not pg_temp.waits('a1'), 'the PM''s case no longer waits');
select pg_temp.ok(pg_temp.waits('b1'), 'the other PM''s case still waits: a PM settles only their own');

-- more waiting than a reader will work out: read the live calculation instead
set local role authenticated;
select pg_temp.act_as('7b111111-0000-4000-8000-000000000003');
select pg_temp.ok(not public.case_figures_settle(0), 'too many waiting: settle says no (read case_overview)');
reset role;
select pg_temp.ok(pg_temp.waits('b1'), '... and works nothing out');
set local role authenticated;
select pg_temp.act_as('7b111111-0000-4000-8000-000000000004');
select pg_temp.ok(public.case_figures_settle(), 'a viewer settles what waits in the whole register');
select pg_temp.ok((select count(*) from public.case_saved where id in (pg_temp.c('a1'), pg_temp.c('b1'))) = 2,
                  'a viewer reads every case in case_saved');
select pg_temp.ok((select count(*) from public.newsletter_quotations_saved where id in (pg_temp.c('a1'), pg_temp.c('b1'))) = 2,
                  'a viewer reads every case on the saved newsletter list');
reset role;
select pg_temp.ok(not pg_temp.waits('b1'), 'the viewer''s settle worked the waiting case out');
select pg_temp.ok(public.case_figures_drift(null) = 0, 'settled rows: saved = live');

-- a new day: everything waits, a reader does not take that on
select set_config('app.schedule_today', (current_date + 2)::text, true);
set local role authenticated;
select pg_temp.act_as('7b111111-0000-4000-8000-000000000001');
-- (asked with a limit below what waits: the answer must not depend on how
-- many cases the database under test holds)
select pg_temp.ok(not public.case_figures_settle(2), 'the day after: the admin''s settle says no until the job has run');
reset role;
select pg_temp.ok(public.case_figures_batch(100000) > 0, 'the job runs');
set local role authenticated;
select pg_temp.ok(public.case_figures_settle(), '... and then settle says yes');
select pg_temp.act_as(null);
select pg_temp.ok(not public.case_figures_settle(), 'nobody signed in: no');
reset role;

-- ---------------------------------------------------------------- a removed case takes its row with it
insert into public.cases (id, finance_system, invoice_id, stream, category, status, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_date) values
  (pg_temp.c('d1'), 'GS', 990800009, 'after_delivery', 'works', 'unassigned', 'CF-U2', 1000, 1140, '2026-01-01');
select pg_temp.settle();
delete from public.cases where id = pg_temp.c('d1');
select pg_temp.ok(not exists (select 1 from public.case_figures where case_id = pg_temp.c('d1')), 'a removed case leaves no row');
select pg_temp.ok(pg_temp.waits('b1'), '... and marks the cases of the unit it was in');
select pg_temp.ok(pg_temp.settle() = 0, 'removal: saved = live after the batch');

rollback;
