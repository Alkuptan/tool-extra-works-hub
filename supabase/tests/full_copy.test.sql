-- "Download a full copy" (0029, plan 020). Runs on the loaded database;
-- rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/full_copy.test.sql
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
  ('ad111111-0000-4000-8000-000000000001', 'fc-admin@test.local', '{"full_name":"FC Admin"}'),
  ('ad111111-0000-4000-8000-000000000002', 'fc-pm@test.local', '{"full_name":"FC PM"}'),
  ('ad111111-0000-4000-8000-000000000003', 'fc-viewer@test.local', '{"full_name":"FC Viewer"}');
update public.profiles set role = 'admin' where id = 'ad111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'ad111111-0000-4000-8000-000000000002';
insert into public.project_managers (id, name, profile_id, team) values
  ('ad222222-0000-4000-8000-000000000001', 'FC PM', 'ad111111-0000-4000-8000-000000000002', 'FC Team');
insert into public.teams (name, leader_name, leader_email) values ('FC Team', 'FC Leader', 'fc.leader@test.local');
insert into public.units (id, unit_code) values ('ad444444-0000-4000-8000-000000000001', 'ZZF-81');
insert into public.cases (id, finance_system, invoice_id, unit_code, stream, category, status, amount_before_vat_egp, notes) values
  ('ad333333-0000-4000-8000-000000000001', 'GS', 990300001, 'ZZF-81', 'after_delivery', 'works', 'in_progress', 100000,
   'A note with a comma, a "quote" and' || E'\n' || 'a second line');
insert into public.assignments (case_id, pm_id, assignment_type, from_date, note) values
  ('ad333333-0000-4000-8000-000000000001', 'ad222222-0000-4000-8000-000000000001', 'current', '2026-03-11', 'First assignment');
insert into public.poc_updates (case_id, week_start, poc, source) values
  ('ad333333-0000-4000-8000-000000000001', '2026-03-14', 0.25, 'migration');

select pg_temp.ok(public.rows_to_csv(array['a', 'b'], '[{"a":"1","b":"x,y"},{"b":"say \"hi\"","a":null}]'::jsonb)
                  = E'a,b\n1,"x,y"\n,"say ""hi"""'
                  and public.rows_to_csv(array['a'], null) = 'a',
  'rows become CSV in the column order given, quoted where needed; no rows = the heading only');

set local role authenticated;
select pg_temp.act_as('ad111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.admin_backup_csv_raw('progress')$$, 'a PM cannot download the full copy');
select pg_temp.act_as('ad111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.admin_backup_csv_raw('case_extras')$$, 'a viewer cannot download the full copy');

select pg_temp.act_as('ad111111-0000-4000-8000-000000000001');
select pg_temp.refused($$select public.admin_backup_csv_raw('profiles')$$, 'only the listed tables can be asked for');
select pg_temp.ok((select public.admin_backup_csv_raw('progress')::text ~ E'\nGS-990300001,ZZF-81,2026-03-14,0\\.2500,'),
  'the progress history carries every entry with its case');
select pg_temp.ok((select public.admin_backup_csv_raw('assignments')::text like '%' || E'\nGS-990300001,ZZF-81,FC PM,current,2026-03-11,,false,First assignment' || '%'),
  'the assignments carry the PM, the dates and the note');
select pg_temp.ok((select public.admin_backup_csv_raw('case_extras')::text like '%GS-990300001,,,"A note with a comma, a ""quote"" and' || E'\n' || 'a second line",%'),
  'a note with commas, quotes and a line break stays one cell');
select pg_temp.ok((select public.admin_backup_csv_raw('people')::text like '%' || E'\nFC PM,FC Team,FC Leader,fc.leader@test.local,' || '%'),
  'PMs come with their team and its leader');
select public.set_unit_client('ad444444-0000-4000-8000-000000000001', 'FC Client', 'fc@client.test', 'Full copy test');
select pg_temp.ok((select public.admin_backup_csv_raw('unit_clients')::text like '%' || E'\nZZF-81,FC Client,fc@client.test' || '%')
                  and (select public.admin_backup_csv_raw('changes')::text like '%,Full copy test%'),
  'unit clients and the changes made by hand are in the copy');
select pg_temp.ok((
    select bool_and(length(public.admin_backup_csv_raw(t)::text) > 0)
    from unnest(array['unit_log', 'requests', 'holds', 'agreements']) t),
  'every other table answers, at least with its heading');

insert into public.contractor_invoices (month, finance_system, contractor, file_name, lines_read, lines,
                                        invoice_claimed, invoice_approved, revenue_approved, revenue_pm) values
  ('2026-11-01', 'GS', 'golf', 'FC invoice.xlsx', 3,
   '[{"tab":"AD","serial":"S-1","unit":"ZZF-81","works":"Pool, tiles","value":1000,"before":0.2,"month":0.3,"total":0.5,"claim":300,"approved":0.4},
     {"tab":"AD","serial":"S-2","unit":"ZZF-81","works":"Pergola","value":500,"before":0,"month":1,"total":1,"claim":500,"approved":null}]',
   800, 700, 350, 400);
select pg_temp.ok((select public.admin_backup_csv_raw('saved_invoices')::text
                     like '%' || E'\n2026-11-01,GS,golf,FC invoice.xlsx,3,2,800,700,350,400,' || '%'),
  'a saved invoice is in the copy with its totals and how many lines are kept');
select pg_temp.ok((select public.admin_backup_csv_raw('saved_invoice_lines')::text
                     like '%' || E'\n2026-11-01,GS,golf,AD,S-1,ZZF-81,"Pool, tiles",1000,0.2,0.3,0.5,300,0.4'
                              || E'\n2026-11-01,GS,golf,AD,S-2,ZZF-81,Pergola,500,0,1,1,500,' || '%'),
  'its lines follow in the order of the file; a line not changed has an empty approved total');
select pg_temp.act_as('ad111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.admin_backup_csv_raw('saved_invoices')$$, 'a PM cannot read the saved invoices through the copy');

rollback;
