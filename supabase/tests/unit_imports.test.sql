-- Unit source imports (0016, docs/SPEC.md → thing 16): who may import, what a
-- file changes, what it never touches, and the status rule. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/unit_imports.test.sql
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
create or replace function pg_temp.u(p_code text) returns public.units language sql as $$
  select * from public.units where unit_code = p_code
$$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('b9111111-0000-4000-8000-000000000001', 'unit-admin@test.local', '{"full_name":"Unit Admin"}'),
  ('b9111111-0000-4000-8000-000000000002', 'unit-pm@test.local', '{"full_name":"Unit PM"}'),
  ('b9111111-0000-4000-8000-000000000003', 'unit-viewer@test.local', '{"full_name":"Unit Viewer"}');
update public.profiles set role = 'admin' where id = 'b9111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager' where id = 'b9111111-0000-4000-8000-000000000002';

insert into public.units (unit_code, project, built_up_area, grace_period, contract_date, delivery_date,
                          sales_status, pm_status, cr_status, status, manually_edited_fields) values
  ('UT-01', 'Old Project', 100, 6, '2024-01-01', '2026-01-01', 'Contracted', null, null, 'Handover', '{}'),
  -- delivery date typed by an admin
  ('UT-02', 'Proj', 150, 6, '2024-02-01', '2026-06-30', 'Contracted', null, null, 'Handover', '{delivery_date}'),
  -- status typed by an admin
  ('UT-03', 'Proj', 90, 6, '2024-03-01', '2026-03-01', 'Contracted', null, null, 'Legal case', '{status}'),
  -- no area yet: the Inventory sheet fills it
  ('UT-04', 'Proj', null, 6, '2024-04-01', '2026-04-01', 'Contracted', null, null, 'Handover', '{}');

set local role authenticated;

-- ================= who
select pg_temp.act_as('b9111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.unit_import_begin('sales', 'All Sales.xlsx')$$, 'a PM cannot import unit files');
select pg_temp.act_as('b9111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.unit_import_begin('sales', 'All Sales.xlsx')$$, 'a viewer cannot import unit files');

-- ================= All Sales
select pg_temp.act_as('b9111111-0000-4000-8000-000000000001');
create temp table ids (source text, id uuid) on commit drop;
grant all on ids to authenticated;
insert into ids select 'sales', public.unit_import_begin('sales', 'All Sales.xlsx');
select public.unit_import_stage((select id from ids where source = 'sales'), $$[
  {"unit": " ut-01 ", "project": "New Project", "built_up_area": "100.0", "grace_period": "6.05",
   "contract_date": "2024-01-01", "delivery_date": "2026-09-30", "sales_status": "Contracted"},
  {"unit": "UT-02", "delivery_date": "2027-01-01", "built_up_area": "155"},
  {"unit": "UT-03", "contract_date": ""},
  {"unit": "UT-NEW", "project": "Fresh", "built_up_area": "200", "grace_period": "6",
   "contract_date": "2026-10-01", "delivery_date": "2028-10-01", "sales_status": "Contracted"}
]$$::jsonb);

select pg_temp.ok((select (p->>'units_added')::int = 1 and (p->>'values_changed')::int = 3
                          and (p->>'values_kept')::int = 1 and (p->>'units_changed')::int = 2
                   from (select public.unit_import_preview((select id from ids where source = 'sales')) p) x),
  'preview: 1 unit added, 3 values changed on 2 units, 1 value kept (typed by hand)');
select pg_temp.ok((pg_temp.u('UT-01')).project = 'Old Project', 'the preview changes nothing');

select public.unit_import_apply((select id from ids where source = 'sales'));
select pg_temp.ok((pg_temp.u('UT-01')).project = 'New Project' and (pg_temp.u('UT-01')).delivery_date = '2026-09-30',
  'changed values are written (matched ignoring spaces and letter case)');
select pg_temp.ok((pg_temp.u('UT-01')).built_up_area = 100 and (pg_temp.u('UT-01')).grace_period = 6,
  '100.0 equals 100 and 6.05 months rounds to 6: no change');
select pg_temp.ok((pg_temp.u('UT-02')).delivery_date = '2026-06-30' and (pg_temp.u('UT-02')).built_up_area = 155,
  'a date typed by an admin is never replaced; the rest of the unit is updated');
select pg_temp.ok((pg_temp.u('UT-03')).contract_date = '2024-03-01', 'a blank cell does not wipe a stored date');
select pg_temp.ok((pg_temp.u('UT-NEW')).project = 'Fresh' and (pg_temp.u('UT-NEW')).status = 'Handover',
  'a new unit from All Sales is added, its status worked out');
select pg_temp.ok((select count(*) = 3 from change_log where table_name = 'units' and note = 'Unit import: All Sales.xlsx'),
  'every changed value is in the change history');
select pg_temp.refused($$select public.unit_import_apply((select id from ids where source = 'sales'))$$,
  'an upload cannot be applied twice');

-- ================= handovers
insert into ids select 'ho', public.unit_import_begin('handovers', '2025 HOs.xlsx');
select public.unit_import_stage((select id from ids where source = 'ho'), $$[
  {"unit": "UT-01", "handover_notice_date": "2026-08-01", "handover_date": "2026-09-01", "cr_status": "Handover"},
  {"unit": "UT-03", "cr_status": "Snag List"},
  {"unit": "UT-GHOST", "handover_date": "2026-01-01", "cr_status": "Handover"}
]$$::jsonb);
select pg_temp.ok((select (p->>'units_unknown')::int = 1 and (p->>'units_added')::int = 0
                   from (select public.unit_import_preview((select id from ids where source = 'ho')) p) x),
  'a unit only in the handovers file is listed, not added');
select public.unit_import_apply((select id from ids where source = 'ho'));
select pg_temp.ok(not exists (select 1 from units where unit_code = 'UT-GHOST'), 'the unknown unit was not added');
select pg_temp.ok((pg_temp.u('UT-01')).handover_date = '2026-09-01', 'handover dates are written');
select pg_temp.ok((pg_temp.u('UT-03')).cr_status = 'Snag List' and (pg_temp.u('UT-03')).status = 'Legal case',
  'status typed by an admin stays, even when the CR status changes');

-- ================= readiness and the status rule
insert into ids select 'ready', public.unit_import_begin('readiness', 'Ready Units.xlsx');
select public.unit_import_stage((select id from ids where source = 'ready'), $$[
  {"unit": "UT-02", "readiness_date": "2026-05-01", "pm_status": "Ready on time"}
]$$::jsonb);
select public.unit_import_apply((select id from ids where source = 'ready'));
select pg_temp.ok((pg_temp.u('UT-02')).status = 'Ready on time', 'no CR status: the status is the PM status');
select pg_temp.ok((select count(*) = 1 from change_log where table_name = 'units' and field = 'status'
                   and record_id = (pg_temp.u('UT-02')).id), 'the status change is in the change history');

-- ================= the Inventory sheet (0084): adds units, fills only what is empty
insert into ids select 'inv', public.unit_import_begin('inventory', 'Inventory.xlsx');
select public.unit_import_stage((select id from ids where source = 'inv'), $$[
  {"unit":"UT-01","project":"Another Name","built_up_area":"999"},
  {"unit":"UT-04","project":"Another Name","built_up_area":"95"},
  {"unit":"UT-INV","project":"Unsold Project","built_up_area":"120","sales_status":"ignored"}
]$$::jsonb);
select pg_temp.ok((select (p->>'units_added')::int = 1 and (p->>'values_changed')::int = 1
                          and (p->>'units_unknown')::int = 0
                   from (select public.unit_import_preview((select id from ids where source = 'inv')) p) x),
  'the inventory preview: one unit to add, one empty value to fill, nothing replaced');
select public.unit_import_apply((select id from ids where source = 'inv'));
select pg_temp.ok((pg_temp.u('UT-01')).project = 'New Project' and (pg_temp.u('UT-01')).built_up_area = 100,
  'a unit that has its project and area keeps them');
select pg_temp.ok((pg_temp.u('UT-04')).built_up_area = 95 and (pg_temp.u('UT-04')).project = 'Proj',
  'an empty area is filled; the project it has stays');
select pg_temp.ok((pg_temp.u('UT-INV')).project = 'Unsold Project' and (pg_temp.u('UT-INV')).built_up_area = 120
                  and (pg_temp.u('UT-INV')).sales_status is null and (pg_temp.u('UT-INV')).status = 'No Status',
  'a unit being built that is not in the list is added, with no sales status');

-- ================= the weekly reminder reads the upload history
select pg_temp.ok((select (w->>'sales') is not null and (w->>'inventory') is not null
                          and (w->>'readiness') is not null and w ? 'gs_quotations' and w ? 're_agreements'
                   from (select public.weekly_update_status() w) x),
  'the admin reads when each weekly file was last uploaded');
select pg_temp.act_as('b9111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.weekly_update_status()$$, 'a PM does not read the upload history');
select pg_temp.act_as('b9111111-0000-4000-8000-000000000003');
select pg_temp.refused($$select public.weekly_update_status()$$, 'nor does a viewer');

-- ================= who reads the uploads
select pg_temp.act_as('b9111111-0000-4000-8000-000000000003');
select pg_temp.ok((select count(*) = 0 from unit_imports), 'a viewer does not see the uploads');
select pg_temp.ok((select count(*) = 0 from unit_import_rows), 'nor the rows uploaded');
select pg_temp.refused($$select * from public.unit_import_diff((select id from unit_imports limit 1))$$,
  'nobody calls the comparison directly');

rollback;
