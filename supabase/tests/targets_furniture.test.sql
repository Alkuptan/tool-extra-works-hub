-- Targets, plan 049 step 4 (0053): External furniture is out completely. No
-- target, not in what the stream adds up to, and its progress is not counted
-- as "progress with no target". Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/targets_furniture.test.sql
begin;
set local app.schedule_today = '2026-04-05';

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

insert into auth.users (id, email, raw_user_meta_data) values
  ('7f111111-0000-4000-8000-000000000001', 'tf-admin@test.local', '{"full_name":"TF Admin"}'),
  ('7f111111-0000-4000-8000-000000000002', 'tf-pm@test.local', '{"full_name":"TF PM"}');
update public.profiles set role = 'admin' where id = '7f111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = '7f111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('7f222222-0000-4000-8000-00000000000a', 'TF PM', '7f111111-0000-4000-8000-000000000002');

-- After Delivery, all on the same line 1 Mar → 31 May, all started at 20%
insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work, service,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  (pg_temp.c('a1'), 'GS', 990800001, 'after_delivery', 'works', 'in_progress', 'Pergola', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  -- furniture by its scope, in any spelling
  (pg_temp.c('f1'), 'GS', 990800002, 'after_delivery', 'works', 'in_progress', 'External furniture', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  (pg_temp.c('f2'), 'GS', 990800003, 'after_delivery', 'works', 'in_progress', ' external  Furniture ', 'Landscape', 1000000, 1140000, '2026-03-01', '2026-05-31'),
  -- no scope set: the iGouna service is the scope
  (pg_temp.c('f3'), 'GS', 990800004, 'after_delivery', 'works', 'in_progress', null, 'External furniture', 1000000, 1140000, '2026-03-01', '2026-05-31'),
  -- a works case that mentions furniture among other scopes, and one whose scope says otherwise
  (pg_temp.c('d1'), 'GS', 990800005, 'after_delivery', 'works', 'in_progress', 'Walkways-External furniture-External repainting', null, 1000000, 1140000, '2026-03-01', '2026-05-31'),
  (pg_temp.c('d2'), 'GS', 990800006, 'after_delivery', 'works', 'in_progress', 'Landscape', 'External furniture', 1000000, 1140000, '2026-03-01', '2026-05-31');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at)
  select pg_temp.c(x), '2026-03-28', 0.2, 'migration', '2026-03-28' from unnest(array['a1','f1','f2','f3','d1','d2']) x;
-- progress during April on a furniture case and on a works case
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('f1'), '2026-03-28', 0.6, 'tool', '2026-04-03 10:00+02');
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select pg_temp.c(x), '7f222222-0000-4000-8000-00000000000a', 'current', '2026-03-01' from unnest(array['a1','f1','f2','f3','d1','d2']) x;
-- only these cases take part
update public.cases set record_class = 'historic' where id::text not like '7f333333-%';
-- the requirement is more than the dates give: the raise must not land on furniture either
insert into public.target_requirements (month, stream, amount_egp) values ('2026-04-01', 'after_delivery', 1500000)
  on conflict (month, stream) do update set amount_egp = excluded.amount_egp;

select pg_temp.ok(public.target_excluded('External furniture') and public.target_excluded('EXTERNAL FURNITURE')
                  and not public.target_excluded('External furniture, Pergola') and not public.target_excluded(null),
  'the rule: a scope that is External furniture, whatever the capitals; not a list of scopes, not a blank');

set local role authenticated;
select pg_temp.act_as('7f111111-0000-4000-8000-000000000001');
select public.generate_targets('2026-04-01');

select pg_temp.ok((select count(*) = 0 from public.month_targets
                   where month = '2026-04-01' and case_id in (pg_temp.c('f1'), pg_temp.c('f2'), pg_temp.c('f3'))),
  'External furniture cases get no target line (by scope, by spelling, by service when no scope)');
select pg_temp.ok((select count(*) = 3 and bool_and(final_pct > 0) from public.month_targets
                   where month = '2026-04-01' and case_id in (pg_temp.c('a1'), pg_temp.c('d1'), pg_temp.c('d2'))),
  'the works cases keep theirs, also one that names furniture among other scopes or only as its service');
select pg_temp.ok((select round(sum(final_egp)) = 1500000 and count(*) = 3 from public.month_targets
                   where month = '2026-04-01' and stream = 'after_delivery'),
  'the stream adds up to the requirement over the works cases alone');
select pg_temp.ok((select count(*) = 0 from public.month_extra_progress('2026-04-01')),
  'progress recorded on a furniture case this month is not counted as progress with no target');

-- a reset works it out again the same way
select public.recalculate_targets('2026-04-01', null);
select pg_temp.ok((select count(*) = 3 from public.month_targets where month = '2026-04-01'),
  'reset and recalculate: still the three works cases only');

-- the case itself is untouched: still in the register, still the PM''s
select pg_temp.act_as('7f111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) = 6 from public.case_overview where id::text like '7f333333-%'),
  'the PM still sees all six cases, the furniture ones included');

rollback;
