-- Bringing open cases' PMs in line with the planning sheet (0034). Runs on
-- the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/sheet_pm_reassign.test.sql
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
  ('b1111111-0000-4000-8000-000000000001', 'rp-admin@test.local', '{"full_name":"RP Admin"}');
update public.profiles set role = 'admin' where id = 'b1111111-0000-4000-8000-000000000001';
insert into public.project_managers (id, name, name_variants) values
  ('b2222222-0000-4000-8000-000000000001', 'RP Leader', '{}'),
  ('b2222222-0000-4000-8000-000000000002', 'RP Clara', '{"rp c"}'),
  ('b2222222-0000-4000-8000-000000000003', 'RP Third', '{}');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, is_legacy) values
  ('b3333333-0000-4000-8000-000000000001', 'RE', 990800001, 'RP-1', 'before_delivery', 'works', 'not_started', 1, false),
  ('b3333333-0000-4000-8000-000000000002', 'RE', 990800002, 'RP-2', 'before_delivery', 'works', 'in_progress', 1, false),
  ('b3333333-0000-4000-8000-000000000003', 'RE', 990800003, 'RP-3', 'before_delivery', 'works', 'completed', 1, false),
  ('b3333333-0000-4000-8000-000000000004', 'RE', 990800004, 'RP-4', 'before_delivery', 'works', 'in_progress', 1, true),
  ('b3333333-0000-4000-8000-000000000005', 'RE', 990800005, 'RP-5', 'before_delivery', 'works', 'in_progress', 1, false),
  ('b3333333-0000-4000-8000-000000000006', 'RE', 990800006, 'RP-6', 'before_delivery', 'works', 'unassigned', 1, false),
  ('b3333333-0000-4000-8000-000000000007', 'RE', 990800007, 'RP-7', 'before_delivery', 'works', 'in_progress', 1, false);
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select id, 'b2222222-0000-4000-8000-000000000001', 'current', '2026-03-11' from public.cases
  where id::text like 'b3333333-%' and status <> 'unassigned';

create temporary table rp_rows (rows jsonb);
insert into rp_rows values ('[
  {"invoice_id":"990800001","pm_names":["rp c"]},
  {"invoice_id":"990800002","pm_names":["RP Leader","RP Clara"]},
  {"invoice_id":"990800003","pm_names":["RP Clara"]},
  {"invoice_id":"990800004","pm_names":["RP Clara"]},
  {"invoice_id":"990800005","pm_names":["Somebody Unknown"]},
  {"invoice_id":"990800006","pm_names":["RP Third"]},
  {"invoice_id":"990800007","pm_names":["RP Leader"]},
  {"invoice_id":"990899999","pm_names":["RP Clara"]}]'::jsonb);

select pg_temp.ok((
    select jsonb_array_length(o -> 'changes') = 3 and jsonb_array_length(o -> 'skipped') = 1 and (o ->> 'applied')::boolean = false
    from (select public.reassign_from_sheet('RE', (select rows from rp_rows), 'Reassign test', false) as o) x),
  'a report lists the three cases to change and the unknown name, and applies nothing');
select pg_temp.ok((select count(*) from assignments where case_id::text like 'b3333333-%' and pm_id <> 'b2222222-0000-4000-8000-000000000001') = 0,
  'the report wrote nothing');

select public.reassign_from_sheet('RE', (select rows from rp_rows), 'Reassign test', true);

select pg_temp.ok((select count(*) = 1 and bool_and(pm_id = 'b2222222-0000-4000-8000-000000000002' and assignment_type = 'current')
                   from assignments where case_id = 'b3333333-0000-4000-8000-000000000001' and to_date is null)
              and (select count(*) = 1 from assignments where case_id = 'b3333333-0000-4000-8000-000000000001'
                   and pm_id = 'b2222222-0000-4000-8000-000000000001' and assignment_type = 'previous' and to_date is not null),
  'one name: the case is handed over (found by an older spelling); the earlier PM stays on its history');
select pg_temp.ok((select count(*) = 2 and bool_and(assignment_type = 'shared') from assignments
                   where case_id = 'b3333333-0000-4000-8000-000000000002' and to_date is null)
              and (select count(*) from assignments where case_id = 'b3333333-0000-4000-8000-000000000002') = 2,
  'two names: both hold it as shared, and the one who already held it is not entered twice');
select pg_temp.ok((select bool_and(pm_id = 'b2222222-0000-4000-8000-000000000001') from assignments
                   where case_id in ('b3333333-0000-4000-8000-000000000003', 'b3333333-0000-4000-8000-000000000004',
                                     'b3333333-0000-4000-8000-000000000005', 'b3333333-0000-4000-8000-000000000007')),
  'a closed case, a legacy case, one with an unknown name and one already right are left alone');
select pg_temp.ok((select status = 'not_started' from cases where id = 'b3333333-0000-4000-8000-000000000006')
              and (select pm_id = 'b2222222-0000-4000-8000-000000000003' from assignments where case_id = 'b3333333-0000-4000-8000-000000000006'),
  'an unassigned case gets its PM and becomes Not started');
select pg_temp.ok((select count(*) from change_log where note = 'Reassign test' and field = 'pm') = 3
              and (select old_value = 'RP Leader' and new_value = 'RP Clara' from change_log
                   where record_id = 'b3333333-0000-4000-8000-000000000001' and note = 'Reassign test'),
  'every hand-over is in the change history, with who held it before');
select pg_temp.ok((
    select jsonb_array_length(o -> 'changes') = 0
    from (select public.reassign_from_sheet('RE', (select rows from rp_rows), 'Reassign test', true) as o) x),
  'running it again changes nothing');

set local role authenticated;
select pg_temp.act_as('b1111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.reassign_from_sheet('RE', '[]'::jsonb, 'As an admin', true)$$,
  'it cannot be called from the app, even by an admin');

rollback;
