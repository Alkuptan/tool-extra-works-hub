-- Filling from old planning sheets (0033, plan 023). Runs on the loaded
-- database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/old_sheet_fill.test.sql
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
  ('af111111-0000-4000-8000-000000000001', 'os-admin@test.local', '{"full_name":"OS Admin"}');
update public.profiles set role = 'admin' where id = 'af111111-0000-4000-8000-000000000001';
insert into public.project_managers (id, name, is_active, name_variants) values
  ('af222222-0000-4000-8000-000000000001', 'OS Old PM', false, '{"os old"}'),
  ('af222222-0000-4000-8000-000000000002', 'OS Now PM', true, '{}');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, record_class, amount_before_vat_egp, scope_of_work, zone) values
  -- an old case the tool knows nothing about
  ('af333333-0000-4000-8000-000000000001', 'GS', 990700001, 'OS-1', null, 'works', 'completed', 'historic', 100000, null, null),
  -- a case the tool already keeps: scope, progress and a PM
  ('af333333-0000-4000-8000-000000000002', 'GS', 990700002, 'OS-2', 'after_delivery', 'works', 'in_progress', 'active', 200000, 'Pergola', 'Golf'),
  -- open in the tool, closed in the old sheet
  ('af333333-0000-4000-8000-000000000003', 'GS', 990700003, 'OS-3', 'after_delivery', 'works', 'unassigned', 'active', 300000, null, null),
  -- on hold, and a fees invoice
  ('af333333-0000-4000-8000-000000000004', 'GS', 990700004, 'OS-4', 'after_delivery', 'works', 'hold', 'active', 400000, null, null);
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, fee_type, status, record_class, amount_before_vat_egp) values
  ('af333333-0000-4000-8000-000000000005', 'GS', 990700005, 'OS-5', 'after_delivery', 'fees', 'other', 'fees', 'active', 5000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('af333333-0000-4000-8000-000000000002', 'af222222-0000-4000-8000-000000000002', 'current', '2026-03-11');
insert into public.poc_updates (case_id, week_start, poc, source) values
  ('af333333-0000-4000-8000-000000000002', '2026-03-14', 0.5, 'tool');

create temporary table os_rows (rows jsonb);
insert into os_rows values ('[
  {"invoice_id":"990700001","as_of":"2022-01-25","pm_name":"os old","poc":"1","contractor":"RSC Golf (agreement 1063)","fields":{"stream":"after_delivery","scope_of_work":"Swimming Pool","zone":"Golf","invoice_paid_on":"2021-06-08","actual_finish":"2022-01-25","status":"completed","notes":"Client delay","client_email":"old@client.test"}},
  {"invoice_id":"990700002","as_of":"2024-12-31","pm_name":"OS Old PM","poc":"1","fields":{"scope_of_work":"Old words","zone":"Phases","duration_days":"60","status":"completed"}},
  {"invoice_id":"990700003","as_of":"2024-06-01","pm_name":"Nobody Known","poc":"1","fields":{"scope_of_work":"Landscape","status":"completed","actual_finish":"2024-06-01"}},
  {"invoice_id":"990700004","as_of":"2024-12-31","pm_name":"","poc":"0.4","fields":{"status":"completed"}},
  {"invoice_id":"990700005","as_of":"2024-12-31","pm_name":"","poc":"1","fields":{"status":"completed","scope_of_work":"Design fees"}},
  {"invoice_id":"990799999","as_of":"2024-12-31","pm_name":"","poc":"","fields":{}}]'::jsonb);

select pg_temp.ok((
    select (o ->> 'applied')::boolean = false and jsonb_array_length(o -> 'changes') > 5
    from (select public.apply_old_sheet('GS', (select rows from os_rows), 'Old sheet test', false) as o) x),
  'a report lists the changes and applies nothing');
select pg_temp.ok((select scope_of_work is null and stream is null from cases where id = 'af333333-0000-4000-8000-000000000001')
              and (select count(*) from poc_updates where case_id = 'af333333-0000-4000-8000-000000000001') = 0,
  'the report wrote nothing');

create temporary table os_out as select public.apply_old_sheet('GS', (select rows from os_rows), 'Old sheet test', true) as o;

-- an empty old case is filled, with its progress and PM dated in the past
select pg_temp.ok((select stream = 'after_delivery' and scope_of_work = 'Swimming Pool' and zone = 'Golf'
                          and invoice_paid_on = '2021-06-08' and actual_finish = '2022-01-25' and status = 'completed' and record_class = 'historic'
                   from cases where id = 'af333333-0000-4000-8000-000000000001'),
  'an empty old case is filled from the sheet');
select pg_temp.ok((select poc = 1 and source = 'migration' and week_start <= '2022-01-25' and week_start > '2022-01-17'
                          and (entered_at at time zone 'Africa/Cairo')::date = '2022-01-25'
                   from poc_updates where case_id = 'af333333-0000-4000-8000-000000000001'),
  'its progress is dated the day it finished, not today');
select pg_temp.ok((select achieved_pct = 0 and poc_start = 1 from case_month_progress where case_id = 'af333333-0000-4000-8000-000000000001'),
  'so it does not count as progress gained this month');
select pg_temp.ok((select pm_id = 'af222222-0000-4000-8000-000000000001' and from_date = '2022-01-25' and inferred and to_date is null
                   from assignments where case_id = 'af333333-0000-4000-8000-000000000001'),
  'its PM is found by an older spelling and dated in the past');

-- a case the tool already keeps is not overwritten
select pg_temp.ok((select scope_of_work = 'Pergola' and zone = 'Golf' and status = 'completed' and duration_days = 60
                   from cases where id = 'af333333-0000-4000-8000-000000000002'),
  'values the tool has are kept; an empty one is filled; an open case the sheet closed is closed');
select pg_temp.ok((select count(*) = 1 and max(poc) = 0.5 from poc_updates where case_id = 'af333333-0000-4000-8000-000000000002')
              and (select count(*) = 1 and bool_and(pm_id = 'af222222-0000-4000-8000-000000000002') from assignments where case_id = 'af333333-0000-4000-8000-000000000002'),
  'progress and the PM the tool has are left alone');

select pg_temp.ok((select status = 'completed' and actual_finish = '2024-06-01' from cases where id = 'af333333-0000-4000-8000-000000000003')
              and (select count(*) from assignments where case_id = 'af333333-0000-4000-8000-000000000003') = 0
              and (select o -> 'skipped' @> '[{"invoice":"990700003","why":"PM \"Nobody Known\" is not in the PM list"}]' from os_out),
  'an unassigned case the sheet closed is closed; an unknown PM name is reported, not invented');
select pg_temp.ok((select status = 'hold' from cases where id = 'af333333-0000-4000-8000-000000000004')
              and (select poc = 0.4 from poc_updates where case_id = 'af333333-0000-4000-8000-000000000004'),
  'a hold is not ended by an old sheet (its progress is still recorded)');
select pg_temp.ok((select status = 'fees' and scope_of_work = 'Design fees' from cases where id = 'af333333-0000-4000-8000-000000000005')
              and (select count(*) from poc_updates where case_id = 'af333333-0000-4000-8000-000000000005') = 0,
  'a fees invoice gets no status and no progress');
select pg_temp.ok((select o -> 'skipped' @> '[{"invoice":"990799999","why":"not in the register"}]' from os_out),
  'an invoice the register does not have is reported');
select pg_temp.ok((select count(*) from change_log where note = 'Old sheet test' and record_id = 'af333333-0000-4000-8000-000000000001') = 9,
  'every filled field is in the change history');
select pg_temp.ok((select client_email = 'old@client.test' and notes = E'Client delay\nContractor (old sheet): RSC Golf (agreement 1063)'
                   from cases where id = 'af333333-0000-4000-8000-000000000001'),
  'its notes and client email come in; the contractor is kept in the notes when there is no agreement');

-- the Legacy tag
select pg_temp.ok((select bool_and(is_legacy) from cases where id in
                    ('af333333-0000-4000-8000-000000000001', 'af333333-0000-4000-8000-000000000002',
                     'af333333-0000-4000-8000-000000000003', 'af333333-0000-4000-8000-000000000005')),
  'closed cases and the fees invoice from an old sheet are tagged legacy');
select pg_temp.ok((select not is_legacy from cases where id = 'af333333-0000-4000-8000-000000000004'),
  'a case still on hold is not legacy');
select pg_temp.ok((select is_legacy from case_overview where id = 'af333333-0000-4000-8000-000000000001'),
  'the case list carries the tag');

-- a second run changes nothing
select pg_temp.ok((select jsonb_array_length(o -> 'changes') = 0
                   from (select public.apply_old_sheet('GS', (select rows from os_rows), 'Old sheet test', true) as o) x),
  'running the same sheet again changes nothing');

select pg_temp.refused($$select public.apply_old_sheet('GS', '[{"invoice_id":"990700001","as_of":"2999-01-01","pm_name":"","poc":"","fields":{}}]'::jsonb, 'Future date', true)$$,
  'a row dated today or later is refused');
select pg_temp.refused($$select public.apply_old_sheet('GS', '[{"invoice_id":"990700001","pm_name":"","poc":"","fields":{}}]'::jsonb, 'No date', true)$$,
  'a row without a date is refused');

-- ================= only an admin changes a legacy case
insert into auth.users (id, email, raw_user_meta_data) values
  ('af111111-0000-4000-8000-000000000002', 'os-pm@test.local', '{"full_name":"OS PM"}');
update public.profiles set role = 'project_manager' where id = 'af111111-0000-4000-8000-000000000002';
update public.project_managers set profile_id = 'af111111-0000-4000-8000-000000000002' where id = 'af222222-0000-4000-8000-000000000002';
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, record_class, amount_before_vat_egp, is_legacy) values
  ('af333333-0000-4000-8000-000000000006', 'GS', 990700006, 'OS-6', 'after_delivery', 'works', 'in_progress', 'active', 100000, true),
  ('af333333-0000-4000-8000-000000000007', 'GS', 990700007, 'OS-7', 'after_delivery', 'works', 'in_progress', 'active', 100000, false);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('af333333-0000-4000-8000-000000000006', 'af222222-0000-4000-8000-000000000002', 'current', '2026-03-11'),
  ('af333333-0000-4000-8000-000000000007', 'af222222-0000-4000-8000-000000000002', 'current', '2026-03-11');

set local role authenticated;
select pg_temp.act_as('af111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) from cases where id in ('af333333-0000-4000-8000-000000000006', 'af333333-0000-4000-8000-000000000007')) = 2,
  'a PM still sees a legacy case they hold');
select pg_temp.refused($$select public.record_poc('af333333-0000-4000-8000-000000000006', 0.3, 'trying')$$,
  'a PM cannot record progress on a legacy case');
select pg_temp.refused($$select public.pm_update_case('af333333-0000-4000-8000-000000000006', 'in_progress', 'a note', null, null)$$,
  'a PM cannot change a legacy case');
select pg_temp.refused($$select public.request_case_change('af333333-0000-4000-8000-000000000006', 'hold', 'both', null, 'Client away')$$,
  'a PM cannot ask for a change on a legacy case');
select pg_temp.refused($$select public.log_case_entry('af333333-0000-4000-8000-000000000006', 'update', current_date, 'called the client')$$,
  'a PM cannot log an update on a legacy case');
select pg_temp.refused($$select public.set_case_legacy('af333333-0000-4000-8000-000000000006', false, 'not legacy')$$,
  'a PM cannot remove the tag');
select public.record_poc('af333333-0000-4000-8000-000000000007', 0.3, 'site visit');
select pg_temp.ok((select poc = 0.3 from poc_updates where case_id = 'af333333-0000-4000-8000-000000000007'),
  'the same PM works normally on a case that is not legacy');

select pg_temp.act_as('af111111-0000-4000-8000-000000000001');
select public.record_poc('af333333-0000-4000-8000-000000000006', 0.6, 'admin correction');
select public.admin_update_case_field('af333333-0000-4000-8000-000000000006', 'scope_of_work', 'Pergola', 'admin fills it');
select pg_temp.ok((select poc = 0.6 from poc_updates where case_id = 'af333333-0000-4000-8000-000000000006')
              and (select scope_of_work = 'Pergola' from cases where id = 'af333333-0000-4000-8000-000000000006'),
  'an admin changes a legacy case as any other');
select pg_temp.refused($$select public.set_case_legacy('af333333-0000-4000-8000-000000000006', false, ' ')$$,
  'removing the tag needs a note');
select public.set_case_legacy('af333333-0000-4000-8000-000000000006', false, 'still running');
select pg_temp.ok((select not is_legacy from cases where id = 'af333333-0000-4000-8000-000000000006')
              and (select count(*) from change_log where record_id = 'af333333-0000-4000-8000-000000000006' and field = 'is_legacy' and new_value = 'false') = 1,
  'an admin removes the tag, with a note in the history');
select pg_temp.refused($$select public.apply_old_sheet('GS', '[]'::jsonb, 'As an admin', true)$$,
  'the old-sheet fill cannot be called from the app, even by an admin');

rollback;
