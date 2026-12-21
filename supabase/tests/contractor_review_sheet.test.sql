-- Plan 074 (0079): the contractor invoices review download. A line per
-- agreement of a works case that is not historic, both streams, with the PM's
-- progress now; each caller gets the cases they may read. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/contractor_review_sheet.test.sql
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
create or replace function pg_temp.c(p_case text) returns uuid language sql as $$
  select ('7e333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
-- the lines of the test's own agreements (serials start with T74)
create or replace function pg_temp.lines() returns setof jsonb language sql as $$
  select l from jsonb_array_elements(public.contractor_review_sheet()) l where l->>3 like 'T74%' order by l->>3
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7e111111-0000-4000-8000-000000000001', 'rs-admin@test.local', '{"full_name":"RS Admin"}'),
  ('7e111111-0000-4000-8000-000000000002', 'rs-pm@test.local', '{"full_name":"RS PM"}'),
  ('7e111111-0000-4000-8000-000000000003', 'rs-pm2@test.local', '{"full_name":"RS PM Two"}'),
  ('7e111111-0000-4000-8000-000000000004', 'rs-viewer@test.local', '{"full_name":"RS Viewer"}');
update public.profiles set role = 'admin' where id = '7e111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in ('7e111111-0000-4000-8000-000000000002', '7e111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('7e222222-0000-4000-8000-00000000000a', 'RS PM', '7e111111-0000-4000-8000-000000000002'),
  ('7e222222-0000-4000-8000-00000000000b', 'RS PM Two', '7e111111-0000-4000-8000-000000000003');

insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status, record_class,
                          scope_of_work, amount_before_vat_egp, total_incl_vat_egp, fee_type) values
  (pg_temp.c('a1'), 'GS', 990740001, 880740001, 'RS-A1', 'after_delivery', 'works', 'in_progress', 'active', 'Pergola', 100000, 114000, null),
  (pg_temp.c('b1'), 'RE', 990740002, 880740002, 'RS-B1', 'before_delivery', 'works', 'not_started', 'active', 'Kitchen', 100000, 114000, null),
  (pg_temp.c('c1'), 'GS', 990740003, 880740003, 'RS-C1', 'after_delivery', 'works', 'completed', 'historic', 'Pool', 100000, 114000, null),
  (pg_temp.c('d1'), 'GS', 990740004, 880740004, 'RS-D1', null, 'fees', 'completed', 'active', 'Fee', 1000, 1140, 'admin');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('a1'), '7e222222-0000-4000-8000-00000000000a', 'current', current_date - 30),
  (pg_temp.c('b1'), '7e222222-0000-4000-8000-00000000000b', 'current', current_date - 30);
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('a1'), current_date - 14, 0.2, 'migration', now() - interval '14 days'),
  (pg_temp.c('a1'), current_date - 7, 0.45, 'migration', now() - interval '7 days');
insert into public.agreements (finance_system, agreement_id, case_id, quotation_id, subcontract_serial, subcontractor, total) values
  ('GS', 970740001, pg_temp.c('a1'), 880740001, 'T74-1', 'RS Contractor', 50000),
  ('GS', 970740002, pg_temp.c('a1'), 880740001, 'T74-2', 'RS Second Contractor', 20000),
  ('RE', 970740003, pg_temp.c('b1'), 880740002, 'T74-3', 'RS Contractor', 30000),
  ('GS', 970740004, pg_temp.c('c1'), 880740003, 'T74-4', 'RS Contractor', 10000),
  ('GS', 970740005, pg_temp.c('d1'), 880740004, 'T74-5', 'RS Contractor', 500);

set local role authenticated;
select pg_temp.act_as('7e111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 3 from pg_temp.lines()),
  'the admin gets a line per agreement of a works case; historic and fees cases are left out');
select pg_temp.ok((select l = '["GS-T74-1", 880740001, "RS Contractor", "T74-1", "GS", 970740001, "RS-A1", "after_delivery", "RS PM", 0.45, "in_progress"]'::jsonb
                   from pg_temp.lines() l limit 1),
  'a line: key, quotation, contractor, serial, system, agreement, unit, stream, PM, the latest progress, status');
select pg_temp.ok((select count(*) = 2 from pg_temp.lines() l where l->>6 = 'RS-A1'), 'two agreements of one case are two lines');
select pg_temp.ok((select l->>4 = 'OD' and l->>0 = 'OD-T74-3' and l->>7 = 'before_delivery' and (l->>9)::numeric = 0 and l->>8 = 'RS PM Two'
                   from pg_temp.lines() l where l->>3 = 'T74-3'),
  'OD Real Estate reads OD, Before Delivery is in, no progress yet reads 0');

select pg_temp.act_as('7e111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) = 3 from pg_temp.lines()), 'a viewer gets the same lines');
select pg_temp.act_as('7e111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 2 and bool_and(l->>6 = 'RS-A1') from pg_temp.lines() l), 'a PM gets the agreements of their own cases only');

reset role;
select pg_temp.ok(not has_function_privilege('anon', 'public.contractor_review_sheet()', 'execute'),
  'someone not signed in cannot call it');

rollback;
