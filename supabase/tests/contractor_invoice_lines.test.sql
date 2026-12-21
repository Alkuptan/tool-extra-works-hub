-- Plan 075 (0080): the read behind the admin's Contractor invoices review.
-- The agreements of the asked system + serial, with the money of the revenue
-- rule and the PM's progress at the month's start, its end and now. Admin
-- only. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/contractor_invoice_lines.test.sql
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
  select ('7f333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
create or replace function pg_temp.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when others then
  return true;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7f111111-0000-4000-8000-000000000001', 'ci-admin@test.local', '{"full_name":"CI Admin"}'),
  ('7f111111-0000-4000-8000-000000000002', 'ci-pm@test.local', '{"full_name":"CI PM"}'),
  ('7f111111-0000-4000-8000-000000000003', 'ci-viewer@test.local', '{"full_name":"CI Viewer"}');
update public.profiles set role = 'admin' where id = '7f111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '7f111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('7f222222-0000-4000-8000-00000000000a', 'CI PM', '7f111111-0000-4000-8000-000000000002');

insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status, record_class,
                          scope_of_work, amount_before_vat_egp, total_incl_vat_egp, fee_type) values
  (pg_temp.c('a1'), 'GS', 990750001, 880750001, 'CI-A1', 'after_delivery', 'works', 'in_progress', 'active', 'Pergola', 200, 228, null),
  (pg_temp.c('b1'), 'RE', 990750002, 880750002, 'CI-B1', 'before_delivery', 'works', 'not_started', 'active', 'Kitchen', 1000, 1140, null),
  (pg_temp.c('c1'), 'GS', 990750003, 880750003, 'CI-C1', 'after_delivery', 'works', 'completed', 'historic', 'Pool', 1000, 1140, null);
insert into public.case_financials (case_id, dry_cost_egp, dry_cost_source) values (pg_temp.c('a1'), 100, 'manual');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('a1'), '7f222222-0000-4000-8000-00000000000a', 'current', date '2020-01-01');
-- a month long past: 10% before it began, 35% during it, 60% after it ended
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('a1'), date '2020-02-17', 0.10, 'migration', timestamptz '2020-02-20 10:00+02'),
  (pg_temp.c('a1'), date '2020-03-09', 0.35, 'migration', timestamptz '2020-03-12 10:00+02'),
  (pg_temp.c('a1'), date '2020-04-06', 0.60, 'migration', timestamptz '2020-04-08 10:00+02');
insert into public.agreements (finance_system, agreement_id, case_id, quotation_id, subcontract_serial, subcontractor, total, rate) values
  ('GS', 970750001, pg_temp.c('a1'), 880750001, 'T75-1', 'Red Sea Company- El Golf Project', 50, 1),
  ('GS', 970750002, pg_temp.c('a1'), 880750001, 'T75-1', 'Another Contractor', 20, 1),
  ('RE', 970750003, pg_temp.c('b1'), 880750002, 'T75-1', 'Red Sea Company- Marina', 300, null),
  ('RE', 970750004, pg_temp.c('b1'), 880750002, 'T75-2', 'Red Sea Company- Marina', 100, null),
  ('GS', 970750005, pg_temp.c('c1'), 880750003, 'T75-3', 'Red Sea Company- El Golf Project', 10, 1),
  ('GS', 970750006, null, 880750009, 'T75-4', 'Red Sea Company- El Golf Project', 10, 1);

create or replace function pg_temp.lines(p_keys jsonb, p_month date default date '2020-03-01') returns setof jsonb language sql as $$
  select l from jsonb_array_elements(public.contractor_invoice_lines(p_month, p_keys)) l
$$;

set local role authenticated;
select pg_temp.act_as('7f111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 2 from pg_temp.lines('[["GS","T75-1"]]')),
  'a serial used by two contractors gives both agreements of that system, not the other system''s');
select pg_temp.ok((select l = ('["GS","T75-1","Red Sea Company- El Golf Project",970750001,880750001,"GS-990750001","' || pg_temp.c('a1') ||
                               '","CI-A1","after_delivery","in_progress","works",50.00,200,100,"record",0.10,0.35,0.60,"CI PM"]')::jsonb
                   from pg_temp.lines('[["GS","T75-1"]]') l where (l->>3)::bigint = 970750001),
  'a line: system, serial, contractor, agreement, quotation, case, unit, stream, status, kind, agreement, invoice, dry cost, its source, progress at the start, the end and now, PM');
select pg_temp.ok((select l->>0 = 'OD' and (l->>13)::numeric = 400 and l->>14 = 'agreements' and (l->>15)::numeric = 0 and (l->>17)::numeric = 0
                   from pg_temp.lines('[["OD"," T75-1 "]]') l),
  'OD asks OD Real Estate; with no dry cost on record it is the sum of the case''s agreements; no progress reads 0');
select pg_temp.ok((select l->>10 = 'historic' from pg_temp.lines('[["GS","T75-3"]]') l), 'a historic case is found and marked');
select pg_temp.ok((select l->>10 = 'no_case' and l->>6 is null and l->>15 is null from pg_temp.lines('[["GS","T75-4"]]') l),
  'an agreement with no case is found and marked');
select pg_temp.ok((select count(*) = 0 from pg_temp.lines('[["GS","T75-none"],["XX","T75-1"],["GS",""]]')), 'an unknown serial or system gives nothing');
select pg_temp.ok((select (l->>15)::numeric = 0.60 and (l->>16)::numeric = 0.60
                   from pg_temp.lines('[["GS","T75-1"]]', date_trunc('month', public.schedule_today())::date) l where (l->>3)::bigint = 970750001),
  'for the month that is running the end is the progress now');

select pg_temp.act_as('7f111111-0000-4000-8000-000000000002');
select pg_temp.ok(pg_temp.refused($$select public.contractor_invoice_lines(date '2020-03-01', '[["GS","T75-1"]]')$$), 'a PM is refused');
select pg_temp.act_as('7f111111-0000-4000-8000-000000000003');
select pg_temp.ok(pg_temp.refused($$select public.contractor_invoice_lines(date '2020-03-01', '[["GS","T75-1"]]')$$), 'a viewer is refused');
reset role;
select pg_temp.ok(not has_function_privilege('anon', 'public.contractor_invoice_lines(date, jsonb)', 'execute'), 'nobody signed out may call it');

rollback;
