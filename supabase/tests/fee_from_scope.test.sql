-- Plan 083 (0082): a works case whose scope is set to a fee becomes a fees case.
-- Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/fee_from_scope.test.sql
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

select pg_temp.ok(public.fee_type_of_scope('  Land   Utilization ') = 'land_utilization'
  and public.fee_type_of_scope('land utilisation fees') = 'land_utilization'
  and public.fee_type_of_scope('Storage Fees') = 'storage'
  and public.fee_type_of_scope('Administrative fee') = 'admin',
  'the scopes that are a fee by name are known, whatever the capitals and spaces');
select pg_temp.ok(public.fee_type_of_scope('Storage Room') is null
  and public.fee_type_of_scope('Landscape') is null
  and public.fee_type_of_scope('Design works') is null
  and public.fee_type_of_scope(null) is null,
  'a works scope that only sounds like one is not a fee');

insert into auth.users (id, email, raw_user_meta_data) values
  ('7b111111-0000-4000-8000-000000000001', 'fs-admin@test.local', '{"full_name":"FS Admin"}');
update public.profiles set role = 'admin' where id = '7b111111-0000-4000-8000-000000000001';

insert into public.cases (id, finance_system, invoice_id, category, status, record_class, unit_code, stream)
values
  ('7b222222-0000-4000-8000-000000000001', 'RE', 99000001, 'works', 'unassigned', 'active', 'FS-U1', 'before_delivery'),
  ('7b222222-0000-4000-8000-000000000002', 'RE', 99000002, 'works', 'in_progress', 'active', 'FS-U1', 'before_delivery'),
  ('7b222222-0000-4000-8000-000000000003', 'RE', 99000003, 'works', 'unassigned', 'active', 'FS-U1', 'before_delivery'),
  ('7b222222-0000-4000-8000-000000000004', 'RE', 99000004, 'works', 'unassigned', 'active', 'FS-U1', 'before_delivery');
insert into public.poc_updates (case_id, poc, week_start)
values ('7b222222-0000-4000-8000-000000000002', 0.4, public.week_start_of(current_date));

-- a script (nobody signed in) is left alone
update public.cases set scope_of_work = 'Land Utilization' where id = '7b222222-0000-4000-8000-000000000004';
select pg_temp.ok((select category = 'works' and status = 'unassigned' from public.cases
                   where id = '7b222222-0000-4000-8000-000000000004'),
  'a load with no signed-in person does not change the category');

select pg_temp.act_as('7b111111-0000-4000-8000-000000000001');
select public.admin_update_case_field('7b222222-0000-4000-8000-000000000001', 'scope_of_work', 'Land Utilization', 'the scope was missing');
select pg_temp.ok((select category = 'fees' and fee_type = 'land_utilization' and status = 'fees'
                   from public.cases where id = '7b222222-0000-4000-8000-000000000001'),
  'the admin sets the scope to Land Utilization: the case is a fees case');
select pg_temp.ok((select count(*) = 1 from public.change_log
                   where record_id = '7b222222-0000-4000-8000-000000000001' and field = 'category'
                     and old_value = 'works' and new_value = 'fees'
                     and changed_by = '7b111111-0000-4000-8000-000000000001'),
  'the change of category is in the log under the admin''s name');
select pg_temp.ok(not exists (select 1 from public.case_overview o
                   where o.id = '7b222222-0000-4000-8000-000000000001' and o.category = 'works'),
  'it has left the works cases');

select public.admin_update_case_field('7b222222-0000-4000-8000-000000000002', 'scope_of_work', 'Land Utilization', 'testing');
select pg_temp.ok((select category = 'works' and status = 'in_progress' from public.cases
                   where id = '7b222222-0000-4000-8000-000000000002'),
  'a case with progress recorded stays a works case');

select public.admin_update_case_field('7b222222-0000-4000-8000-000000000003', 'scope_of_work', 'Storage Room', 'testing');
select pg_temp.ok((select category = 'works' and status = 'unassigned' from public.cases
                   where id = '7b222222-0000-4000-8000-000000000003'),
  'a works scope leaves the case a works case');

-- back to works stays the admin's own choice, in the Category box
select public.admin_update_case_field('7b222222-0000-4000-8000-000000000001', 'category', 'works', 'it is works after all');
select pg_temp.ok((select category = 'works' and fee_type is null from public.cases
                   where id = '7b222222-0000-4000-8000-000000000001'),
  'the admin can still put it back to works in the Category box');

rollback;
