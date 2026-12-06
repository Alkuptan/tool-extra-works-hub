-- Timeline templates (0036): everyone signed in reads them, only an admin
-- changes them, and a change is in the activity log. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/schedule_templates.test.sql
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
  ('c1111111-0000-4000-8000-000000000001', 'st-admin@test.local', '{"full_name":"ST Admin"}'),
  ('c1111111-0000-4000-8000-000000000002', 'st-pm@test.local', '{"full_name":"ST PM"}'),
  ('c1111111-0000-4000-8000-000000000003', 'st-viewer@test.local', '{"full_name":"ST Viewer"}');
update public.profiles set role = 'admin' where id = 'c1111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'c1111111-0000-4000-8000-000000000002';

select pg_temp.ok((select count(*) from public.schedule_templates) >= 11, 'the first templates are there');
select pg_temp.ok(
  (select array_agg(a ->> 'name' order by ord) from public.schedule_templates t,
          jsonb_array_elements(t.activities) with ordinality x(a, ord)
   where t.name = 'Building works: core and shell only')
  = array['Scaffolding/Dismantling and Demolishing Works',
          'Earth Works (Excavation, Backfilling, Soil Compaction)',
          'Concrete Works', 'Block Works', 'Plaster Works', 'External Painting'],
  'core and shell ends with plaster and external painting, with no MEP and no insulation');
select pg_temp.ok(
  (select bool_and(mobilization_days = 30) from public.schedule_templates),
  'mobilization is 30 days in every first template');

select pg_temp.ok(
  (select bool_and(handover_days_short = 7 and handover_days_long = 14 and handover_long_from = 150)
   from public.schedule_templates),
  'handing over is 7 days, or 14 from a duration of 150 days, in every first template');
select pg_temp.ok(
  not exists (select 1 from public.schedule_templates t, jsonb_array_elements(t.activities) a
              where lower(a ->> 'name') = 'handing over'),
  'handing over is no longer one of the shared activities');
select pg_temp.refused($$update public.schedule_templates set handover_days_long = 200 where name = 'Jetty'$$, 'handing over longer than 90 days');

-- a project manager and a viewer read, and cannot change
set local role authenticated;
select pg_temp.act_as('c1111111-0000-4000-8000-000000000002');
select pg_temp.ok((select count(*) from public.schedule_templates) >= 11, 'a project manager reads the templates');
select pg_temp.refused($$insert into public.schedule_templates (name, durations, activities) values ('ST by PM', '{60}', '[{"name":"X","share":1}]')$$, 'a project manager adding a template');
select pg_temp.refused($$update public.schedule_templates set mobilization_days = 5 where name = 'Jetty'$$, 'a project manager changing a template');
select pg_temp.refused($$delete from public.schedule_templates where name = 'Jetty'$$, 'a project manager removing a template');
select pg_temp.act_as('c1111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) from public.schedule_templates) >= 11, 'a viewer reads the templates');
select pg_temp.refused($$update public.schedule_templates set mobilization_days = 5 where name = 'Jetty'$$, 'a viewer changing a template');
select pg_temp.refused($$delete from public.schedule_templates where name = 'Jetty'$$, 'a viewer removing a template');

-- the admin changes, adds and removes; each is in the activity log
select pg_temp.act_as('c1111111-0000-4000-8000-000000000001');
update public.schedule_templates set mobilization_days = 21 where name = 'Jetty';
select pg_temp.ok((select mobilization_days from public.schedule_templates where name = 'Jetty') = 21, 'the admin changes a template');
insert into public.schedule_templates (name, products, durations, activities)
  values ('ST Fence', '{Fence modification}', '{30,45}', '[{"name":"Works","share":1}]');
select pg_temp.ok(exists (select 1 from public.schedule_templates where name = 'ST Fence'), 'the admin adds a template');
select pg_temp.refused($$insert into public.schedule_templates (name, durations) values ('ST Fence', '{30}')$$, 'a second template with the same name');
select pg_temp.refused($$insert into public.schedule_templates (name, mobilization_days) values ('ST Long', 900)$$, 'mobilization longer than a year');
delete from public.schedule_templates where name = 'ST Fence';
select pg_temp.ok(not exists (select 1 from public.schedule_templates where name = 'ST Fence'), 'the admin removes a template');

reset role;
select pg_temp.act_as(null);
select pg_temp.ok(
  (select count(*) from public.change_log where table_name = 'schedule_templates'
     and changed_by = 'c1111111-0000-4000-8000-000000000001') = 3,
  'the change, the addition and the removal are each in the activity log');
select pg_temp.ok(
  exists (select 1 from public.change_log where table_name = 'schedule_templates'
            and field = 'mobilization_days' and record_label = 'Jetty'
            and old_value = '30' and new_value = '21'),
  'the log keeps the old and the new value under the template''s name');

rollback;
