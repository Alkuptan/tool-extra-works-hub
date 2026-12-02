-- Bulk edit of All cases and the planning-sheet update (0026, plan 017).
-- Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/bulk_edit.test.sql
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
  ('aa111111-0000-4000-8000-000000000001', 'be-admin@test.local', '{"full_name":"BE Admin"}'),
  ('aa111111-0000-4000-8000-000000000002', 'be-pm@test.local', '{"full_name":"BE PM"}'),
  ('aa111111-0000-4000-8000-000000000003', 'be-viewer@test.local', '{"full_name":"BE Viewer"}');
update public.profiles set role = 'admin' where id = 'aa111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'aa111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id, name_variants) values
  ('aa222222-0000-4000-8000-000000000001', 'BE First PM', 'aa111111-0000-4000-8000-000000000002', '{}'),
  ('aa222222-0000-4000-8000-000000000002', 'BE Second PM', null, '{"be second"}');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, invoice_date) values
  ('aa333333-0000-4000-8000-000000000001', 'GS', 990600001, 'BE-1', 'after_delivery', 'works', 'unassigned', 100000, '2026-03-10'),
  ('aa333333-0000-4000-8000-000000000002', 'GS', 990600002, 'BE-2', 'after_delivery', 'works', 'not_started', 200000, '2026-03-11'),
  ('aa333333-0000-4000-8000-000000000003', 'GS', 990600003, 'BE-3', 'after_delivery', 'works', 'in_progress', 300000, '2026-03-12');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('aa333333-0000-4000-8000-000000000002', 'aa222222-0000-4000-8000-000000000001', 'current', '2026-03-11'),
  ('aa333333-0000-4000-8000-000000000003', 'aa222222-0000-4000-8000-000000000001', 'current', '2026-03-12');
insert into public.poc_updates (case_id, week_start, poc, source) values
  ('aa333333-0000-4000-8000-000000000003', '2026-03-14', 0.5, 'migration');

-- ================= the planning sheet (server script only)
select pg_temp.ok((
    select jsonb_array_length(o -> 'changes') = 5 and (o ->> 'applied')::boolean = false
    from (select public.apply_sheet_update('[
      {"invoice_id":"990600001","pm_name":"be second","poc":"","fields":{"scope_of_work":"Pergola","contractual_duration_days":"90","zone":"","status":"not_started"}},
      {"invoice_id":"990600003","pm_name":"BE Second PM","poc":"0.75","fields":{"status":"in_progress"}},
      {"invoice_id":"990699999","pm_name":"","poc":"","fields":{}}]'::jsonb, 'Sheet test', false) as o) x),
  'a report lists the five changes and applies nothing');
select pg_temp.ok((select scope_of_work is null and status = 'unassigned' from cases where id = 'aa333333-0000-4000-8000-000000000001'),
  'the report wrote nothing');

create temporary table applied as
  select public.apply_sheet_update('[
    {"invoice_id":"990600001","pm_name":"be second","poc":"","fields":{"scope_of_work":"Pergola","contractual_duration_days":"90","zone":"","status":"not_started"}},
    {"invoice_id":"990600002","pm_name":"BE Second PM","poc":"","fields":{"status":"hold"}},
    {"invoice_id":"990600003","pm_name":"BE Second PM","poc":"0.75","fields":{"status":"in_progress"}},
    {"invoice_id":"990699999","pm_name":"","poc":"","fields":{}}]'::jsonb, 'Sheet test', true) as o;
select pg_temp.ok((select scope_of_work = 'Pergola' and contractual_duration_days = 90 and zone is null and status = 'not_started'
                   from cases where id = 'aa333333-0000-4000-8000-000000000001'),
  'the sheet fills scope and duration; its blank zone wipes nothing');
select pg_temp.ok((select count(*) = 1 from assignments where case_id = 'aa333333-0000-4000-8000-000000000001'
                     and pm_id = 'aa222222-0000-4000-8000-000000000002' and to_date is null and assignment_type = 'current'),
  'a case nobody holds gets the sheet''s PM, found by a name variant');
select pg_temp.ok((select count(*) = 1 from assignments where case_id = 'aa333333-0000-4000-8000-000000000003' and to_date is null),
  'a case somebody holds keeps its PM');
select pg_temp.ok((select poc = 0.75 from poc_updates where case_id = 'aa333333-0000-4000-8000-000000000003' order by entered_at desc limit 1),
  'progress goes up to the sheet''s figure');
select pg_temp.ok((select status = 'not_started' from cases where id = 'aa333333-0000-4000-8000-000000000002'),
  'Hold is not entered from the sheet');
select pg_temp.ok((select count(*) = 3 from change_log where note = 'Sheet test' and record_id = 'aa333333-0000-4000-8000-000000000001'),
  'each field changed is in the change history');
select pg_temp.ok((select jsonb_array_length(o -> 'skipped') = 2 from applied),
  'the Hold change and the unknown invoice are reported as left alone');
select pg_temp.ok((
    select jsonb_array_length(o -> 'changes') = 0
    from (select public.apply_sheet_update('[
      {"invoice_id":"990600003","pm_name":"","poc":"0.6","fields":{}}]'::jsonb, 'Sheet test', true) as o) x)
    and (select poc = 0.75 from poc_updates where case_id = 'aa333333-0000-4000-8000-000000000003' order by entered_at desc limit 1),
  'a lower progress in the sheet is not applied');

-- the Before Delivery workbook: the same invoice number in the other finance system
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, invoice_date) values
  ('aa333333-0000-4000-8000-000000000009', 'RE', 990600003, 'BE-RE1', 'before_delivery', 'works', 'not_started', 900000, '2026-03-12');
select pg_temp.ok((
    select jsonb_array_length(o -> 'changes') = 3
    from (select public.apply_sheet_update_for('RE', '[
      {"invoice_id":"990600003","pm_name":"","poc":"0.2","fields":{"scope_of_work":"Outdoor Room","status":"in_progress"}}]'::jsonb, 'BD sheet test', true) as o) x),
  'the Before Delivery sheet updates the OD Real Estate case of that invoice number');
select pg_temp.ok((select scope_of_work = 'Outdoor Room' and status = 'in_progress' from cases where id = 'aa333333-0000-4000-8000-000000000009')
              and (select poc = 0.2 from poc_updates where case_id = 'aa333333-0000-4000-8000-000000000009')
              and (select scope_of_work is distinct from 'Outdoor Room' from cases where id = 'aa333333-0000-4000-8000-000000000003')
              and (select poc = 0.75 from poc_updates where case_id = 'aa333333-0000-4000-8000-000000000003' order by entered_at desc limit 1),
  'and leaves the Gouna Services case with the same number alone');
select pg_temp.refused($$select public.apply_sheet_update_for('XX', '[]'::jsonb, 'Unknown system', true)$$,
  'an unknown finance system is refused');

set local role authenticated;
select pg_temp.act_as('aa111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.apply_sheet_update_for('RE', '[]'::jsonb, 'As an admin', true)$$,
  'the sheet update for either system cannot be called from the app');
select pg_temp.refused($$select public.apply_sheet_update('[]'::jsonb, 'As an admin', true)$$,
  'the sheet update cannot be called from the app, even by an admin');

-- ================= bulk edit
select pg_temp.act_as('aa111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.admin_bulk_save('{"changes":[{"case_id":"aa333333-0000-4000-8000-000000000002","field":"scope_of_work","value":"X"}]}', 'PM tries')$$,
  'a PM cannot save bulk changes');
select pg_temp.act_as('aa111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.admin_bulk_save('{"assignments":[{"case_id":"aa333333-0000-4000-8000-000000000002","pm_id":"aa222222-0000-4000-8000-000000000002"}]}', 'Viewer tries')$$,
  'a viewer cannot save bulk changes');

select pg_temp.act_as('aa111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.admin_bulk_save('{"changes":[{"case_id":"aa333333-0000-4000-8000-000000000002","field":"scope_of_work","value":"X"}]}', '')$$,
  'bulk changes need a note');
select pg_temp.refused($$select public.admin_bulk_save('{"changes":[
    {"case_id":"aa333333-0000-4000-8000-000000000002","field":"scope_of_work","value":"Landscape"},
    {"case_id":"aa333333-0000-4000-8000-000000000003","field":"duration_days","value":"abc"}]}', 'One bad value')$$,
  'one bad value refuses the whole save');
select pg_temp.ok((select scope_of_work is null from cases where id = 'aa333333-0000-4000-8000-000000000002'),
  'and the good change before it was undone with it');

create temporary table saved as
  select public.admin_bulk_save('{
    "changes":[
      {"case_id":"aa333333-0000-4000-8000-000000000002","field":"scope_of_work","value":"Landscape"},
      {"case_id":"aa333333-0000-4000-8000-000000000002","field":"contractual_duration_days","value":"120"},
      {"case_id":"aa333333-0000-4000-8000-000000000003","field":"duration_days","value":"45"}],
    "assignments":[
      {"case_id":"aa333333-0000-4000-8000-000000000002","pm_id":"aa222222-0000-4000-8000-000000000002"},
      {"case_id":"aa333333-0000-4000-8000-000000000003","pm_id":"aa222222-0000-4000-8000-000000000002"}],
    "new_cases":[
      {"finance_system":"GS","unit_code":"BE-9","stream":"before_delivery","amount_before_vat_egp":"50000","scope_of_work":"Jetty","pm_id":"aa222222-0000-4000-8000-000000000001"}]}'::jsonb,
    'Monthly reshuffle') as o;
select pg_temp.ok((select (o ->> 'changed')::int = 3 and (o ->> 'assigned')::int = 2 and (o ->> 'added')::int = 1 from saved),
  'one save: three fields, two assignments, one new case');
select pg_temp.ok((select scope_of_work = 'Landscape' and contractual_duration_days = 120 from cases where id = 'aa333333-0000-4000-8000-000000000002')
                  and (select duration_days = 45 from cases where id = 'aa333333-0000-4000-8000-000000000003'),
  'the fields are changed');
select pg_temp.ok((
    select count(*) filter (where pm_id = 'aa222222-0000-4000-8000-000000000002' and to_date is null and assignment_type = 'current') = 2
       and count(*) filter (where pm_id = 'aa222222-0000-4000-8000-000000000001' and assignment_type = 'previous' and to_date is not null) = 2
    from assignments where case_id in ('aa333333-0000-4000-8000-000000000002', 'aa333333-0000-4000-8000-000000000003')),
  'both cases moved to the second PM; the first stays on their history');
select pg_temp.ok((
    select c.status = 'not_started' and c.placeholder_invoice_number and c.scope_of_work = 'Jetty'
       and exists (select 1 from assignments a where a.case_id = c.id and a.pm_id = 'aa222222-0000-4000-8000-000000000001' and a.to_date is null)
    from cases c where c.unit_code = 'BE-9'),
  'the new case is added and assigned in the same save');
select pg_temp.ok((select count(*) = 4 from change_log where note = 'Monthly reshuffle'),
  'the field changes and the new case are in the change history with the note');

rollback;
