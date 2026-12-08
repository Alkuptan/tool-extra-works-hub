-- Plan 044 (0051): Not started / In progress / Completed follow the progress;
-- people choose only Hold on / off (and the admin Cancelled / VOID). Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/status_follows_progress.test.sql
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
create or replace function pg_temp.st(p_case text) returns public.case_status language sql as $$
  select status from public.cases where id = ('e5333333-0000-4000-8000-00000000000' || p_case)::uuid
$$;

select pg_temp.ok(public.status_for_progress(0) = 'not_started' and public.status_for_progress(null) = 'not_started'
  and public.status_for_progress(0.01) = 'in_progress' and public.status_for_progress(1) = 'completed',
  '0% is Not started, above 0% In progress, 100% Completed');

insert into auth.users (id, email, raw_user_meta_data) values
  ('e5111111-0000-4000-8000-000000000001', 'sfp-admin@test.local', '{"full_name":"Sfp Admin"}'),
  ('e5111111-0000-4000-8000-000000000002', 'sfp-pm@test.local', '{"full_name":"Sfp PM"}');
update public.profiles set role = 'admin' where id = 'e5111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'e5111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('e5222222-0000-4000-8000-000000000001', 'Sfp PM T', 'e5111111-0000-4000-8000-000000000002');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, stream,
                          category, status, scope_of_work, amount_before_vat_egp) values
  ('e5333333-0000-4000-8000-000000000001', 'GS', 984000001, 985000001, 'SFP-U1', 'Client 1', 'after_delivery', 'works', 'not_started', 'SOG', 100000),
  ('e5333333-0000-4000-8000-000000000002', 'GS', 984000002, 985000002, 'SFP-U2', 'Client 2', 'after_delivery', 'works', 'not_started', 'SOG', 100000),
  ('e5333333-0000-4000-8000-000000000003', 'GS', 984000003, 985000003, 'SFP-U3', 'Client 3', 'after_delivery', 'works', 'not_started', 'SOG', 100000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select id, 'e5222222-0000-4000-8000-000000000001', 'current', current_date
  from public.cases where id::text like 'e5333333-%';

-- a load run by a script (no signed-in person) keeps the status it carries
update public.cases set status = 'in_progress' where id = 'e5333333-0000-4000-8000-000000000003';
select pg_temp.ok(pg_temp.st('3') = 'in_progress', 'a sheet load with nobody signed in keeps its own status');

set local role authenticated;

-- ================= the PM
select pg_temp.act_as('e5111111-0000-4000-8000-000000000002');
select public.pm_update_case('e5333333-0000-4000-8000-000000000001', 'in_progress', 'a note', null, null);
select pg_temp.ok(pg_temp.st('1') = 'not_started', 'a PM choosing In progress at 0% leaves the case Not started');
select pg_temp.ok((select notes = 'a note' from cases where id = 'e5333333-0000-4000-8000-000000000001'),
  'the notes are still saved');

select public.record_poc('e5333333-0000-4000-8000-000000000001', 0.4);
select pg_temp.ok(pg_temp.st('1') = 'in_progress', 'the first progress makes the case In progress');
select public.pm_update_case('e5333333-0000-4000-8000-000000000001', 'not_started', 'a note', null, null);
select pg_temp.ok(pg_temp.st('1') = 'in_progress', 'a PM choosing Not started at 40% leaves it In progress');

select public.pm_set_hold('e5333333-0000-4000-8000-000000000001', true, 'Client asked to wait');
select pg_temp.ok(pg_temp.st('1') = 'hold', 'the PM puts the case on hold');
select public.pm_set_hold('e5333333-0000-4000-8000-000000000001', false, 'Client is back');
select pg_temp.ok(pg_temp.st('1') = 'in_progress', 'ending the hold at 40% gives In progress');

select public.pm_set_hold('e5333333-0000-4000-8000-000000000002', true, 'Waiting for access');
select public.pm_set_hold('e5333333-0000-4000-8000-000000000002', false, 'Client is back');
select pg_temp.ok(pg_temp.st('2') = 'not_started', 'ending a hold at 0% gives Not started');

select public.record_poc('e5333333-0000-4000-8000-000000000001', 1);
select pg_temp.ok(pg_temp.st('1') = 'completed', '100% completes the case');

-- ================= the admin
select pg_temp.act_as('e5111111-0000-4000-8000-000000000001');
select public.admin_update_case_field('e5333333-0000-4000-8000-000000000002', 'status', 'completed', 'test');
select pg_temp.ok(pg_temp.st('2') = 'not_started', 'the admin cannot mark a case at 0% Completed by hand');
select public.admin_update_case_field('e5333333-0000-4000-8000-000000000001', 'status', 'in_progress', 'test');
select pg_temp.ok(pg_temp.st('1') = 'completed', 'the admin cannot move a case at 100% back by hand');

select public.record_poc('e5333333-0000-4000-8000-000000000001', 0.9, 'Snags found');
select pg_temp.ok(pg_temp.st('1') = 'in_progress', 'the admin correcting 100% down reopens the case');
select pg_temp.ok((select actual_finish is null and completed_by_progress_on is null from cases
  where id = 'e5333333-0000-4000-8000-000000000001'), 'and its finish date is cleared');
select public.record_poc('e5333333-0000-4000-8000-000000000001', 0, 'Entered on the wrong case');
select pg_temp.ok(pg_temp.st('1') = 'not_started', 'the admin correcting the progress to 0% gives Not started');

select public.admin_update_case_field('e5333333-0000-4000-8000-000000000002', 'status', 'cancelled', 'test');
select pg_temp.ok(pg_temp.st('2') = 'cancelled', 'the admin still sets Cancelled');
select public.admin_update_case_field('e5333333-0000-4000-8000-000000000002', 'status', 'in_progress', 'test');
select pg_temp.ok(pg_temp.st('2') = 'not_started', 'a reopened case takes the status its progress gives');

-- a hold on a case at 100% ends as Completed
select public.record_poc('e5333333-0000-4000-8000-000000000003', 0.5);
select public.admin_case_change('e5333333-0000-4000-8000-000000000003', 'hold', 'both', null, 'Dispute');
reset role;
insert into public.poc_updates (case_id, week_start, poc, source)
  values ('e5333333-0000-4000-8000-000000000003', public.week_start_of(current_date), 1, 'tool');
set local role authenticated;
select public.admin_case_change('e5333333-0000-4000-8000-000000000003', 'resume', null, null, 'Settled');
select pg_temp.ok(pg_temp.st('3') = 'completed', 'ending a hold on a case at 100% completes it');
select pg_temp.ok((select actual_finish is not null from cases where id = 'e5333333-0000-4000-8000-000000000003'),
  'with its finish date');

rollback;
