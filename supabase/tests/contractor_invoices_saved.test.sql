-- Plan 079 (0081): a month's contractor invoice review, saved. Admin only;
-- one row per month + system + contractor. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/contractor_invoices_saved.test.sql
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
-- true when the statement raised, or (an RLS-refused update / delete) touched nothing
create or replace function pg_temp.refused(p_sql text) returns boolean language plpgsql as $$
declare v_rows integer;
begin
  execute p_sql;
  get diagnostics v_rows = row_count;
  return v_rows = 0;
exception when others then
  return true;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('7a111111-0000-4000-8000-000000000001', 'sv-admin@test.local', '{"full_name":"SV Admin"}'),
  ('7a111111-0000-4000-8000-000000000002', 'sv-pm@test.local', '{"full_name":"SV PM"}'),
  ('7a111111-0000-4000-8000-000000000003', 'sv-viewer@test.local', '{"full_name":"SV Viewer"}');
update public.profiles set role = 'admin' where id = '7a111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '7a111111-0000-4000-8000-000000000002';

set local role authenticated;
select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
insert into public.contractor_invoices (month, finance_system, contractor, file_name, lines_read, lines, invoice_approved)
values (date '2020-03-01', 'GS', 'golf', 'golf.xlsx', 10, '[{"serial":"1","total":0.5,"approved":0.4}]', 100);
select pg_temp.ok((select count(*) = 1 and bool_and(saved_by = '7a111111-0000-4000-8000-000000000001')
                   from public.contractor_invoices where month = date '2020-03-01'),
  'an admin saves a month''s invoice; it carries who saved it');
select pg_temp.ok(pg_temp.refused($$insert into public.contractor_invoices (month, finance_system, contractor, file_name)
                                    values (date '2020-03-01', 'GS', 'golf', 'again.xlsx')$$),
  'a month holds one invoice per system and contractor');
select pg_temp.ok(pg_temp.refused($$insert into public.contractor_invoices (month, finance_system, contractor, file_name)
                                    values (date '2020-03-15', 'OD', 'golf', 'mid.xlsx')$$),
  'the month is its first day');
select pg_temp.ok(pg_temp.refused($$insert into public.contractor_invoices (month, finance_system, contractor, file_name)
                                    values (date '2020-03-01', 'RE', 'golf', 'x.xlsx')$$),
  'the system is GS or OD');
update public.contractor_invoices set invoice_approved = 80 where month = date '2020-03-01' and contractor = 'golf';
select pg_temp.ok((select invoice_approved = 80 from public.contractor_invoices where month = date '2020-03-01'),
  'the admin saves it again over the first');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 0 from public.contractor_invoices), 'a PM reads none');
select pg_temp.ok(pg_temp.refused($$insert into public.contractor_invoices (month, finance_system, contractor, file_name)
                                    values (date '2020-04-01', 'GS', 'golf', 'pm.xlsx')$$), 'a PM cannot save one');
select pg_temp.ok(pg_temp.refused($$update public.contractor_invoices set invoice_approved = 1 where month = date '2020-03-01'$$),
  'a PM cannot change one');
select pg_temp.ok(pg_temp.refused($$delete from public.contractor_invoices where month = date '2020-03-01'$$), 'a PM cannot remove one');
select pg_temp.act_as('7a111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 0 from public.contractor_invoices), 'a viewer reads none');
select pg_temp.ok(pg_temp.refused($$delete from public.contractor_invoices where month = date '2020-03-01'$$), 'a viewer cannot remove one');

select pg_temp.act_as('7a111111-0000-4000-8000-000000000001');
select pg_temp.ok((select invoice_approved = 80 from public.contractor_invoices where month = date '2020-03-01'), 'nothing changed meanwhile');
delete from public.contractor_invoices where month = date '2020-03-01';
select pg_temp.ok((select count(*) = 0 from public.contractor_invoices where month = date '2020-03-01'), 'the admin removes it');
reset role;
select pg_temp.ok(not has_table_privilege('anon', 'public.contractor_invoices', 'select'), 'nobody signed out reads it');

rollback;
