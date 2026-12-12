-- The totals over a project manager's open cases (0062, plan 060 step 1):
-- added up in the database, over the caller's own open works cases only, the
-- same from the saved figures and from the live calculation. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/my_open_totals.test.sql
begin;
set local app.schedule_today = '2026-04-08';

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
  select ('8a333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('8a111111-0000-4000-8000-000000000001', 'ot-admin@test.local', '{"full_name":"OT Admin"}'),
  ('8a111111-0000-4000-8000-000000000002', 'ot-pm@test.local', '{"full_name":"OT PM"}'),
  ('8a111111-0000-4000-8000-000000000003', 'ot-other@test.local', '{"full_name":"OT Other"}');
update public.profiles set role = 'admin' where id = '8a111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in
  ('8a111111-0000-4000-8000-000000000002', '8a111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('8a222222-0000-4000-8000-00000000000a', 'OT PM', '8a111111-0000-4000-8000-000000000002'),
  ('8a222222-0000-4000-8000-00000000000b', 'OT Other', '8a111111-0000-4000-8000-000000000003');

insert into public.cases (id, finance_system, invoice_id, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, planned_start_set, planned_finish_set) values
  -- running, progress this month: 20% -> 50%
  (pg_temp.c('a1'), 'GS', 990900001, 'after_delivery', 'works', 'in_progress', 'Pergola', 1000000, 1140000, '2026-03-01', '2026-05-31'),
  -- running, nothing recorded since March
  (pg_temp.c('a2'), 'GS', 990900002, 'after_delivery', 'works', 'in_progress', 'Pergola', 2000000, 2280000, '2026-03-01', '2026-05-31'),
  -- not started, no progress at all
  (pg_temp.c('a3'), 'GS', 990900003, 'after_delivery', 'works', 'not_started', 'Pergola', 500000, 570000, '2026-04-01', '2026-06-30'),
  -- another project manager's
  (pg_temp.c('b1'), 'GS', 990900004, 'after_delivery', 'works', 'in_progress', 'Pergola', 4000000, 4560000, '2026-03-01', '2026-05-31');
insert into public.poc_updates (case_id, week_start, poc, source, entered_at)
  select pg_temp.c(x), '2026-03-21', 0.2, 'migration', '2026-03-21' from unnest(array['a1','a2','b1']) x;
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('a1'), '2026-04-04', 0.5, 'tool', '2026-04-06 10:00+02'),
  (pg_temp.c('b1'), '2026-04-04', 0.9, 'tool', '2026-04-06 10:00+02');
insert into public.assignments (case_id, pm_id, assignment_type, from_date)
  select pg_temp.c(x), '8a222222-0000-4000-8000-00000000000a', 'current', '2026-03-01' from unnest(array['a1','a2','a3']) x;
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  (pg_temp.c('b1'), '8a222222-0000-4000-8000-00000000000b', 'current', '2026-03-01');
-- only these cases take part
update public.cases set record_class = 'historic' where id::text not like '8a333333-%';

set local role authenticated;
select pg_temp.act_as('8a111111-0000-4000-8000-000000000002');

select pg_temp.ok((select open_cases = 3 and total_amount = 3500000 and earned = 900000
                   from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'a PM: their three open cases, the amounts added, earned = progress x amount (0.5 x 1.0m + 0.2 x 2.0m)');
select pg_temp.ok((select not_updated = 2 from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'not updated this week: the one last recorded in March and the one never recorded');
select pg_temp.ok((select total_achieved = 300000 from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'achieved this month: 30% of one million, the other PM''s 70% left out');
select pg_temp.ok((select not has_targets and month_total = 0 from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'no targets issued yet: none shown');

-- the admin generates and issues the month
select pg_temp.act_as('8a111111-0000-4000-8000-000000000001');
select public.generate_targets('2026-04-01');
select pg_temp.ok((select not has_targets from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'a draft month is not a target yet');
select public.issue_targets('2026-04-01');
select pg_temp.ok((select open_cases = 4 and total_amount = 7500000 from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'the admin reads every open case');

select pg_temp.act_as('8a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select t.has_targets and t.month_total > 0 and t.month_total =
                     (select sum(m.final_egp) from public.month_targets m
                      where m.month = '2026-04-01' and m.case_id in (pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('a3')))
                   from public.my_open_totals('2026-04-04', '2026-04-01', false) t),
  'issued: the month''s target is the sum of the PM''s own cases'' targets');

-- a cancelled case leaves the totals
reset role;
update public.cases set status = 'cancelled' where id = pg_temp.c('a2');
set local role authenticated;
select pg_temp.act_as('8a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select open_cases = 2 and total_amount = 1500000 from public.my_open_totals('2026-04-04', '2026-04-01', false)),
  'a cancelled case is no longer among the open ones');

-- the saved figures give the same answer as the live calculation
reset role;
select public.case_figures_refresh(array[pg_temp.c('a1'), pg_temp.c('a2'), pg_temp.c('a3'), pg_temp.c('b1')]);
set local role authenticated;
select pg_temp.act_as('8a111111-0000-4000-8000-000000000002');
select pg_temp.ok((select (select s from public.my_open_totals('2026-04-04', '2026-04-01', true) s)
                        = (select l from public.my_open_totals('2026-04-04', '2026-04-01', false) l)),
  'the saved figures and the live calculation give the same totals');

-- signed out: refused
reset role;
set local role anon;
do $$
begin
  begin
    perform * from public.my_open_totals('2026-04-04', '2026-04-01', true);
    raise exception 'FAILED: a signed-out caller read the totals';
  exception when insufficient_privilege then
    raise notice 'ok   a signed-out caller is refused';
  end;
end $$;

rollback;
