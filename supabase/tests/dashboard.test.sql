-- Dashboard, monthly figures and the case log (0014, docs/SPEC.md → things
-- 12–14). Runs on the loaded database; rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/dashboard.test.sql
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
  ('a7111111-0000-4000-8000-000000000001', 'dash-admin@test.local', '{"full_name":"Dash Admin"}'),
  ('a7111111-0000-4000-8000-000000000002', 'dash-pm@test.local', '{"full_name":"Dash PM"}'),
  ('a7111111-0000-4000-8000-000000000003', 'dash-viewer@test.local', '{"full_name":"Dash Viewer"}');
update public.profiles set role = 'admin' where id = 'a7111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'a7111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id) values
  ('a7222222-0000-4000-8000-000000000002', 'Dash PM', 'a7111111-0000-4000-8000-000000000002');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, zone, amount_before_vat_egp, invoice_date) values
  ('a7333333-0000-4000-8000-000000000001', 'GS', 990900001, 'DASH-1', 'after_delivery', 'works', 'in_progress', 'Dash Zone', 1000000, '2026-03-10'),
  ('a7333333-0000-4000-8000-000000000002', 'GS', 990900002, 'DASH-2', 'after_delivery', 'works', 'not_started', 'Dash Zone', 500000, '2026-03-20');
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('a7333333-0000-4000-8000-000000000001', 'a7222222-0000-4000-8000-000000000002', 'current', '2026-03-11');

set local role authenticated;

-- ================= case log
select pg_temp.act_as('a7111111-0000-4000-8000-000000000002');
select public.log_case_entry('a7333333-0000-4000-8000-000000000001', 'update', '2026-03-15', 'Weekly photos sent');
select pg_temp.ok((select pm_id = 'a7222222-0000-4000-8000-000000000002' and unit_code = 'DASH-1'
                   from case_log where case_id = 'a7333333-0000-4000-8000-000000000001'),
  'a PM logs an update on their own case; it is filed under the unit and the PM');
select pg_temp.refused($$select public.log_case_entry('a7333333-0000-4000-8000-000000000002', 'update', '2026-03-15', null)$$,
  'a PM cannot log on a case they do not hold');
select pg_temp.refused($$select public.log_case_entry('a7333333-0000-4000-8000-000000000001', 'update', '2099-01-01', null)$$,
  'a future date is refused');
select pg_temp.refused($$insert into case_log (unit_code, kind, logged_on) values ('DASH-1', 'update', '2026-03-15')$$,
  'nobody writes the log table directly');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.log_case_entry('a7333333-0000-4000-8000-000000000001', 'escalation', '2026-03-15', null)$$,
  'a viewer cannot log');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000001');
select public.log_case_entry('a7333333-0000-4000-8000-000000000001', 'appreciation', '2026-03-16', 'Client thanked the team');
select public.remove_case_log_entry((select id from case_log where case_id = 'a7333333-0000-4000-8000-000000000001' and kind = 'appreciation'),
  'Recorded on the wrong unit');
select pg_temp.ok((select removed_at is not null from case_log where case_id = 'a7333333-0000-4000-8000-000000000001' and kind = 'appreciation'),
  'an admin removes an entry: kept, marked removed');
select pg_temp.ok((select count(*) = 1 from change_log where table_name = 'case_log' and note = 'Recorded on the wrong unit'),
  'the removal is in the change history');

-- ================= monthly figures: admin writes, finance hidden from viewers
select public.set_finance_for_viewers(false);
insert into monthly_finance (month, stream, revenue, revenue_target, deferred) values ('2099-03-01', 'after_delivery', 10, 20, 30);
insert into monthly_sales_targets (month, stream, sales_target) values ('2099-03-01', 'after_delivery', 40);

select pg_temp.act_as('a7111111-0000-4000-8000-000000000002');
select pg_temp.refused($$insert into monthly_sales_targets (month, stream, sales_target) values ('2099-04-01', 'after_delivery', 1)$$,
  'a PM cannot enter monthly figures');
select pg_temp.ok((select count(*) = 0 from monthly_sales_targets), 'a PM does not see sales targets');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000003');
select pg_temp.refused($$update monthly_finance set revenue = 1 where month = '2099-03-01'$$,
  'a viewer cannot change monthly figures');
select pg_temp.ok((select count(*) = 0 from monthly_finance) and (select count(*) = 0 from monthly_gross_profit),
  'a viewer does not see revenue, deferred or gross profit while finance is hidden');
select pg_temp.ok((select count(*) > 0 from monthly_sales_targets where month = '2099-03-01'),
  'a viewer sees the sales targets');

-- ================= dashboard
select pg_temp.ok((
    select (d ->> 'cases')::int = 2 and (d ->> 'invoice_value')::numeric = 1500000 and (d ->> 'open_cases')::int = 2
    from (select public.dashboard('after_delivery', 2026, 3, 'Dash Zone', null, null, null) as d) x),
  'the zone + month filters narrow to the two test cases (EGP 1.5M)');
select pg_temp.ok((
    select (d ->> 'cases')::int = 1
    from (select public.dashboard('after_delivery', 2026, 3, 'Dash Zone', null, null,
                                  'a7222222-0000-4000-8000-000000000002') as d) x),
  'the PM filter keeps the PM''s case only');
select pg_temp.ok((
    select (d ->> 'invoice_value')::numeric
           = (select coalesce(sum(amount_before_vat_egp), 0) from case_overview
              where stream = 'after_delivery' and record_class <> 'historic' and extract(year from invoice_date) = 2026)
    from (select public.dashboard('after_delivery', 2026, null, null, null, null, null) as d) x),
  'the year''s invoice value equals the register''s');
select pg_temp.ok((
    select (d -> 'monthly' -> 2 ->> 'sales_target')::numeric = 40 and (d -> 'monthly' -> 2 ->> 'revenue') is null
    from (select public.dashboard('after_delivery', 2099, null, null, null, null, null) as d) x),
  'a viewer''s dashboard has the sales target but no revenue while finance is hidden');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000001');
select pg_temp.ok((
    select (d -> 'monthly' -> 2 ->> 'revenue')::numeric = 10 and (d -> 'monthly' -> 2 ->> 'deferred')::numeric = 30
    from (select public.dashboard('after_delivery', 2099, null, null, null, null, null) as d) x),
  'the admin''s dashboard has revenue and deferred');
select pg_temp.ok((
    select (d -> 'monthly' -> 2 ->> 'updates')::int >= 1
    from (select public.dashboard('after_delivery', 2026, null, null, null, null, null) as d) x),
  'updates sent count the log entries of the month');

-- ================= 0060: the Dashboard over the saved figures
-- The breakdown is ordered by value: rows of equal value have no set order
-- (in the original too), so the two are compared with that list sorted.
create or replace function pg_temp.sorted(d jsonb) returns jsonb language sql as $$
  select jsonb_set(d, '{breakdown}',
           coalesce((select jsonb_agg(e order by e::text) from jsonb_array_elements(d -> 'breakdown') e), '[]'))
$$;
-- the same Dashboard from both; a difference names the figure
create or replace function pg_temp.same_dash(a jsonb, b jsonb, p_what text) returns void language plpgsql as $$
declare v_diff text;
begin
  select string_agg(k || ': ' || left((pg_temp.sorted(a) -> k)::text, 300) || ' <> ' || left((pg_temp.sorted(b) -> k)::text, 300), ' | ')
    into v_diff
  from jsonb_object_keys(a || b) k
  where (pg_temp.sorted(a) -> k) is distinct from (pg_temp.sorted(b) -> k);
  if v_diff is not null then raise exception 'FAILED: % [%]', p_what, v_diff; end if;
  raise notice 'ok   %', p_what;
end $$;

select pg_temp.ok(public.case_figures_settle(), 'the admin settles what waits');
select pg_temp.same_dash(
  public.dashboard('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null),
  public.dashboard_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null),
  'admin: the Dashboard over the saved figures is the calculated one (zone + month)');
select pg_temp.same_dash(
  public.dashboard('after_delivery', 2026, null, null, null, null, null, null, null),
  public.dashboard_saved('after_delivery', 2026, null, null, null, null, null, null, null),
  'admin: ... for the year');
select pg_temp.same_dash(
  public.dashboard('before_delivery', null, null, null, null, null, null, null, null),
  public.dashboard_saved('before_delivery', null, null, null, null, null, null, null, null),
  'admin: ... for Before Delivery');
select pg_temp.same_dash(
  public.dashboard('after_delivery', 2026, 3, 'Dash Zone', null, null, 'a7222222-0000-4000-8000-000000000002', null, null),
  public.dashboard_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, 'a7222222-0000-4000-8000-000000000002', null, null),
  'admin: ... for one PM');
select pg_temp.ok(
  public.dashboard_cases('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null, 50, 0)
    = public.dashboard_cases_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null, 50, 0)
  and public.dashboard_cases('after_delivery', 2026, null, null, null, null, null, null, null, 50, 0)
    = public.dashboard_cases_saved('after_delivery', 2026, null, null, null, null, null, null, null, 50, 0),
  'admin: and so is its list of cases');
select pg_temp.ok(
  (select (d ->> 'cases')::int = 2 and (d ->> 'invoice_value')::numeric = 1500000
   from (select public.dashboard_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null) as d) x),
  'the saved Dashboard counts the two test cases (EGP 1.5M)');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000003');
select pg_temp.same_dash(
  public.dashboard('after_delivery', 2099, null, null, null, null, null, null, null),
  public.dashboard_saved('after_delivery', 2099, null, null, null, null, null, null, null),
  'viewer: the same Dashboard');
select pg_temp.ok(
  (select (d -> 'monthly' -> 2 ->> 'revenue') is null
       from (select public.dashboard_saved('after_delivery', 2099, null, null, null, null, null, null, null) as d) x),
  'viewer: and still no revenue while finance is hidden');

select pg_temp.act_as('a7111111-0000-4000-8000-000000000002');
select pg_temp.ok(
  public.dashboard_cases('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null, 50, 0)
    = public.dashboard_cases_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null, 50, 0)
  and (select (d ->> 'cases')::int = 1
       from (select public.dashboard_saved('after_delivery', 2026, 3, 'Dash Zone', null, null, null, null, null) as d) x),
  'PM: the saved Dashboard holds their own case only, as the calculated one does');
select pg_temp.refused($$select public.dashboard_make_saved()$$, 'a PM cannot remake the twins');

-- a twin is its original with the two names changed, nothing else
reset role;
select pg_temp.ok(
  pg_get_functiondef('public.dashboard_saved(ew_stream, integer, integer, text, text, text, uuid, text, text)'::regprocedure)
    = public.dashboard_saved_text('public.dashboard(ew_stream, integer, integer, text, text, text, uuid, text, text)'::regprocedure)
  and pg_get_functiondef('public.dashboard_cases_saved(ew_stream, integer, integer, text, text, text, uuid, text, text, integer, integer)'::regprocedure)
    = public.dashboard_saved_text('public.dashboard_cases(ew_stream, integer, integer, text, text, text, uuid, text, text, integer, integer)'::regprocedure),
  'dashboard_saved and dashboard_cases_saved are their originals: after changing an original, call dashboard_make_saved()');

rollback;
