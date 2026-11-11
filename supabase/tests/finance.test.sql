-- Finance deferred (0012, docs/SPEC.md → thing 10): who sees it, the viewer
-- switch, the import, and the four ready lists. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/finance.test.sql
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
  ('e1111111-0000-4000-8000-000000000001', 'fin-admin@test.local', '{"full_name":"Fin Admin"}'),
  ('e1111111-0000-4000-8000-000000000002', 'fin-pm@test.local', '{"full_name":"Fin PM"}'),
  ('e1111111-0000-4000-8000-000000000003', 'fin-viewer@test.local', '{"full_name":"Fin Viewer"}');
update public.profiles set role = 'admin' where id = 'e1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'e1111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('e2222222-0000-4000-8000-000000000002', 'Fin PM', 'e1111111-0000-4000-8000-000000000002');

-- cases: completed but deferred; on par; VOID but deferred; an RE quotation finance is ahead on
insert into public.cases (id, finance_system, invoice_id, quotation_id, category, status, total_incl_vat_egp) values
  ('e3333333-0000-4000-8000-000000000001', 'GS', 990600001, 990700001, 'works', 'completed', 1000000),
  ('e3333333-0000-4000-8000-000000000002', 'GS', 990600002, 990700002, 'works', 'in_progress', 1000000),
  ('e3333333-0000-4000-8000-000000000003', 'GS', 990600003, 990700003, 'works', 'void', 500000),
  ('e3333333-0000-4000-8000-000000000004', 'RE', 990600004, 990700004, 'works', 'in_progress', 2000000),
  -- a design fee and a completed case nobody typed progress for
  ('e3333333-0000-4000-8000-000000000006', 'RE', 990600006, 990700006, 'works', 'completed', 80000);
insert into public.cases (id, finance_system, invoice_id, quotation_id, category, fee_type, status, total_incl_vat_egp) values
  ('e3333333-0000-4000-8000-000000000005', 'RE', 990600005, 990700005, 'fees', 'design', 'fees', 50000);
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  ('e3333333-0000-4000-8000-000000000001', '2026-10-24', 1.0, 'migration', '2026-10-30'),
  ('e3333333-0000-4000-8000-000000000002', '2026-10-24', 0.6, 'migration', '2026-10-30'),
  ('e3333333-0000-4000-8000-000000000004', '2026-10-24', 0.3, 'migration', '2026-10-30');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('e3333333-0000-4000-8000-000000000002', 'e2222222-0000-4000-8000-000000000002', 'current', '2026-01-05');

set local role authenticated;

-- ================= import
select pg_temp.act_as('e1111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.import_finance('GS', 'x.xlsx', '2026-11-01', '[{"key":1,"amount":1,"remaining":1}]')$$,
  'a PM cannot upload a finance file');

select pg_temp.act_as('e1111111-0000-4000-8000-000000000001');
select public.import_finance('GS', 'AD Deferred as of Nov 01, 2026.xlsx', '2026-11-01', '[
  {"key": 990600001, "amount": 1000000, "remaining": 200000},
  {"key": 990600002, "amount": 1000000, "remaining": 400000},
  {"key": 990600003, "amount": 500000, "remaining": 500000},
  {"key": 990699999, "amount": 300000, "remaining": 300000}
]'::jsonb);
select public.import_finance('RE', 'Extra Work Deferred revenue analysis as of 31Oct 2026.xlsx', '2026-10-31', '[
  {"key": 990700004, "amount": 2000000, "remaining": 1000000, "poc": 0.5},
  {"key": 990700005, "amount": 50000, "remaining": 0, "poc": 1},
  {"key": 990700006, "amount": 80000, "remaining": 0, "poc": 1}
]'::jsonb);
select pg_temp.refused($$select public.import_finance('GS', 'dup.xlsx', '2026-12-01', '[{"key":5,"amount":1,"remaining":1},{"key":5,"amount":1,"remaining":1}]')$$,
  'a file with the same invoice twice is refused');

-- ================= comparison (as the admin)
select pg_temp.ok((select round(pm_deferred) = 400000 and round(difference) = 0 and not finance_ahead
                   from finance_comparison where key_id = 990600002),
  'PM deferred = (1 − 60%) × 1,000,000 = 400,000; same as finance');
select pg_temp.ok((select completed_but_deferred from finance_comparison where key_id = 990600001),
  'completed by the PM but 200,000 still deferred: listed');
select pg_temp.ok((select void_but_deferred from finance_comparison where key_id = 990600003),
  'VOID but still deferred: listed');
select pg_temp.ok((select not_in_register from finance_comparison where key_id = 990699999),
  'in the finance file but not in the register: listed');
select pg_temp.ok((select finance_ahead and round(finance_poc, 2) = 0.50 and round(pm_poc, 2) = 0.30
                   from finance_comparison where finance_system = 'RE' and key_id = 990700004),
  'RE matched by quotation: finance 50% vs PM 30% is finance ahead');
select pg_temp.ok((select round(finance_poc, 2) = 0.80 from finance_comparison where key_id = 990600001),
  'GS finance POC is implied by what remains (1 − 200k / 1M)');

select pg_temp.ok((select not finance_ahead and round(pm_deferred) = 0 from finance_comparison where key_id = 990700005),
  'a fee has nothing left to deliver: not flagged as finance ahead');
select pg_temp.ok((select not finance_ahead and pm_poc = 1 from finance_comparison where key_id = 990700006),
  'a completed case counts as done even with no progress typed');

-- a newer GS month replaces the older one in the comparison
select public.import_finance('GS', 'AD Deferred as of Dec 01, 2026.xlsx', '2026-12-01', '[
  {"key": 990600002, "amount": 1000000, "remaining": 100000}
]'::jsonb);
select pg_temp.ok((select count(*) = 1 and min(as_of) = '2026-12-01' from finance_comparison where finance_system = 'GS'),
  'the comparison uses the latest month only');
select pg_temp.ok((select count(*) = 3 from finance_uploads
                   where uploaded_by = 'e1111111-0000-4000-8000-000000000001'),
  'every upload is kept');

-- ================= who sees it
select pg_temp.act_as('e1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 0 from finance_comparison) and (select count(*) = 0 from finance_uploads),
  'a viewer sees no finance figures while the switch is off');
select pg_temp.refused($$select public.set_finance_for_viewers(true)$$, 'a viewer cannot switch it on');

select pg_temp.act_as('e1111111-0000-4000-8000-000000000001');
select public.set_finance_for_viewers(true);

select pg_temp.act_as('e1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 4 from finance_comparison), 'once switched on, the viewer sees them');

select pg_temp.act_as('e1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from finance_comparison) and (select count(*) = 0 from finance_rows),
  'a PM never sees finance figures, not even on their own case');
select pg_temp.refused($$update app_settings set value = 'true' where key = 'finance_visible_to_viewers'$$,
  'a PM cannot change the setting directly');

rollback;
