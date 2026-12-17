-- The unit dates sheet (0039): the admin's sheet sets the three dates and the
-- legacy tag; a legacy unit is planned like a unit that is not in the list; a
-- case with no After / Before set takes it from the dates. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/unit_dates_sheet.test.sql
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
  ('5d111111-0000-4000-8000-000000000001', 'ud-admin@test.local', '{"full_name":"UD Admin"}'),
  ('5d111111-0000-4000-8000-000000000002', 'ud-pm@test.local', '{"full_name":"UD PM"}'),
  ('5d111111-0000-4000-8000-000000000003', 'ud-viewer@test.local', '{"full_name":"UD Viewer"}');
update public.profiles set role = 'admin' where id = '5d111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '5d111111-0000-4000-8000-000000000002';

insert into public.units (unit_code, delivery_date, handover_date) values
  ('UD-A', '2027-12-31', null), ('UD-B', '2026-06-30', '2026-07-15'), ('UD-C', null, null);
insert into public.units (unit_code, delivery_date, handover_date, status) values
  ('UD-H', null, null, 'Handover'), ('UD-HD', '2027-12-31', null, 'Handover'), ('UD-U', null, null, 'unsold');

-- ================= After / Before from the dates
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-A') = 'before_delivery', 'paid more than 6 months before delivery: Before Delivery');
select pg_temp.ok(public.stream_by_dates('2027-06-30', 'UD-A') = 'after_delivery', 'paid 6 months before delivery to the day: After Delivery');
select pg_temp.ok(public.stream_by_dates('2027-06-29', 'UD-A') = 'before_delivery', 'paid one day earlier: Before Delivery');
select pg_temp.ok(public.stream_by_dates('2028-02-01', 'UD-A') = 'after_delivery', 'paid after delivery: After Delivery');
select pg_temp.ok(public.stream_by_dates('2026-08-01', 'UD-B') = 'after_delivery', 'paid after the handover: After Delivery');
select pg_temp.ok(public.stream_by_dates('2025-08-01', 'UD-B') = 'before_delivery', 'paid long before a late handover: Before Delivery');
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-C') is null, 'a unit with no dates: left for the admin');
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-NONE') is null, 'a unit that is not in the list: left for the admin');
select pg_temp.ok(public.stream_by_dates(null, 'UD-A') is null, 'not paid yet: left for the admin');
-- 0076: a handed-over unit with no dates
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-H') = 'after_delivery', 'a handed-over unit with no dates: After Delivery');
select pg_temp.ok(public.stream_by_dates(null, 'UD-H') = 'after_delivery', 'also when the case has no paid date');
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-HD') = 'before_delivery', 'a handed-over unit WITH a date keeps the rule by the dates');
select pg_temp.ok(public.stream_by_dates('2027-03-01', 'UD-U') is null, 'a unit not handed over with no dates: still left for the admin');

insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, fee_type, status, amount_before_vat_egp, total_incl_vat_egp, invoice_paid_on) values
  ('5d333333-0000-4000-8000-0000000000a1', 'GS', 990700001, 'UD-A', null, 'works', null, 'unassigned', 100000, 114000, '2027-03-01'),
  ('5d333333-0000-4000-8000-0000000000a2', 'GS', 990700002, 'UD-A', 'after_delivery', 'works', null, 'unassigned', 100000, 114000, '2027-03-01'),
  ('5d333333-0000-4000-8000-0000000000c1', 'GS', 990700003, 'UD-C', null, 'works', null, 'unassigned', 100000, 114000, '2027-03-01'),
  ('5d333333-0000-4000-8000-0000000000d1', 'GS', 990700004, 'UD-OLD', null, 'works', null, 'unassigned', 100000, 114000, '2027-03-01'),
  ('5d333333-0000-4000-8000-0000000000f1', 'GS', 990700005, 'UD-A', null, 'fees', 'admin', 'unassigned', 100000, 114000, '2027-03-01');
select pg_temp.ok((select stream = 'before_delivery' from public.cases where invoice_id = 990700001), 'a new case with nothing set takes Before Delivery from the dates');
select pg_temp.ok((select stream = 'after_delivery' from public.cases where invoice_id = 990700002), 'a case that has it set is left as it is');
select pg_temp.ok((select stream is null from public.cases where invoice_id = 990700003), 'a new case on a unit with no dates stays empty');
select pg_temp.ok((select stream is null from public.cases where invoice_id = 990700005), 'a fees invoice is not given one');
update public.cases set status = 'not_started' where invoice_id = 990700002;
select pg_temp.ok((select stream = 'after_delivery' from public.cases where invoice_id = 990700002), 'changing a case does not change what was set');

-- ================= who may use the sheet
set local role authenticated;
select pg_temp.act_as('5d111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.set_unit_dates('[{"unit_code":"UD-A","delivery_date":"2028-01-01","legacy":false}]', 'by a PM')$$, 'a project manager uploading the sheet');
select pg_temp.refused($$update public.units set is_legacy_unit = true where unit_code = 'UD-A'$$, 'a project manager marking a unit legacy directly');
select pg_temp.ok((select jsonb_array_length(public.unit_dates_sheet() -> 'units') = 0), 'a project manager gets an empty sheet');
select pg_temp.act_as('5d111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.set_unit_dates('[{"unit_code":"UD-A","delivery_date":"2028-01-01","legacy":false}]', 'by a viewer')$$, 'a viewer uploading the sheet');
select pg_temp.ok((select jsonb_array_length(public.unit_dates_sheet() -> 'units') = 0), 'a viewer gets an empty sheet');

-- ================= the admin's sheet
select pg_temp.act_as('5d111111-0000-4000-8000-000000000001');
select pg_temp.ok((select public.unit_dates_sheet() -> 'missing' @> '[{"unit_code":"UD-OLD","cases":1}]'), 'the sheet names a unit that cases carry and the list does not have');
select pg_temp.ok((select public.unit_dates_sheet() -> 'units' @> '[{"unit_code":"UD-A","delivery_date":"2027-12-31","cases":3,"legacy":false}]'), 'the sheet lists a unit with its dates and its cases');
select pg_temp.refused($$select public.set_unit_dates('[{"unit_code":"UD-A","delivery_date":"2028-01-01","legacy":false}]', '')$$, 'an upload with no note');
select pg_temp.refused($$select public.set_unit_dates('[{"unit_code":"UD-A","delivery_date":"soon","legacy":false}]', 'bad date')$$, 'an upload with something that is not a date');
select pg_temp.ok((select delivery_date = '2027-12-31' from public.units where unit_code = 'UD-A'), 'a refused upload changes nothing');

select pg_temp.ok(
  (select public.set_unit_dates('[
     {"unit_code":"ud-c","delivery_date":"2027-04-30","readiness_date":"2027-04-01","legacy":false},
     {"unit_code":"UD-B","handover_date":"","legacy":false},
     {"unit_code":"UD-NEW","delivery_date":"2029-01-01","legacy":false},
     {"unit_code":"UD-OLD","legacy":true}
   ]', 'December sheet')) = '{"units":4,"added":2,"legacy":1,"cases_set":2}'::jsonb,
  'the upload reports units changed, added, marked legacy and cases filled');
select pg_temp.ok((select delivery_date = '2027-04-30' and readiness_date = '2027-04-01' and manually_edited_fields @> array['delivery_date','readiness_date'] from public.units where unit_code = 'UD-C'),
  'dates from the sheet are stored and kept as typed by the admin');
select pg_temp.ok((select handover_date is null and delivery_date = '2026-06-30' from public.units where unit_code = 'UD-B'), 'an empty cell clears that date only');
select pg_temp.ok((select delivery_date = '2029-01-01' and not is_legacy_unit from public.units where unit_code = 'UD-NEW'), 'a unit the list did not have is added');
select pg_temp.ok((select is_legacy_unit and delivery_date is null from public.units where unit_code = 'UD-OLD'), 'a unit left out of the sheet is added as a legacy unit');
select pg_temp.ok((select stream = 'after_delivery' from public.cases where invoice_id = 990700003), 'the empty case on UD-C is now After Delivery (paid within 6 months of delivery)');
select pg_temp.ok((select stream = 'after_delivery' from public.cases where invoice_id = 990700004), 'the empty case on the legacy unit is now After Delivery');
select pg_temp.ok((select stream = 'before_delivery' from public.cases where invoice_id = 990700001), 'cases that had it set are left alone');
select pg_temp.ok((select count(*) >= 5 from public.change_log where note = 'December sheet' and table_name = 'units'), 'every change is in the history with the note');
select pg_temp.ok((select planned_start = '2027-03-31' from public.case_overview where invoice_id = 990700004),
  'a legacy unit''s case is planned from the payment date + 30, not from today');

-- the legacy tag comes off from the sheet too
select public.set_unit_dates('[{"unit_code":"UD-OLD","handover_date":"2020-05-01","legacy":false}]', 'not legacy after all');
select pg_temp.ok((select not is_legacy_unit and handover_date = '2020-05-01' from public.units where unit_code = 'UD-OLD'), 'clearing Legacy in the sheet removes the tag');

rollback;
