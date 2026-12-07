-- Client emails (0015, docs/SPEC.md → thing 15): 100% no longer completes a
-- case; welcome and handover become due; marking sent records them and a
-- handover completes the case(s); undo; who may do and see what. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/emails.test.sql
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
create or replace function pg_temp.st(p_case text) returns public.case_status language sql as $$
  select status from public.cases where id = ('b8333333-0000-4000-8000-00000000000' || p_case)::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('b8111111-0000-4000-8000-000000000001', 'mail-admin@test.local', '{"full_name":"Mail Admin"}'),
  ('b8111111-0000-4000-8000-000000000002', 'mail-pm@test.local', '{"full_name":"Mail PM"}'),
  ('b8111111-0000-4000-8000-000000000003', 'mail-viewer@test.local', '{"full_name":"Mail Viewer"}'),
  ('b8111111-0000-4000-8000-000000000004', 'mail-other@test.local', '{"full_name":"Other PM"}');
update public.profiles set role = 'admin' where id = 'b8111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
  where id in ('b8111111-0000-4000-8000-000000000002', 'b8111111-0000-4000-8000-000000000004');
insert into public.project_managers (id, name, profile_id) values
  ('b8222222-0000-4000-8000-000000000002', 'Mail PM', 'b8111111-0000-4000-8000-000000000002'),
  ('b8222222-0000-4000-8000-000000000004', 'Other PM', 'b8111111-0000-4000-8000-000000000004');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, client_email, stream,
                          category, status, scope_of_work, amount_before_vat_egp) values
  -- 1: just assigned, not started  → welcome due
  ('b8333333-0000-4000-8000-000000000001', 'GS', 991000001, 992000001, 'MAIL-U1', 'Ms. Heba', 'heba@example.com', 'after_delivery', 'works', 'not_started', 'SOG', 100000),
  -- 2 and 3: same unit, in progress → reach 100% → handover due, combined
  ('b8333333-0000-4000-8000-000000000002', 'GS', 991000002, 992000002, 'MAIL-U2', 'Mr. Yasser', 'y@example.com', 'after_delivery', 'works', 'in_progress', 'SOG', 200000),
  ('b8333333-0000-4000-8000-000000000003', 'GS', 991000003, 992000003, 'MAIL-U2', 'Mr. Yasser', 'y@example.com', 'after_delivery', 'works', 'in_progress', 'Pergola', 300000),
  -- 4: same unit, at 60%
  ('b8333333-0000-4000-8000-000000000004', 'GS', 991000004, 992000004, 'MAIL-U2', 'Mr. Yasser', 'y@example.com', 'after_delivery', 'works', 'in_progress', 'Jetty', 300000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
select id, 'b8222222-0000-4000-8000-000000000002', 'current', current_date
from public.cases where id::text like 'b8333333-%';
-- 5: handed over today from one PM to another, not started → no welcome email (0035)
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, client_email, stream,
                          category, status, scope_of_work, amount_before_vat_egp) values
  ('b8333333-0000-4000-8000-000000000005', 'GS', 991000005, 992000005, 'MAIL-U5', 'Mr. Karim', 'k@example.com', 'after_delivery', 'works', 'not_started', 'Landscape', 100000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date, to_date) values
  ('b8333333-0000-4000-8000-000000000005', 'b8222222-0000-4000-8000-000000000004', 'previous', current_date - 30, current_date),
  ('b8333333-0000-4000-8000-000000000005', 'b8222222-0000-4000-8000-000000000002', 'current', current_date, null);

-- 6: Before Delivery, just assigned, not started → no welcome email (0042)
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, client_name, client_email, stream,
                          category, status, scope_of_work, amount_before_vat_egp) values
  ('b8333333-0000-4000-8000-000000000006', 'RE', 991000006, 992000006, 'MAIL-U6', 'Ms. Dina', 'd@example.com', 'before_delivery', 'works', 'not_started', 'Pool', 100000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('b8333333-0000-4000-8000-000000000006', 'b8222222-0000-4000-8000-000000000002', 'current', current_date);

set local role authenticated;

-- ================= 100% completes the case; its handover email stays due (0049)
select pg_temp.act_as('b8111111-0000-4000-8000-000000000002');
select public.record_poc('b8333333-0000-4000-8000-000000000002', 1);
select public.record_poc('b8333333-0000-4000-8000-000000000003', 1);
select public.record_poc('b8333333-0000-4000-8000-000000000004', 0.6);
select pg_temp.ok(pg_temp.st('2') = 'completed', 'at 100% the case is Completed');
select pg_temp.ok((select actual_finish = public.schedule_today() and actual_start is not null and dlp_end is null
                   from cases where id = 'b8333333-0000-4000-8000-000000000002'),
  'its actual finish is the day it reached 100%');
select pg_temp.ok(pg_temp.st('4') = 'in_progress', 'a case at 60% stays In progress');
select pg_temp.refused($$select public.pm_update_case('b8333333-0000-4000-8000-000000000004', 'completed', null, null, null)$$,
  'a PM cannot set Completed in the status box');

select pg_temp.ok((select email_state = 'due' from case_email_status where case_id = 'b8333333-0000-4000-8000-000000000001' and kind = 'welcome'),
  'a case assigned today and not started has its welcome email due');
select pg_temp.ok((select count(*) from case_email_status where case_id = 'b8333333-0000-4000-8000-000000000005' and kind = 'welcome') = 0,
  'a case handed over from another PM is not owed a welcome email');
select pg_temp.ok((select count(*) from case_email_status where case_id = 'b8333333-0000-4000-8000-000000000006' and kind = 'welcome') = 0,
  'a Before Delivery case is not owed a welcome email');
select pg_temp.ok((select count(*) = 2 from case_email_status where unit_code = 'MAIL-U2' and kind = 'handover' and email_state = 'due'),
  'both cases at 100% have their handover due; the one at 60% does not');

-- ================= welcome
select public.mark_email_sent('welcome', array['b8333333-0000-4000-8000-000000000001']::uuid[], 'heba@example.com',
  array['Remove belongings.'], null, null, current_date);
select pg_temp.ok((select email_state = 'sent' from case_email_status where case_id = 'b8333333-0000-4000-8000-000000000001' and kind = 'welcome'),
  'the PM marks the welcome email sent');
select pg_temp.refused($$select public.mark_email_sent('welcome', array['b8333333-0000-4000-8000-000000000001']::uuid[], null, null, null, null, current_date)$$,
  'it cannot be marked sent twice');

-- ================= handover
select pg_temp.refused($$select public.mark_email_sent('handover', array['b8333333-0000-4000-8000-000000000002', 'b8333333-0000-4000-8000-000000000004']::uuid[], null, null, current_date, null, current_date)$$,
  'a case below 100% cannot be in a handover');
select pg_temp.refused($$select public.mark_email_sent('handover', array['b8333333-0000-4000-8000-000000000002', 'b8333333-0000-4000-8000-000000000001']::uuid[], null, null, current_date, null, current_date)$$,
  'one handover email covers one unit');

select pg_temp.act_as('b8111111-0000-4000-8000-000000000004');
select pg_temp.refused($$select public.mark_email_sent('handover', array['b8333333-0000-4000-8000-000000000002']::uuid[], null, null, current_date, null, current_date)$$,
  'another PM cannot mark it');
select pg_temp.act_as('b8111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.mark_email_sent('handover', array['b8333333-0000-4000-8000-000000000002']::uuid[], null, null, current_date, null, current_date)$$,
  'a viewer cannot mark it');
select pg_temp.ok((select count(*) = 1 from client_emails where case_ids && array['b8333333-0000-4000-8000-000000000001']::uuid[]),
  'a viewer sees the emails sent');

select pg_temp.act_as('b8111111-0000-4000-8000-000000000002');
select public.mark_email_sent('handover',
  array['b8333333-0000-4000-8000-000000000002', 'b8333333-0000-4000-8000-000000000003']::uuid[],
  'y@example.com', null, '2026-11-10', 'b8333333-0000-4000-8000-000000000002/1-photos.zip', current_date);
select pg_temp.ok(pg_temp.st('2') = 'completed' and pg_temp.st('3') = 'completed',
  'after the combined handover is marked sent both cases are Completed');
select pg_temp.ok((select actual_finish = '2026-11-10' and dlp_end = '2027-11-10' from cases
                   where id = 'b8333333-0000-4000-8000-000000000003'),
  'actual finish = the completion date; DLP end = 12 months later');
select pg_temp.ok((select count(*) = 0 from case_email_status where unit_code = 'MAIL-U2' and kind = 'handover' and email_state = 'due'),
  'nothing is due on the unit any more');

select pg_temp.act_as('b8111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) = 0 from client_emails where case_ids && array['b8333333-0000-4000-8000-000000000002']::uuid[]),
  'another PM does not see these emails');

-- ================= undo
select pg_temp.act_as('b8111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.undo_email_sent((select id from client_emails where kind = 'handover' and 'b8333333-0000-4000-8000-000000000002' = any (case_ids)), 'oops')$$,
  'a PM cannot undo');
select pg_temp.act_as('b8111111-0000-4000-8000-000000000001');
select public.undo_email_sent((select id from client_emails where kind = 'handover' and 'b8333333-0000-4000-8000-000000000002' = any (case_ids)),
  'Sent to the wrong client');
select pg_temp.ok(pg_temp.st('2') = 'completed'
                  and (select dlp_end is null and actual_finish = public.schedule_today() from cases where id = 'b8333333-0000-4000-8000-000000000002'),
  'an admin undoes it: still at 100%, the cases stay Completed, finished the day they reached 100%');
select pg_temp.ok((select count(*) = 2 from case_email_status where unit_code = 'MAIL-U2' and kind = 'handover' and email_state = 'due'),
  'and their handover is due again');

-- the log is the admin's to read
select pg_temp.ok((select count(*) = 1 and bool_and(note = 'Progress reached 100%') from change_log
                   where record_id = 'b8333333-0000-4000-8000-000000000002' and field = 'status' and new_value = 'completed'),
  'the completion is in the log once, as reached by progress');

-- ================= lowering the progress reopens the case
select public.record_poc('b8333333-0000-4000-8000-000000000002', 0.9, 'Snags found');
select pg_temp.ok(pg_temp.st('2') = 'in_progress'
                  and (select actual_finish is null and completed_by_progress_on is null from cases where id = 'b8333333-0000-4000-8000-000000000002'),
  'an admin lowers the progress: back to In progress, no finish date');
select pg_temp.ok((select count(*) = 0 from case_email_status where case_id = 'b8333333-0000-4000-8000-000000000002' and kind = 'handover'),
  'and no handover is due on it');

-- ================= templates
select pg_temp.act_as('b8111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_survey_link('https://example.com')$$, 'a PM cannot change the survey link');
select pg_temp.ok((select count(*) = 2 from email_templates), 'everyone reads the templates');

rollback;
