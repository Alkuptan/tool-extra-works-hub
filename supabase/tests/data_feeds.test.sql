-- Data feeds (0020, docs/SPEC.md → thing 19): who makes links, what a link
-- reads, revoking, and what is never shared. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/data_feeds.test.sql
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
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

-- true when the query is refused or counts nothing
create or replace function pg_temp.sees_none(p_sql text) returns boolean language plpgsql as $$
declare n bigint;
begin
  execute p_sql into n;
  return n = 0;
exception when insufficient_privilege then
  return true;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('b4111111-0000-4000-8000-000000000001', 'df-admin@test.local', '{"full_name":"DF Admin"}'),
  ('b4111111-0000-4000-8000-000000000002', 'df-viewer@test.local', '{"full_name":"DF Viewer"}');
update public.profiles set role = 'admin' where id = 'b4111111-0000-4000-8000-000000000001';
insert into public.cases (finance_system, invoice_id, unit_code, client_name, client_email, stream, category, status, amount_before_vat_egp)
values ('GS', 951000001, 'DF-U1', 'Secret Client', 'secret@example.com', 'after_delivery', 'works', 'in_progress', 1000);
create temp table k (label text, key text, id uuid) on commit drop;
grant all on k to authenticated, anon;

set local role authenticated;
select pg_temp.act_as('b4111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.create_feed_key('Viewer team', false)$$, 'a viewer cannot make a data feed link');

select pg_temp.act_as('b4111111-0000-4000-8000-000000000001');
insert into k select 'plain', r->>'key', (r->>'id')::uuid from (select public.create_feed_key('Planning team', false) r) x;
insert into k select 'finance', r->>'key', (r->>'id')::uuid from (select public.create_feed_key('Finance team', true) r) x;
select pg_temp.ok((select count(*) = 2 and bool_and(key_hash <> (select key from k limit 1)) from data_feed_keys
                   where label in ('Planning team', 'Finance team')),
  'links are stored as fingerprints, never the key itself');

-- ================= reading through a link, without a sign-in
set local role anon;
select pg_temp.act_as(null);
select pg_temp.ok((select public.feed_csv((select key from k where label = 'plain'), 'cases') like 'case_ref,%DF-U1%'),
  'a link reads the cases table');
select pg_temp.ok((select public.feed_cases_part((select key from k where label = 'plain'), 0) like 'case_ref,%'
                     and public.feed_cases_part((select key from k where label = 'plain'), 99) = ''
                     and public.feed_cases_part('0000000000000000000000000000000000000000', 0) is null),
  'the cases table in parts: a header first, nothing past the end, nothing for a wrong key');

-- the cases feed reads the saved figures of a case when they are today's, and
-- works the case out when they wait (0063, plan 060 step 7)
reset role;
select public.case_figures_refresh(array(select id from public.cases where unit_code = 'DF-U1'));
update public.case_figures set backlog_egp = 987654321
 where case_id = (select id from public.cases where unit_code = 'DF-U1');
set local role anon;
select pg_temp.ok((select position('987654321' in string_agg(public.feed_cases_part((select key from k where label = 'plain'), g), ''))
                     > 0 from generate_series(0, 30) g),
  'the cases feed reads a case''s saved figures when they are current');
reset role;
update public.case_figures set stale = true
 where case_id = (select id from public.cases where unit_code = 'DF-U1');
set local role anon;
select pg_temp.ok((select position('987654321' in string_agg(public.feed_cases_part((select key from k where label = 'plain'), g), ''))
                     = 0 from generate_series(0, 30) g),
  'a case whose saved figures wait is worked out now, as before');
select pg_temp.ok((select position('Secret Client' in public.feed_csv((select key from k where label = 'plain'), 'cases')) = 0
                     and position('secret@example.com' in public.feed_csv((select key from k where label = 'plain'), 'cases')) = 0),
  'no client name or email is shared');
select pg_temp.ok((select position('margin' in public.feed_csv((select key from k where label = 'plain'), 'cases')) = 0
                     and position('dry_cost' in public.feed_csv((select key from k where label = 'plain'), 'cases')) = 0),
  'no margin or dry cost column');
select pg_temp.ok((select public.feed_csv((select key from k where label = 'plain'), 'monthly_figures') is null),
  'a link made without finance figures does not read them');
select pg_temp.ok((select public.feed_csv((select key from k where label = 'finance'), 'monthly_figures') like 'month,stream,%'),
  'a link made with finance figures does');
select pg_temp.ok((select public.feed_csv('0000000000000000000000000000000000000000', 'cases') is null), 'a wrong key reads nothing');
-- refused locally, zero rows on the cloud (its anon role has table grants; RLS hides every row)
select pg_temp.ok(pg_temp.sees_none('select count(*) from public.data_feed_keys'), 'an anonymous caller sees no links');
select pg_temp.refused($$select public.create_feed_key('Hacker', true)$$, 'nor make one');

-- ================= the admin's workbook (0023)
set local role authenticated;
select pg_temp.act_as('b4111111-0000-4000-8000-000000000001');
select pg_temp.ok((select public.admin_feed_csv_raw('monthly_figures')::text like 'month,stream,%'), 'the admin downloads every table, finance included');
select pg_temp.act_as('b4111111-0000-4000-8000-000000000002');
select pg_temp.refused($q$select public.admin_feed_csv_raw('cases')$q$, 'a viewer cannot download the workbook');

-- ================= revoking
set local role authenticated;
select pg_temp.act_as('b4111111-0000-4000-8000-000000000001');
select pg_temp.ok((select uses >= 4 and last_used_at is not null from data_feed_keys where id = (select id from k where label = 'plain')),
  'every use is counted and dated');
select public.revoke_feed_key((select id from k where label = 'plain'));
set local role anon;
select pg_temp.act_as(null);
select pg_temp.ok((select public.feed_csv((select key from k where label = 'plain'), 'cases') is null),
  'a revoked link reads nothing');

rollback;
