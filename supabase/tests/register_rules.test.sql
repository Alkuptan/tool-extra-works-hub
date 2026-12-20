-- Proves the role table in docs/SPEC.md against a loaded database.
-- Run after `pnpm db:reset` and the initial data load:
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/register_rules.test.sql
-- Everything runs in one transaction and is rolled back.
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
-- A write counts as refused when it raises, or when RLS silently lets it touch no rows.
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
  if p_sql ~* '^\s*update' and v_rows = 0 then
    raise notice 'ok   % (no rows affected)', p_what;
    return;
  end if;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

-- ---- people
insert into auth.users (id, email, raw_user_meta_data) values
  ('a1111111-0000-4000-8000-000000000001', 'admin@test.local', '{"full_name":"Test Admin"}'),
  ('a1111111-0000-4000-8000-000000000002', 'pm@test.local', '{"full_name":"Test PM"}'),
  ('a1111111-0000-4000-8000-000000000003', 'viewer@test.local', '{"full_name":"Test Viewer"}'),
  ('a1111111-0000-4000-8000-000000000004', 'otherpm@test.local', '{"full_name":"Other PM"}');
update public.profiles set role = 'admin' where id = 'a1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in ('a1111111-0000-4000-8000-000000000002', 'a1111111-0000-4000-8000-000000000004');
insert into public.project_managers (id, name, profile_id) values
  ('a2222222-0000-4000-8000-000000000002', 'Test PM', 'a1111111-0000-4000-8000-000000000002'),
  ('a2222222-0000-4000-8000-000000000004', 'Other PM', 'a1111111-0000-4000-8000-000000000004');

-- ---- two works cases with the same invoice number in the two finance systems
insert into public.cases (id, finance_system, invoice_id, stream, amount_before_vat_egp, agreement_subtotal_egp, status) values
  ('a3333333-0000-4000-8000-000000000001', 'GS', 990000001, 'after_delivery', 1000000, 700000, 'unassigned'),
  ('a3333333-0000-4000-8000-000000000002', 'RE', 990000001, 'before_delivery', 500000, null, 'unassigned'),
  ('a3333333-0000-4000-8000-000000000003', 'GS', 990000002, null, 200000, null, 'unassigned');
insert into public.case_financials (case_id, dry_cost_egp, dry_cost_source) values
  ('a3333333-0000-4000-8000-000000000001', 600000, 'igouna');
select pg_temp.ok((select count(*) = 2 from public.cases where invoice_id = 990000001),
  'the same invoice number exists side by side in GS and RE');
select pg_temp.ok((select case_ref from public.cases where id = 'a3333333-0000-4000-8000-000000000002') = 'RE-990000001',
  'case reference carries the finance-system prefix');

-- how many cases there are in all, counted before any role is taken on
create temporary table reg_total as select count(*) as n from public.cases;
grant select on reg_total to authenticated;

set local role authenticated;

-- ================= admin
select pg_temp.act_as('a1111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.assign_case('a3333333-0000-4000-8000-000000000003', 'a2222222-0000-4000-8000-000000000002')$$,
  'admin cannot assign a works case that has no stream');
select public.assign_case('a3333333-0000-4000-8000-000000000001', 'a2222222-0000-4000-8000-000000000002');
select pg_temp.ok((select status = 'not_started' from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  'assigning moves a case from Unassigned to Not Started');
select pg_temp.ok((select count(*) = (select n from reg_total) from public.cases), 'admin sees every case');
select pg_temp.ok((select count(*) = 1 from public.case_margins where case_id = 'a3333333-0000-4000-8000-000000000001' and round(margin, 2) = 0.30 and round(target_margin, 2) = 0.40),
  'admin reads margin 30% and target margin 40%');
select pg_temp.refused($$select public.admin_update_case_field('a3333333-0000-4000-8000-000000000001', 'amount_before_vat_egp', '1100000', '')$$,
  'admin cannot change an invoice value without a note');
select public.admin_update_case_field('a3333333-0000-4000-8000-000000000001', 'amount_before_vat_egp', '1100000', 'Corrected per finance email');
select pg_temp.ok((select amount_before_vat_egp = 1100000 and 'amount_before_vat_egp' = any (overridden_fields) from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  'admin change is saved and the field is marked overridden');
select pg_temp.ok((select count(*) = 1 from public.change_log where record_id = 'a3333333-0000-4000-8000-000000000001' and old_value = '1000000' and new_value = '1100000'),
  'the change is in the change log with old and new values');
select pg_temp.refused($$update public.change_log set note = 'x' where record_id = 'a3333333-0000-4000-8000-000000000001'$$,
  'the change log cannot be edited');

-- ================= project manager
select pg_temp.act_as('a1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from public.cases), 'PM sees only the one case they hold');
select pg_temp.ok((select count(*) = 0 from public.cases where id = 'a3333333-0000-4000-8000-000000000002'),
  'PM cannot read another case by its id');
select pg_temp.ok((select count(*) = 1 from public.case_overview), 'PM sees one row in the overview');
select pg_temp.ok((select count(*) = 0 from public.case_financials), 'PM cannot read dry cost');
select pg_temp.ok((select count(*) = 0 from public.case_margins), 'PM cannot read margin');
select pg_temp.ok((select count(*) = 0 from public.change_log), 'PM cannot read the change log');
select pg_temp.ok((select count(*) = 0 from public.import_batches), 'PM cannot read import history');
select pg_temp.refused($$update public.cases set amount_before_vat_egp = 1 where id = 'a3333333-0000-4000-8000-000000000001'$$,
  'PM cannot write the cases table directly');
select pg_temp.ok((select amount_before_vat_egp = 1100000 from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  'the direct write changed nothing');
select pg_temp.refused($$select public.admin_update_case_field('a3333333-0000-4000-8000-000000000001', 'amount_before_vat_egp', '5', 'note here')$$,
  'PM cannot use the admin edit');
select pg_temp.refused($$select public.assign_case('a3333333-0000-4000-8000-000000000002', 'a2222222-0000-4000-8000-000000000002')$$,
  'PM cannot assign a case to themselves');
select pg_temp.refused($$select public.record_poc('a3333333-0000-4000-8000-000000000002', 0.5)$$,
  'PM cannot record progress on a case they do not hold');
select public.record_poc('a3333333-0000-4000-8000-000000000001', 0.40);
select pg_temp.ok((select status = 'in_progress' and actual_start = current_date from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  'first progress moves the case to In Progress and sets the actual start');
select pg_temp.refused($$select public.record_poc('a3333333-0000-4000-8000-000000000001', 0.30)$$,
  'PM cannot lower the progress without a reason');
select pg_temp.refused($$select public.record_poc('a3333333-0000-4000-8000-000000000001', 1.2)$$,
  'progress above 100% is refused');
select pg_temp.refused($$update public.poc_updates set poc = 0.9 where case_id = 'a3333333-0000-4000-8000-000000000001'$$,
  'POC history cannot be edited');
select public.pm_update_case('a3333333-0000-4000-8000-000000000001', 'in_progress', 'Waiting for tiles', null, 'Chase supplier');
select pg_temp.refused($$select public.pm_update_case('a3333333-0000-4000-8000-000000000001', 'hold', null, '', null)$$,
  'a hold needs a reason');
select pg_temp.refused($$select public.pm_update_case('a3333333-0000-4000-8000-000000000001', 'void', null, null, null)$$,
  'PM cannot void a case');
select pg_temp.refused($$select public.bulk_handover('a2222222-0000-4000-8000-000000000002', 'a2222222-0000-4000-8000-000000000004', 'leaving')$$,
  'PM cannot run a bulk handover');
select pg_temp.refused($$select public.seed_cases('[]'::jsonb)$$, 'PM cannot run the initial load');

-- ================= viewer
select pg_temp.act_as('a1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = (select n from reg_total) from public.cases), 'viewer sees every case');
select pg_temp.ok((select count(*) = 0 from public.case_financials), 'viewer cannot read dry cost');
select pg_temp.refused($$select public.record_poc('a3333333-0000-4000-8000-000000000001', 0.6)$$,
  'viewer cannot record progress');
select pg_temp.refused($$select public.pm_update_case('a3333333-0000-4000-8000-000000000001', 'hold', null, 'x y z', null)$$,
  'viewer cannot edit a case');

-- ================= admin again: lowering, handover, completion
select pg_temp.act_as('a1111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.record_poc('a3333333-0000-4000-8000-000000000001', 0.30)$$,
  'admin cannot lower progress without a reason');
select public.record_poc('a3333333-0000-4000-8000-000000000001', 0.30, 'Site re-measured');
select pg_temp.ok((select poc_current = 0.30 and poc_previous = 0.40 from public.case_latest_poc where case_id = 'a3333333-0000-4000-8000-000000000001'),
  'admin lowered progress with a reason; previous and current are right');
select pg_temp.ok((select round(backlog_egp) = 770000 from public.case_overview where id = 'a3333333-0000-4000-8000-000000000001'),
  'backlog = (1 - POC) x amount before VAT');
select pg_temp.refused($$select public.seed_cases('[]'::jsonb)$$, 'a signed-in admin cannot run the initial load');
select pg_temp.ok(public.bulk_handover('a2222222-0000-4000-8000-000000000002', 'a2222222-0000-4000-8000-000000000004', 'Test PM is leaving') = 1,
  'bulk handover moves the one open case');
select pg_temp.ok((select count(*) = 1 from public.assignments where case_id = 'a3333333-0000-4000-8000-000000000001' and pm_id = 'a2222222-0000-4000-8000-000000000002' and assignment_type = 'previous' and to_date = current_date),
  'the former PM stays on the case as previous, with a date');

select pg_temp.act_as('a1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from public.cases), 'after the handover the former PM no longer sees the case');
-- the plan-keeping reads of case_overview (0050) follow the same read rules
select pg_temp.ok((select count(*) = 0 from public.case_overview_one('a3333333-0000-4000-8000-000000000001')),
  'nor through the one-case read');
select pg_temp.ok((select count(*) = 0 from public.case_overview_many(array['a3333333-0000-4000-8000-000000000001']::uuid[])),
  'nor through the list read');
select pg_temp.act_as('a1111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) = 1 from public.cases), 'the new PM sees it');
select pg_temp.ok((select count(*) = 1 from public.case_overview_one('a3333333-0000-4000-8000-000000000001'))
                  and (select count(*) = 1 from public.case_overview_many(array['a3333333-0000-4000-8000-000000000001']::uuid[])),
  'and reads it through both');
select public.record_poc('a3333333-0000-4000-8000-000000000001', 1);
-- Since 0049 reaching 100% completes the case; its handover email stays due (emails.test.sql).
select pg_temp.ok((select status = 'completed' and actual_finish = public.schedule_today() from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  '100% completes the case, finished today');

-- ================= import rules
select pg_temp.act_as('a1111111-0000-4000-8000-000000000001');
create temp table t_batch as select public.import_begin('test.xls', 'invoice_detail', 'GS') as id;
select pg_temp.ok((select (public.import_cases_chunk((select id from t_batch),
  '[{"invoice_id":"990000001","amount_before_vat_egp":"1234","client_name":"New Name","service":""},
    {"invoice_id":"990000777","amount_before_vat_egp":"5000","service":"Administrative fees","dry_cost_egp":"100"},
    {"invoice_id":"990000778","amount_before_vat_egp":"8000","service":"Swimming Pool"},
    {"invoice_id":"","amount_before_vat_egp":"1"}]'::jsonb)) - 'kept' = '{"added":2,"changed":1,"unchanged":0,"rejected":1}'::jsonb),
  'import: 2 added, 1 changed, 1 rejected');
select pg_temp.ok((select amount_before_vat_egp = 1100000 and client_name = 'New Name' and notes = 'Waiting for tiles' from public.cases where id = 'a3333333-0000-4000-8000-000000000001'),
  'import leaves the overridden value and typed notes alone, and updates other imported fields');
select pg_temp.ok((select category = 'fees' and fee_type = 'admin' and status = 'fees' from public.cases where finance_system = 'GS' and invoice_id = 990000777),
  'an administrative-fees invoice arrives as Fees / Admin');
select pg_temp.ok((select category = 'works' and status = 'unassigned' from public.cases where finance_system = 'GS' and invoice_id = 990000778),
  'a works invoice arrives Unassigned');
select pg_temp.ok((select (public.import_cases_chunk((select id from t_batch),
  '[{"invoice_id":"990000777","amount_before_vat_egp":"5000","service":"Administrative fees","dry_cost_egp":"100"},
    {"invoice_id":"990000778","amount_before_vat_egp":"8000","service":"Swimming Pool"}]'::jsonb)) - 'kept' = '{"added":0,"changed":0,"unchanged":2,"rejected":0}'::jsonb),
  'importing the same rows again changes nothing');
select pg_temp.ok((select (public.import_cases_chunk((select id from t_batch),
  '[{"invoice_id":"990000778","amount_before_vat_egp":"9000","service":""}]'::jsonb)) ->> 'changed' = '1'),
  'a changed invoice value counts as changed');
select pg_temp.ok((select value_changed_flag and service = 'Swimming Pool' from public.cases where finance_system = 'GS' and invoice_id = 990000778),
  'the changed value raises the flag, and a blank never wipes a stored value');

reset role;
rollback;
