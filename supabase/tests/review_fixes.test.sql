-- Review fixes (0019, plan 012): PM access needs an active PM login, the
-- contractual target after a late start, progress in El Gouna time, reopening
-- a handed-over case, undo logging, margins for every case, imports reporting
-- hand-changed values. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/review_fixes.test.sql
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
  ('b5111111-0000-4000-8000-000000000001', 'rf-admin@test.local', '{"full_name":"RF Admin"}'),
  ('b5111111-0000-4000-8000-000000000002', 'rf-pm@test.local', '{"full_name":"RF PM"}');
update public.profiles set role = 'admin' where id = 'b5111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'b5111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('b5222222-0000-4000-8000-000000000002', 'RF PM', 'b5111111-0000-4000-8000-000000000002');
insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status,
                          amount_before_vat_egp, invoice_paid_on, contractual_duration_days, duration_days,
                          planned_start_set, actual_start) values
  -- short contract, started late: planned 1 Jan, 20 days, actually started 10 Feb
  ('b5333333-0000-4000-8000-000000000001', 'GS', 961000001, 962000001, 'RF-U1', 'after_delivery', 'works', 'in_progress',
   100000, '2099-12-01', 20, 20, '2100-01-01', '2100-02-10'),
  ('b5333333-0000-4000-8000-000000000002', 'GS', 961000002, 962000002, 'RF-U2', 'after_delivery', 'works', 'in_progress',
   200000, null, null, null, null, null);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('b5333333-0000-4000-8000-000000000002', 'b5222222-0000-4000-8000-000000000002', 'current', current_date);
insert into public.agreements (finance_system, agreement_id, case_id, quotation_id, total, currency) values
  ('GS', 969000002, 'b5333333-0000-4000-8000-000000000002', 962000002, 150000, 'LE');
insert into public.poc_updates (case_id, week_start, poc) values ('b5333333-0000-4000-8000-000000000001', '2100-02-06', 0.3);

-- ================= the contractual target after a late start (today = 1 Mar 2100)
select set_config('app.schedule_today', '2100-03-01', true);
select pg_temp.ok((select target_today = 1 and contractual_index = 'delayed'
                   from case_overview where id = 'b5333333-0000-4000-8000-000000000001'),
  'a late start after a short contractual end: target 100%, Delayed (was 0%, Ahead)');
select set_config('app.schedule_today', '', true);

set local role authenticated;

-- ================= a PM's access needs an active PM login
select pg_temp.act_as('b5111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from cases where id = 'b5333333-0000-4000-8000-000000000002'), 'an active PM sees their case');
reset role;
select pg_temp.act_as('b5111111-0000-4000-8000-000000000001');
update public.profiles set is_active = false where id = 'b5111111-0000-4000-8000-000000000002';
select pg_temp.act_as('b5111111-0000-4000-8000-000000000002');
set local role authenticated;
select pg_temp.ok((select count(*) = 0 from cases where id = 'b5333333-0000-4000-8000-000000000002'),
  'a deactivated PM no longer sees it');
reset role;
select pg_temp.act_as('b5111111-0000-4000-8000-000000000001');
update public.profiles set is_active = true, role = 'member' where id = 'b5111111-0000-4000-8000-000000000002';
select pg_temp.act_as('b5111111-0000-4000-8000-000000000002');
set local role authenticated;
select pg_temp.ok(public.current_pm_id() is null, 'a PM changed to viewer no longer holds cases');
reset role;
select pg_temp.act_as('b5111111-0000-4000-8000-000000000001');
update public.profiles set role = 'project_manager' where id = 'b5111111-0000-4000-8000-000000000002';
set local role authenticated;

-- ================= progress, handover, reopening
select pg_temp.act_as('b5111111-0000-4000-8000-000000000001');
select public.record_poc('b5333333-0000-4000-8000-000000000002', 1, null);
select pg_temp.ok((select week_start = public.week_start_of(public.schedule_today()) from poc_updates
                   where case_id = 'b5333333-0000-4000-8000-000000000002' order by entered_at desc limit 1),
  'progress is filed under the week in El Gouna time');
select public.mark_email_sent('handover', array['b5333333-0000-4000-8000-000000000002']::uuid[], null, null,
                              public.schedule_today(), null, public.schedule_today());
select pg_temp.ok((select status = 'completed' from cases where id = 'b5333333-0000-4000-8000-000000000002'),
  'the handover email completes the case');
select public.record_poc('b5333333-0000-4000-8000-000000000002', 0.9, 'Snags found');
select pg_temp.ok((select status = 'in_progress' and dlp_end is null from cases where id = 'b5333333-0000-4000-8000-000000000002'),
  'lowering it reopens the case');
select pg_temp.ok((select count(*) = 0 from client_emails where kind = 'handover' and undone_at is null
                   and 'b5333333-0000-4000-8000-000000000002' = any (case_ids)),
  'and its handover is no longer counted as sent');
select public.record_poc('b5333333-0000-4000-8000-000000000002', 1, null);
select pg_temp.ok((select count(*) = 1 from case_email_status where case_id = 'b5333333-0000-4000-8000-000000000002'
                   and kind = 'handover' and email_state = 'due'),
  'back at 100%, its handover is due again');
select public.mark_email_sent('handover', array['b5333333-0000-4000-8000-000000000002']::uuid[], null, null,
                              public.schedule_today(), null, public.schedule_today());
-- an admin closed the case some other way before the undo
reset role;
update cases set status = 'cancelled' where id = 'b5333333-0000-4000-8000-000000000002';
set local role authenticated;
select public.undo_email_sent((select id from client_emails where undone_at is null
                               and 'b5333333-0000-4000-8000-000000000002' = any (case_ids)), 'Marked by mistake');
select pg_temp.ok((select count(*) = 0 from change_log where record_id = 'b5333333-0000-4000-8000-000000000002'
                   and field = 'status' and note = 'Marked by mistake'),
  'undoing a handover logs no status change that did not happen');

-- ================= margin and dry cost for every case
select pg_temp.ok((select dry_cost_egp = 150000 and dry_cost_source = 'agreement_total' and round(margin, 2) = 0.25
                   from case_margins where case_id = 'b5333333-0000-4000-8000-000000000002'),
  'a case with no iGouna cost: dry cost = agreement value, margin worked out');
select pg_temp.act_as('b5111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from case_margins), 'a PM still reads no margin');
select pg_temp.act_as('b5111111-0000-4000-8000-000000000001');

-- ================= imports report values changed by hand
select public.admin_update_case_field('b5333333-0000-4000-8000-000000000002', 'amount_before_vat_egp', '210000', 'Credit note');
create temp table t_b as select public.import_begin('rf.xls', 'invoice_detail', 'GS') as id;
select public.import_cases_chunk((select id from t_b), $$[{"invoice_id":"961000002","amount_before_vat_egp":"250000"}]$$::jsonb);
select pg_temp.ok((select amount_before_vat_egp = 210000 from cases where id = 'b5333333-0000-4000-8000-000000000002'),
  'an import keeps the value changed by hand');
select pg_temp.ok((select overrides_kept -> 0 ->> 'field' = 'amount_before_vat_egp'
                          and (overrides_kept -> 0 ->> 'file')::numeric = 250000
                   from import_batches where id = (select id from t_b)),
  'and reports the difference in the import');

rollback;
