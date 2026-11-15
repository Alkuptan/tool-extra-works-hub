-- Cases added by hand, and newsletters sent landing in the unit's log (0025,
-- plan 016). Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/manual_cases.test.sql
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
  ('a9111111-0000-4000-8000-000000000001', 'mc-admin@test.local', '{"full_name":"MC Admin"}'),
  ('a9111111-0000-4000-8000-000000000002', 'mc-pm@test.local', '{"full_name":"MC PM"}'),
  ('a9111111-0000-4000-8000-000000000003', 'mc-viewer@test.local', '{"full_name":"MC Viewer"}');
update public.profiles set role = 'admin' where id = 'a9111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'a9111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('a9222222-0000-4000-8000-000000000002', 'MC PM', 'a9111111-0000-4000-8000-000000000002');
insert into public.units (id, unit_code) values ('a9444444-0000-4000-8000-000000000001', 'MC-1');
insert into public.editions (id, footer_label, footer_date, created_by) values
  ('a9555555-0000-4000-8000-000000000001', 'Test Newsletter', '2026-03-01', 'a9111111-0000-4000-8000-000000000001');

set local role authenticated;

-- ================= adding a case by hand
select pg_temp.act_as('a9111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"1000"}', 'Paid outside iGouna')$$,
  'a PM cannot add a case');
select pg_temp.act_as('a9111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"1000"}', 'Paid outside iGouna')$$,
  'a viewer cannot add a case');

select pg_temp.act_as('a9111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"1000"}', '')$$,
  'a case cannot be added without a note');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","stream":"after_delivery","amount_before_vat_egp":"1000"}', 'No unit')$$,
  'a case needs a unit');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","amount_before_vat_egp":"1000"}', 'No stream')$$,
  'a works case needs its stream');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery"}', 'No amount')$$,
  'a case needs its amount');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"1000","contractual_duration_days":"0"}', 'Zero days')$$,
  'a duration of zero days is refused');

create temporary table made as
  select public.admin_create_case(
    '{"finance_system":"GS","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"250000",
      "quotation_id":"990700","scope_of_work":"Pergola","client_name":"Test Client","invoice_paid_on":"2026-03-05",
      "contractual_duration_days":"90","duration_days":"60","notes":"Paid by transfer"}'::jsonb,
    'Paid outside iGouna') as id;
select pg_temp.ok((
    select c.placeholder_invoice_number and c.invoice_id > 900000000 and not c.in_igouna_report
       and c.status = 'unassigned' and c.category = 'works' and c.record_class = 'active'
       and c.amount_before_vat_egp = 250000 and c.total_incl_vat_egp = 250000
       and c.contractual_duration_days = 90 and c.duration_days = 60 and c.scope_of_work = 'Pergola'
    from cases c, made where c.id = made.id),
  'with no invoice number the case gets a placeholder and starts Unassigned, with its durations');
select pg_temp.ok((select count(*) = 1 from change_log, made where record_id = made.id and field = 'created' and note = 'Paid outside iGouna'),
  'the addition is in the change history with its note');
create temporary table made2 as
  select public.admin_create_case(
    '{"finance_system":"GS","unit_code":"MC-1","stream":"before_delivery","amount_before_vat_egp":"10"}', 'Second by hand') as id;
select pg_temp.ok((
    select c2.invoice_id = c1.invoice_id + 1
    from cases c1, cases c2, made, made2 where c1.id = made.id and c2.id = made2.id),
  'the next placeholder is the next number');
create temporary table made3 as
  select public.admin_create_case(
    '{"finance_system":"RE","invoice_id":"990700123","unit_code":"MC-1","category":"fees","amount_before_vat_egp":"500"}', 'Fee by hand') as id;
select pg_temp.ok((
    select c.status = 'fees' and c.category = 'fees' and c.fee_type = 'other' and c.invoice_id = 990700123
    from cases c, made3 where c.id = made3.id),
  'a fees case keeps its own invoice number and is filed as Fees');
select pg_temp.refused($$select public.admin_create_case('{"finance_system":"RE","invoice_id":"990700123","unit_code":"MC-1","stream":"after_delivery","amount_before_vat_egp":"1"}', 'Twice')$$,
  'an invoice already in the register is refused');

-- the duration can be changed afterwards, with a note
select public.admin_update_case_field((select id from made), 'contractual_duration_days', '120', 'Client agreed a longer period');
select public.admin_update_case_field((select id from made), 'duration_days', '75', 'Planned to match');
select pg_temp.ok((select contractual_duration_days = 120 and duration_days = 75 from cases, made where cases.id = made.id),
  'an admin changes both durations');
select pg_temp.ok((select schedule_duration_days is not null from case_overview, made where case_overview.id = made.id),
  'the schedule picks the duration up');

-- ================= a newsletter marked sent lands in the unit's log
select public.assign_case((select id from made), 'a9222222-0000-4000-8000-000000000002', false, 'Test assignment');
select pg_temp.act_as('a9111111-0000-4000-8000-000000000002');
insert into edition_units (id, edition_id, unit_id, sent_at, sent_by) values
  ('a9666666-0000-4000-8000-000000000001', 'a9555555-0000-4000-8000-000000000001', 'a9444444-0000-4000-8000-000000000001',
   '2026-03-10 09:00+02', 'a9111111-0000-4000-8000-000000000002');
select pg_temp.ok((
    select count(*) = 1 and bool_and(l.kind = 'update' and l.logged_on = '2026-03-10' and l.unit_code = 'MC-1'
                                     and l.case_id = made.id and l.pm_id = 'a9222222-0000-4000-8000-000000000002'
                                     and l.note = 'Newsletter sent: Test Newsletter, 01 Mar 2026')
    from case_log l, made where l.edition_unit_id = 'a9666666-0000-4000-8000-000000000001' and l.removed_at is null),
  'sending a newsletter records one update on the PM''s case of that unit, on the day sent');
update edition_units set exported_at = now() where id = 'a9666666-0000-4000-8000-000000000001';
update edition_units set sent_at = '2026-03-11 09:00+02' where id = 'a9666666-0000-4000-8000-000000000001';
select pg_temp.ok((select count(*) = 1 from case_log where edition_unit_id = 'a9666666-0000-4000-8000-000000000001' and removed_at is null),
  'saving it again does not record a second update');
update edition_units set sent_at = null, sent_by = null where id = 'a9666666-0000-4000-8000-000000000001';
select pg_temp.ok((select count(*) = 0 from case_log where edition_unit_id = 'a9666666-0000-4000-8000-000000000001' and removed_at is null)
                  and (select count(*) = 1 from case_log where edition_unit_id = 'a9666666-0000-4000-8000-000000000001'),
  'un-marking it removes the update (kept, marked removed)');
update edition_units set sent_at = '2026-03-12 09:00+02', sent_by = 'a9111111-0000-4000-8000-000000000002'
  where id = 'a9666666-0000-4000-8000-000000000001';
select pg_temp.ok((select count(*) = 1 from case_log where edition_unit_id = 'a9666666-0000-4000-8000-000000000001' and removed_at is null and logged_on = '2026-03-12'),
  'marking it sent again records it on the new day');
select pg_temp.refused($$insert into case_log (unit_code, kind, logged_on) values ('MC-1', 'update', '2026-03-01')$$,
  'still nobody writes the log table directly');

select pg_temp.act_as('a9111111-0000-4000-8000-000000000001');
select pg_temp.ok((
    select (d -> 'log_totals' ->> 'newsletters')::int = 1
    from (select public.dashboard('after_delivery', 2026, 3, null, null, null, null, null, 'MC-1') as d) x),
  'the dashboard counts it as a newsletter sent');

rollback;
