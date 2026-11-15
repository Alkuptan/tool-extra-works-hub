-- The management view of the dashboard (0024, docs/SPEC.md → thing 14, plan
-- 014). Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/dashboard_management.test.sql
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
  ('a8111111-0000-4000-8000-000000000001', 'mgmt-admin@test.local', '{"full_name":"Mgmt Admin"}'),
  ('a8111111-0000-4000-8000-000000000002', 'mgmt-pm@test.local', '{"full_name":"Mgmt PM"}'),
  ('a8111111-0000-4000-8000-000000000003', 'mgmt-viewer@test.local', '{"full_name":"Mgmt Viewer"}');
update public.profiles set role = 'admin' where id = 'a8111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'a8111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('a8222222-0000-4000-8000-000000000002', 'Mgmt PM', 'a8111111-0000-4000-8000-000000000002');
-- five cases on two units, all in one zone and one month (2098, so nothing else is there)
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, zone, amount_before_vat_egp,
                          invoice_date, invoice_paid_on, actual_finish, contractual_revised_finish) values
  ('a8333333-0000-4000-8000-000000000001', 'GS', 990800001, 'MGMT-1', 'after_delivery', 'works', 'in_progress', 'Mgmt Zone', 1000000, '2098-03-10', '2098-03-10', null, null),
  ('a8333333-0000-4000-8000-000000000002', 'GS', 990800002, 'MGMT-1', 'after_delivery', 'works', 'not_started', 'Mgmt Zone', 500000, '2098-03-11', '2098-03-11', null, null),
  ('a8333333-0000-4000-8000-000000000003', 'GS', 990800003, 'MGMT-2', 'after_delivery', 'works', 'completed', 'Mgmt Zone', 300000, '2098-03-12', '2098-03-12', '2098-06-01', '2098-09-01'),
  ('a8333333-0000-4000-8000-000000000004', 'GS', 990800004, 'MGMT-2', 'after_delivery', 'works', 'completed', 'Mgmt Zone', 200000, '2098-03-13', '2098-03-13', '2098-12-01', '2098-09-01'),
  ('a8333333-0000-4000-8000-000000000005', 'GS', 990800005, 'MGMT-2', 'after_delivery', 'works', 'cancelled', 'Mgmt Zone', 100000, '2098-03-14', '2098-03-14', null, null);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('a8333333-0000-4000-8000-000000000001', 'a8222222-0000-4000-8000-000000000002', 'current', '2098-03-11');
-- case 1: the bulk agreement (60%); case 2: only a small one (5%); case 5 is cancelled
insert into public.agreements (finance_system, agreement_id, case_id, subcontractor, total, rate) values
  ('GS', 990810001, 'a8333333-0000-4000-8000-000000000001', 'Mgmt Contractor', 600000, 1),
  ('GS', 990810002, 'a8333333-0000-4000-8000-000000000002', 'Mgmt Small Works', 25000, 1),
  ('GS', 990810003, 'a8333333-0000-4000-8000-000000000005', 'Mgmt Contractor', 90000, 1);
insert into public.case_log (case_id, unit_code, kind, logged_on) values
  ('a8333333-0000-4000-8000-000000000001', 'MGMT-1', 'update', '2098-03-20'),
  ('a8333333-0000-4000-8000-000000000001', 'MGMT-1', 'baseline', '2098-03-21'),
  ('a8333333-0000-4000-8000-000000000003', 'MGMT-2', 'appreciation', '2098-03-22');
insert into public.monthly_finance (month, stream, revenue, revenue_target, deferred) values
  ('2098-03-01', 'after_delivery', 80, 100, 30), ('2097-03-01', 'after_delivery', 50, 60, 20);
insert into public.monthly_sales_targets (month, stream, sales_target) values ('2098-03-01', 'after_delivery', 4000000);
insert into public.monthly_product_counts (month, product, studied, paid) values ('2098-03-01', 'Mgmt Product', 10, 4);

set local role authenticated;
select pg_temp.act_as('a8111111-0000-4000-8000-000000000001');
select public.set_finance_for_viewers(false);

create temporary view d_all as
  select public.dashboard('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null) as d;

-- ================= the old call and the new one agree
select pg_temp.ok((
    select a.d ->> 'cases' = b.d ->> 'cases' and a.d ->> 'invoice_value' = b.d ->> 'invoice_value'
       and a.d -> 'by_status' = b.d -> 'by_status' and a.d -> 'monthly' = b.d -> 'monthly'
    from d_all a, (select public.dashboard('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null) as d) b),
  'with no status or unit chosen the new dashboard equals the old one');

-- ================= tiles
select pg_temp.ok((select (d ->> 'cases')::int = 5 and (d ->> 'units')::int = 2 from d_all),
  'five cases on two units');
select pg_temp.ok((select (d ->> 'awarded')::int = 1 and (d ->> 'not_awarded')::int = 3 from d_all),
  'awarded needs the bulk agreement: 60% counts, 5% does not, none does not, cancelled is left out');
select pg_temp.ok((select (d -> 'finished' ->> 'ahead')::int = 1 and (d -> 'finished' ->> 'behind')::int = 1
                          and d -> 'finished' -> 'on_schedule' is null from d_all),
  'completed cases: one finished ahead of its contractual finish, one behind');
select pg_temp.ok((select (d -> 'log_totals' ->> 'newsletters')::int = 1 and (d -> 'log_totals' ->> 'appreciations')::int = 1
                          and (d -> 'log_totals' ->> 'escalations')::int = 0 from d_all),
  'newsletters count updates sent, not baselines');
select pg_temp.ok((select (d -> 'quotes' ->> 'studied')::numeric = 10 and (d -> 'quotes' ->> 'paid')::numeric = 4 from d_all),
  'studied and paid quotes of the chosen month');
select pg_temp.ok((select (d -> 'period' -> 'current' ->> 'sales')::numeric = 2100000
                          and (d -> 'period' -> 'current' ->> 'sales_target')::numeric = 4000000
                          and (d -> 'period' -> 'current' ->> 'revenue')::numeric = 80
                          and (d -> 'period' -> 'current' ->> 'deferred')::numeric = 30
                          and (d -> 'period' -> 'previous' ->> 'revenue')::numeric = 50
                          and (d -> 'period' -> 'previous' ->> 'sales')::numeric = 0 from d_all),
  'the period totals, and the same month a year earlier');

-- ================= status and unit filters
select pg_temp.ok((
    select (d ->> 'cases')::int = 2 and (d ->> 'invoice_value')::numeric = 500000
    from (select public.dashboard('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, 'completed', null) as d) x),
  'the status filter keeps the completed cases');
select pg_temp.ok((
    select (d ->> 'cases')::int = 2 and (d ->> 'units')::int = 1 and (d -> 'period' -> 'current' ->> 'sales')::numeric = 1500000
    from (select public.dashboard('after_delivery', 2098, 3, null, null, null, null, null, ' mgmt-1 ') as d) x),
  'the unit search finds the unit whatever the letter case, and sales follow it');

-- ================= case table
select pg_temp.ok((
    select (t ->> 'total')::int = 5 and jsonb_array_length(t -> 'rows') = 2
       and t -> 'rows' -> 0 ->> 'unit_code' = 'MGMT-1' and (t -> 'rows' -> 0 ->> 'value')::numeric = 1000000
       and t -> 'rows' -> 0 ->> 'contractor' = 'Mgmt Contractor' and t -> 'rows' -> 0 ->> 'pm' = 'Mgmt PM'
    from (select public.dashboard_cases('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null, 2, 0) as t) x),
  'the case table: all five counted, a page of two, largest invoice first');
select pg_temp.ok((
    select (t ->> 'total')::int = 5 and jsonb_array_length(t -> 'rows') = 1
    from (select public.dashboard_cases('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null, 2, 4) as t) x),
  'the last page holds the remainder');
select pg_temp.ok((
    select (t ->> 'total')::int = (d ->> 'cases')::int
    from (select public.dashboard_cases('after_delivery', null, null, null, null, null, null, null, null, 1, 0) as t,
                 public.dashboard('after_delivery', null, null, null, null, null, null, null, null) as d) x),
  'on the whole register the table counts the same cases as the tiles');

-- ================= who sees what
select pg_temp.act_as('a8111111-0000-4000-8000-000000000002');
select pg_temp.ok((
    select (t ->> 'total')::int = 1 and t -> 'rows' -> 0 ->> 'id' = 'a8333333-0000-4000-8000-000000000001'
    from (select public.dashboard_cases('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null, 25, 0) as t) x),
  'a PM calling the case table gets only their own case');
select pg_temp.ok((
    select (d ->> 'cases')::int = 1 and d -> 'period' -> 'current' ->> 'revenue' is null
           and d -> 'period' -> 'current' ->> 'sales_target' is null
    from (select public.dashboard('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null) as d) x),
  'a PM calling the dashboard gets only their own case and no monthly figures');

select pg_temp.act_as('a8111111-0000-4000-8000-000000000003');
select pg_temp.ok((
    select (d ->> 'cases')::int = 5 and (d -> 'period' -> 'current' ->> 'sales_target')::numeric = 4000000
           and d -> 'period' -> 'current' ->> 'revenue' is null and d -> 'period' -> 'current' ->> 'deferred' is null
           and d -> 'period' -> 'previous' ->> 'revenue' is null
    from (select public.dashboard('after_delivery', 2098, 3, 'Mgmt Zone', null, null, null, null, null) as d) x),
  'a viewer sees the cases and the sales target, but no revenue or deferred while finance is hidden');

rollback;
