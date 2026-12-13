-- What a case page needs from the case's id, in one read (0066, plan 061
-- step 4): each part is what the separate reads gave, the caller's read rules
-- decide every part, and the saved figures give the same page as the live
-- calculation. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/case_page.test.sql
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
  select ('8c333333-0000-4000-8000-0000000000' || p_case)::uuid
$$;
create or replace function pg_temp.page(p_case text, p_work boolean default true, p_pms boolean default true)
returns jsonb language sql as $$
  select public.case_page(pg_temp.c(p_case), '2026-04-01', p_work, p_pms)
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('8c111111-0000-4000-8000-000000000001', 'cp-admin@test.local', '{"full_name":"CP Admin"}'),
  ('8c111111-0000-4000-8000-000000000002', 'cp-pm@test.local', '{"full_name":"CP PM"}'),
  ('8c111111-0000-4000-8000-000000000003', 'cp-other@test.local', '{"full_name":"CP Other"}'),
  ('8c111111-0000-4000-8000-000000000004', 'cp-viewer@test.local', '{"full_name":"CP Viewer"}');
update public.profiles set role = 'admin' where id = '8c111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id in
  ('8c111111-0000-4000-8000-000000000002', '8c111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('8c222222-0000-4000-8000-00000000000a', 'CP PM', '8c111111-0000-4000-8000-000000000002'),
  ('8c222222-0000-4000-8000-00000000000b', 'CP Other', '8c111111-0000-4000-8000-000000000003');

-- one unit, three works cases and a fee; a2 follows a1; a3 belongs to the other PM
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, scope_of_work,
                          amount_before_vat_egp, total_incl_vat_egp, invoice_paid_on,
                          contractual_duration_days, duration_days) values
  (pg_temp.c('a1'), 'GS', 990920001, 'CP-UNIT-1', 'after_delivery', 'works', 'in_progress', 'Pergola', 1000000, 1140000, '2026-03-01', 120, 100),
  (pg_temp.c('a2'), 'GS', 990920002, 'CP-UNIT-1', 'after_delivery', 'works', 'not_started', 'Pool',    2000000, 2280000, '2026-03-01', 120, 100),
  (pg_temp.c('a3'), 'GS', 990920003, 'CP-UNIT-1', 'after_delivery', 'works', 'in_progress', 'Jetty',    500000,  570000, '2026-03-01', 120, 100),
  -- no unit: nothing to step to
  (pg_temp.c('b1'), 'GS', 990920005, null,        'after_delivery', 'works', 'in_progress', 'Pergola', 1000000, 1140000, '2026-03-01', 120, 100);
insert into public.cases (id, finance_system, invoice_id, unit_code, category, fee_type, status,
                          amount_before_vat_egp, total_incl_vat_egp) values
  (pg_temp.c('a4'), 'GS', 990920004, 'CP-UNIT-1', 'fees', 'admin', 'in_progress', 1000, 1140);
insert into public.poc_updates (case_id, week_start, poc, source, entered_at) values
  (pg_temp.c('a1'), '2026-04-04', 0.4, 'migration', '2026-04-04'),
  (pg_temp.c('a3'), '2026-04-04', 0.2, 'migration', '2026-04-04');
insert into public.assignments (case_id, pm_id, assignment_type, from_date, created_at) values
  (pg_temp.c('a1'), '8c222222-0000-4000-8000-00000000000b', 'previous', '2026-01-01', '2026-01-01'),
  (pg_temp.c('a1'), '8c222222-0000-4000-8000-00000000000a', 'current', '2026-03-01', '2026-03-01'),
  (pg_temp.c('a2'), '8c222222-0000-4000-8000-00000000000a', 'current', '2026-03-01', '2026-03-01'),
  (pg_temp.c('a3'), '8c222222-0000-4000-8000-00000000000b', 'current', '2026-03-01', '2026-03-01'),
  (pg_temp.c('b1'), '8c222222-0000-4000-8000-00000000000a', 'current', '2026-03-01', '2026-03-01');
update public.assignments set to_date = '2026-03-01'
  where case_id = pg_temp.c('a1') and assignment_type = 'previous';
insert into public.case_links (case_id, predecessor_id, relation, lag_days) values
  (pg_temp.c('a2'), pg_temp.c('a1'), 'FS', 5);
insert into public.case_requests (case_id, kind, reason, status, requested_by, requested_at) values
  (pg_temp.c('a1'), 'hold', 'Client away', 'withdrawn', '8c111111-0000-4000-8000-000000000002', '2026-04-01 10:00+02'),
  (pg_temp.c('a1'), 'resume', 'Client is back', 'waiting', '8c111111-0000-4000-8000-000000000002', '2026-04-05 10:00+02');
insert into public.case_holds (case_id, started_on, ended_on, shift, status_before) values
  (pg_temp.c('a1'), '2026-03-10', '2026-03-15', 'both', 'in_progress'),
  (pg_temp.c('a1'), '2026-03-20', '2026-03-22', 'none', 'in_progress');
-- only these cases take part
update public.cases set record_class = 'historic' where id::text not like '8c333333-%';

-- the month's targets, issued by the admin
set local role authenticated;
select pg_temp.act_as('8c111111-0000-4000-8000-000000000001');
select public.generate_targets('2026-04-01');
select public.issue_targets('2026-04-01');

-- every saved figure is today's, so the saved copy is read
reset role;
update public.case_figures set stale = false, worked_day = public.schedule_today() where true;
select public.case_figures_refresh(array(select id from public.cases where id::text like '8c333333-%'));

-- the PM opens their own case
set local role authenticated;
select pg_temp.act_as('8c111111-0000-4000-8000-000000000002');
create temporary table saved_page on commit drop as select pg_temp.page('a1') as p;
grant select on saved_page to authenticated;

select pg_temp.ok((select (p ->> 'saved')::boolean from saved_page), 'the figures are current: the saved copy is read');
select pg_temp.ok((select p -> 'case' = (select to_jsonb(c) from public.case_saved c where c.id = pg_temp.c('a1')) from saved_page),
  'the case is the row the saved copy gives');
select pg_temp.ok((select (p ->> 'holds')::boolean and p -> 'scope' = public.my_pm_scope() from saved_page),
  'the PM holds it; their scope is what my_pm_scope answers');
select pg_temp.ok((select jsonb_array_length(p -> 'assignments') = 2
                     and p #>> '{assignments,0,assignment_type}' = 'previous'
                     and p #>> '{assignments,0,project_manager,name}' = 'CP Other'
                     and p #>> '{assignments,1,project_manager,name}' = 'CP PM'
                     and (p #>> '{assignments,1,project_manager,is_active}')::boolean
                   from saved_page),
  'the assignments, oldest first, each with its PM');
select pg_temp.ok((select (select array_agg(right(u ->> 'id', 2) order by n)
                           from jsonb_array_elements(p -> 'unit_cases') with ordinality x(u, n)) = array['a1', 'a2']
                   from saved_page),
  'the unit''s cases the PM may see, to step to, by invoice');
select pg_temp.ok((select p -> 'target_month' = '{"generation":1,"status":"issued"}'::jsonb
                     and jsonb_array_length(p -> 'targets') = 1
                     and (p #>> '{targets,0,generation}')::int = 1
                     and (p #>> '{targets,0,amount_before_vat_egp}')::numeric = 1000000
                   from saved_page),
  'the month and the case''s target row');
select pg_temp.ok((select jsonb_array_length(p -> 'requests') = 2
                     and p #>> '{requests,0,kind}' = 'resume'
                     and p #>> '{requests,0,requester,full_name}' = 'CP PM'
                     and p #> '{requests,0,decider}' = 'null'::jsonb
                   from saved_page),
  'the requests, newest first, with who asked');
select pg_temp.ok((select jsonb_array_length(p -> 'hold_rows') = 2
                     and p #>> '{hold_rows,0,started_on}' = '2026-03-20'
                     and p -> 'hold_totals' = (select to_jsonb(t) from public.case_hold_totals t where t.case_id = pg_temp.c('a1'))
                   from saved_page),
  'the holds, newest first, and their totals');
select pg_temp.ok((select p -> 'link' = 'null'::jsonb
                     and jsonb_array_length(p -> 'followers') = 1
                     and right(p #>> '{followers,0,id}', 2) = 'a2'
                     and p #>> '{followers,0,case_ref}' = (select case_ref from public.cases where id = pg_temp.c('a2'))
                   from saved_page),
  'the case that follows this one');
select pg_temp.ok((select p #>> '{link,relation}' = 'FS' and (p #>> '{link,lag_days}')::int = 5
                     and right(p #>> '{link,predecessor_id}', 2) = 'a1'
                     and p #>> '{link,predecessor,scope_of_work}' = 'Pergola'
                     and p #>> '{link,predecessor,case_ref}' = (select case_ref from public.cases where id = pg_temp.c('a1'))
                     and jsonb_array_length(p -> 'followers') = 0
                   from (select pg_temp.page('a2') as p) x),
  'the case this one follows, with its reference and scope');
select pg_temp.ok((select jsonb_array_length(p -> 'pms') >= 2
                     and (select bool_and(e ? 'id' and e ? 'name') from jsonb_array_elements(p -> 'pms') e)
                     and p -> 'pms' = (select jsonb_agg(jsonb_build_object('id', m.id, 'name', m.name) order by m.name)
                                       from public.project_managers m where m.is_active and not m.is_legacy)
                   from saved_page),
  'the active PMs, by name');
select pg_temp.ok((select jsonb_array_length(p -> 'unit_cases') = 0 and p -> 'case' ->> 'unit_code' is null
                   from (select pg_temp.page('b1') as p) x),
  'a case with no unit has no other cases to step to');

-- another tab: the first tab's parts are not read
select pg_temp.ok((select not (p ? 'requests') and not (p ? 'hold_rows') and not (p ? 'link')
                     and not (p ? 'followers') and not (p ? 'hold_totals')
                     and p -> 'pms' = '[]'::jsonb
                     and p - 'pms' = (select s.p - 'pms' - 'requests' - 'hold_rows' - 'link' - 'followers' - 'hold_totals' from saved_page s)
                   from (select pg_temp.page('a1', false, false) as p) x),
  'another tab, no PM list: those parts are left out, the rest is the same');

-- another PM's case: not found, and nothing else is given
select pg_temp.ok((select p -> 'case' = 'null'::jsonb and (select count(*) from jsonb_object_keys(p)) = 2
                   from (select pg_temp.page('a3') as p) x),
  'a case of another PM: no case, and no other part');
select pg_temp.ok((select not exists (select 1 from jsonb_array_elements(p -> 'unit_cases') u where right(u ->> 'id', 2) = 'a3')
                   from saved_page),
  'the other PM''s case of the same unit is not among the cases to step to');
select pg_temp.ok((select p -> 'case' = 'null'::jsonb
                   from (select public.case_page('8c333333-0000-4000-8000-0000000000ff', '2026-04-01') as p) x),
  'a case that does not exist: no case');

-- a viewer reads the case but does not hold it
select pg_temp.act_as('8c111111-0000-4000-8000-000000000004');
select pg_temp.ok((select p -> 'case' ->> 'id' = pg_temp.c('a3')::text and not (p ->> 'holds')::boolean
                     and (select array_agg(right(u ->> 'id', 2) order by n)
                          from jsonb_array_elements(p -> 'unit_cases') with ordinality x(u, n))
                         = array['a1', 'a2', 'a3', 'a4']
                   from (select pg_temp.page('a3') as p) x),
  'a viewer reads any case, holds none, and gets the unit''s four cases (works first, then by invoice)');

-- the live calculation gives the same page as the saved copy (the admin: with
-- every figure waiting there are too many to work out on the spot)
select pg_temp.act_as('8c111111-0000-4000-8000-000000000001');
create temporary table saved_admin on commit drop as
  select pg_temp.page('a1') as a1, pg_temp.page('a2') as a2;
grant select on saved_admin to authenticated;
select pg_temp.ok((select (a1 ->> 'saved')::boolean and (a2 ->> 'saved')::boolean from saved_admin),
  'the admin reads the saved copy too');
reset role;
-- more cases than are worked out on the spot (60), whatever the database holds
insert into public.cases (finance_system, invoice_id, category, status, amount_before_vat_egp, total_incl_vat_egp)
select 'GS', 990929000 + g, 'works', 'not_started', 1000, 1140 from generate_series(1, 70) g;
update public.case_figures set stale = true where true;
set local role authenticated;
select pg_temp.act_as('8c111111-0000-4000-8000-000000000001');
select pg_temp.ok((select not (l ->> 'saved')::boolean and l - 'saved' = (select s.a1 - 'saved' from saved_admin s)
                   from (select pg_temp.page('a1') as l) x),
  'too many figures waiting: the live calculation is read, and the page is the same');
select pg_temp.ok((select not (l ->> 'saved')::boolean and l - 'saved' = (select s.a2 - 'saved' from saved_admin s)
                     and l #>> '{link,predecessor,scope_of_work}' = 'Pergola'
                   from (select pg_temp.page('a2') as l) x),
  'the same for the case that follows another: the live calculation names it');

-- signed out: refused
reset role;
set local role anon;
do $$
begin
  begin
    perform public.case_page('8c333333-0000-4000-8000-0000000000a1', '2026-04-01');
    raise exception 'FAILED: a signed-out caller read a case page';
  exception when insufficient_privilege then
    raise notice 'ok   a signed-out caller is refused';
  end;
end $$;

rollback;
