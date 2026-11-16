-- Teams, the one CC list, and a unit's client (0028, plan 019). Runs on the
-- loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/teams_unit_clients.test.sql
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
  ('ac111111-0000-4000-8000-000000000001', 'tc-admin@test.local', '{"full_name":"TC Admin"}'),
  ('ac111111-0000-4000-8000-000000000002', 'tc-pm@test.local', '{"full_name":"TC PM"}'),
  ('ac111111-0000-4000-8000-000000000003', 'tc-viewer@test.local', '{"full_name":"TC Viewer"}');
update public.profiles set role = 'admin' where id = 'ac111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'ac111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('ac222222-0000-4000-8000-000000000001', 'TC PM', 'ac111111-0000-4000-8000-000000000002');
insert into public.units (id, unit_code) values
  ('ac444444-0000-4000-8000-000000000001', 'ZZC-71'), ('ac444444-0000-4000-8000-000000000002', 'ZZC-72');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, client_name, client_email) values
  ('ac333333-0000-4000-8000-000000000001', 'GS', 990400001, 'ZZC-71', 'after_delivery', 'works', 'in_progress', 100000, 'IGOUNA NAME ONE', null),
  ('ac333333-0000-4000-8000-000000000002', 'GS', 990400002, 'ZZC 71', 'after_delivery', 'works', 'completed', 200000, 'Igouna Name One', 'old@client.test'),
  ('ac333333-0000-4000-8000-000000000003', 'GS', 990400003, 'ZZC-72', 'after_delivery', 'works', 'in_progress', 300000, 'IGOUNA NAME TWO', null);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('ac333333-0000-4000-8000-000000000001', 'ac222222-0000-4000-8000-000000000001', 'current', '2026-03-11');

select pg_temp.ok(public.tidy_emails(' a@x.com ;b@y.com,, c@z.com ') = 'a@x.com; b@y.com; c@z.com' and public.tidy_emails('  ') is null,
  'email lists are tidied; a blank is nothing');

set local role authenticated;

-- ================= teams and the CC list: admin writes, everyone signed in reads
select pg_temp.act_as('ac111111-0000-4000-8000-000000000002');
select pg_temp.refused($$insert into teams (name, leader_email) values ('TC Team', 'lead@test.local')$$, 'a PM cannot add a team');
select pg_temp.refused($$update app_settings set value = '["x@test.local"]' where key = 'email_cc'$$, 'a PM cannot change the CC list');
select pg_temp.act_as('ac111111-0000-4000-8000-000000000003');
select pg_temp.refused($$update teams set leader_email = 'x@test.local'$$, 'a viewer cannot change a team leader');
select pg_temp.act_as('ac111111-0000-4000-8000-000000000001');
insert into teams (name, leader_name, leader_email) values ('TC Team', 'TC Leader', 'lead@test.local');
select pg_temp.refused($$insert into teams (name) values (' tc team ')$$, 'a team name is used once');
select pg_temp.refused($$insert into teams (name, leader_email) values ('TC Bad', 'not an email')$$, 'a leader email must be an email');
update app_settings set value = '["boss@test.local"]' where key = 'email_cc';
select pg_temp.act_as('ac111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 1 from teams where name = 'TC Team' and leader_email = 'lead@test.local')
                  and (select value = '["boss@test.local"]'::jsonb from app_settings where key = 'email_cc'),
  'a PM reads the teams and the CC list, to prepare an email');

-- ================= a unit's client
select pg_temp.refused($$select public.set_unit_client('ac444444-0000-4000-8000-000000000001', 'X', null, 'PM tries')$$,
  'a PM cannot set a unit''s client');
select pg_temp.act_as('ac111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.set_unit_client('ac444444-0000-4000-8000-000000000001', 'Mr. One', 'not-an-email', 'Bad email')$$,
  'a client email must be an email');
select pg_temp.refused($$select public.set_unit_client('ac444444-0000-4000-8000-000000000001', 'Mr. One', 'one@client.test', '')$$,
  'setting a client needs a note');
select pg_temp.ok((select public.set_unit_client('ac444444-0000-4000-8000-000000000001', ' Mr. One ', 'one@client.test ;two@client.test', 'From the client relations list') = 2),
  'setting the unit''s client reaches both of its cases, however the unit is spelt on them');
select pg_temp.ok((select count(*) = 2 from cases where id in ('ac333333-0000-4000-8000-000000000001', 'ac333333-0000-4000-8000-000000000002')
                     and client_name = 'Mr. One' and client_email = 'one@client.test; two@client.test')
                  and (select client_name = 'IGOUNA NAME TWO' from cases where id = 'ac333333-0000-4000-8000-000000000003'),
  'the cases carry the unit''s name and emails; another unit is untouched');
select pg_temp.ok((select count(*) = 2 from change_log where record_id = 'ac444444-0000-4000-8000-000000000001' and note = 'From the client relations list'),
  'the change is in the unit''s history');

-- an import brings iGouna's spelling again: the unit's client stays, and nothing is reported as "kept"
create temporary table b as select public.import_begin('tc-test.xls', 'invoice_summary', 'GS') as id;
create temporary table imp as
  select public.import_cases_chunk((select id from b), '[
    {"invoice_id":"990400001","client_name":"IGOUNA NAME ONE CHANGED","unit_code":"ZZC-71"},
    {"invoice_id":"990400009","client_name":"IGOUNA NAME ONE","unit_code":"ZZC-71","amount_before_vat_egp":"5000"},
    {"invoice_id":"990400003","client_name":"IGOUNA NAME TWO B","unit_code":"ZZC-72"}]'::jsonb) as o;
select pg_temp.ok((select client_name = 'Mr. One' from cases where id = 'ac333333-0000-4000-8000-000000000001')
                  and (select (o ->> 'kept')::int = 0 from imp),
  'an import does not replace the unit''s client, and does not ask about it');
select pg_temp.ok((select client_name = 'Mr. One' and client_email = 'one@client.test; two@client.test'
                   from cases where finance_system = 'GS' and invoice_id = 990400009),
  'a new invoice on the unit arrives with the unit''s client');
select pg_temp.ok((select client_name = 'IGOUNA NAME TWO B' from cases where id = 'ac333333-0000-4000-8000-000000000003'),
  'a unit with no client of its own still follows iGouna');

-- clearing it hands the unit back to iGouna from the next import
select public.set_unit_client('ac444444-0000-4000-8000-000000000001', '', '', 'Back to iGouna');
select public.admin_update_case_field('ac333333-0000-4000-8000-000000000001', 'client_email', 'typed@client.test', 'Typed on the case');
select pg_temp.ok((select client_name is null and client_emails is null from units where id = 'ac444444-0000-4000-8000-000000000001')
                  and (select client_email = 'typed@client.test' from cases where id = 'ac333333-0000-4000-8000-000000000001'),
  'cleared: the case can be edited on its own again');

-- ================= the template
select pg_temp.refused($$select public.set_unit_clients('[{"unit_code":"ZZC-71","client_name":"A"},{"unit_code":"NO-SUCH-UNIT-9","client_name":"B"}]'::jsonb, 'Upload')$$,
  'an unknown unit stops the whole upload');
select pg_temp.ok((select client_name is null from units where id = 'ac444444-0000-4000-8000-000000000001'),
  'and nothing of that upload was kept');
create temporary table up as
  select public.set_unit_clients('[{"unit_code":"zzc-71","client_name":"Mr. One","client_emails":"one@client.test"},
                                   {"unit_code":"ZZC-72","client_name":"Mrs. Two","client_emails":""}]'::jsonb, 'Template upload') as o;
select pg_temp.ok((select (o ->> 'units')::int = 2 and (o ->> 'cases')::int = 4 from up)
                  and (select client_name = 'Mrs. Two' from cases where id = 'ac333333-0000-4000-8000-000000000003'),
  'the template sets two units and their four cases in one go');
select pg_temp.ok((
    select count(*) filter (where r ->> 'unit_code' = 'ZZC-71' and r ->> 'client_name' = 'Mr. One' and (r ->> 'own')::boolean) = 1
       and count(*) filter (where r ->> 'unit_code' = 'ZZC-72' and r ->> 'client_emails' is null and (r ->> 'own')::boolean) = 1
    from jsonb_array_elements(public.unit_clients_sheet()) r),
  'the template download lists the units with their clients');
select pg_temp.act_as('ac111111-0000-4000-8000-000000000003');
select pg_temp.ok((select public.unit_clients_sheet() = '[]'::jsonb), 'a viewer gets an empty template');

rollback;
