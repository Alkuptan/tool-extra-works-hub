-- Roadmap item 8: unit source imports (docs/SPEC.md → thing 16, plan 009).
--
-- The admin uploads one of the three workbooks behind the "RE Status" table.
-- The browser reads it (src/features/units/parse.ts) and sends the rows in
-- chunks to unit_import_stage(); unit_import_preview() shows what would
-- change; unit_import_apply() writes it. Rules:
--   * a value an admin typed (units.manually_edited_fields) is never replaced;
--   * a blank never wipes a stored value (the browser leaves blanks out);
--   * new units come only from All Sales; other files' unknown units are listed;
--   * status is worked out again as the workbook does, unless typed by hand.

-- ---------------------------------------------------------------- uploads
create table public.unit_imports (
  id uuid primary key default gen_random_uuid(),
  source text not null check (source in ('sales', 'handovers', 'readiness')),
  file_name text not null,
  uploaded_by uuid references public.profiles (id) default auth.uid(),
  uploaded_at timestamptz not null default now(),
  applied_at timestamptz,
  rows_in_file integer not null default 0,
  units_added integer not null default 0,
  units_changed integer not null default 0,
  values_changed integer not null default 0,
  values_kept integer not null default 0,
  units_unknown integer not null default 0
);
alter table public.unit_imports enable row level security;
create policy unit_imports_select on public.unit_imports
  for select using ((select public.is_admin()));

-- One row per unit in the file, as the browser read it: { field: text }.
create table public.unit_import_rows (
  import_id uuid not null references public.unit_imports (id),
  unit_key text not null,
  unit_code text not null,
  data jsonb not null,
  primary key (import_id, unit_key)
);
alter table public.unit_import_rows enable row level security;
create policy unit_import_rows_select on public.unit_import_rows
  for select using ((select public.is_admin()));

create index units_unit_key on public.units (lower(btrim(unit_code)));

-- ---------------------------------------------------------------- the status rule
-- As the workbook's Status column: CR status, else PM status, else "Handover"
-- for a contracted unit, else "No Status".
create or replace function public.unit_status(p_cr text, p_pm text, p_sales text)
returns text language sql immutable as $$
  select coalesce(nullif(btrim(p_cr), ''), nullif(btrim(p_pm), ''),
                  case when btrim(p_sales) ilike 'contracted' then 'Handover' else 'No Status' end)
$$;

-- Which fields each file fills, and their types.
create or replace function public.unit_source_fields(p_source text)
returns table (field text, kind text) language sql immutable as $$
  select f.field, f.kind from (values
    ('sales', 'project', 'text'), ('sales', 'built_up_area', 'numeric'),
    ('sales', 'grace_period', 'integer'), ('sales', 'contract_date', 'date'),
    ('sales', 'delivery_date', 'date'), ('sales', 'sales_status', 'text'),
    ('handovers', 'handover_notice_date', 'date'), ('handovers', 'handover_date', 'date'),
    ('handovers', 'cr_status', 'text'),
    ('readiness', 'readiness_date', 'date'), ('readiness', 'snag_start_date', 'date'),
    ('readiness', 'pm_status', 'text')
  ) as f(source, field, kind)
  where f.source = p_source
$$;

-- ---------------------------------------------------------------- begin / stage
create or replace function public.unit_import_begin(p_source text, p_file_name text)
returns uuid
language plpgsql security definer
set search_path = public
as $$
declare v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import unit files.' using errcode = '42501';
  end if;
  if p_source not in ('sales', 'handovers', 'readiness') then
    raise exception 'Unknown unit file.' using errcode = '23514';
  end if;
  insert into unit_imports (source, file_name) values (p_source, btrim(p_file_name))
  returning id into v_id;
  return v_id;
end
$$;
revoke execute on function public.unit_import_begin(text, text) from public, anon;
grant execute on function public.unit_import_begin(text, text) to authenticated;

-- p_rows: [{ "unit": "TU1-25", "contract_date": "2026-09-30", ... }]. A unit
-- seen twice keeps the later row (the browser already picks the right one).
create or replace function public.unit_import_stage(p_import_id uuid, p_rows jsonb)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_import unit_imports%rowtype;
  v_count integer;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import unit files.' using errcode = '42501';
  end if;
  select * into v_import from unit_imports where id = p_import_id;
  if not found then raise exception 'Upload not found.' using errcode = 'P0002'; end if;
  if v_import.applied_at is not null then
    raise exception 'This upload was already applied.' using errcode = '23514';
  end if;
  insert into unit_import_rows (import_id, unit_key, unit_code, data)
  select distinct on (lower(btrim(r->>'unit')))
         p_import_id, lower(btrim(r->>'unit')), btrim(r->>'unit'),
         (select coalesce(jsonb_object_agg(f.field, btrim(r->>f.field)), '{}'::jsonb)
          from public.unit_source_fields(v_import.source) f
          where nullif(btrim(r->>f.field), '') is not null)
  from jsonb_array_elements(p_rows) with ordinality as x(r, n)
  where nullif(btrim(r->>'unit'), '') is not null
  order by lower(btrim(r->>'unit')), n desc
  on conflict (import_id, unit_key) do update set unit_code = excluded.unit_code, data = excluded.data;
  get diagnostics v_count = row_count;
  return v_count;
end
$$;
revoke execute on function public.unit_import_stage(uuid, jsonb) from public, anon;
grant execute on function public.unit_import_stage(uuid, jsonb) to authenticated;

-- ---------------------------------------------------------------- the comparison
-- Every value in the upload compared with the unit list. kind:
--   change  — will be written;  kept — differs, but an admin typed the value;
--   new     — a unit not in the list (All Sales adds it);
--   unknown — a unit not in the list, named by another file (not added).
create type public.unit_diff_row as (
  unit_id uuid, unit_code text, field text, old_value text, new_value text, kind text
);

create or replace function public.unit_import_diff(p_import_id uuid)
returns setof public.unit_diff_row
language sql stable security definer
set search_path = public
as $$
  with imp as (select * from unit_imports where id = p_import_id),
  r as (
    select ir.*, u.id as uid, u.manually_edited_fields, to_jsonb(u) as cur
    from unit_import_rows ir
    left join units u on lower(btrim(u.unit_code)) = ir.unit_key
    where ir.import_id = p_import_id
  )
  select r.uid, r.unit_code, f.field, r.cur->>f.field,
         case when f.kind = 'integer' then round((r.data->>f.field)::numeric)::integer::text
              else r.data->>f.field end,
         case when r.uid is null then (case when imp.source = 'sales' then 'new' else 'unknown' end)
              when f.field = any (r.manually_edited_fields) then 'kept'
              else 'change' end
  from r cross join imp
  cross join lateral public.unit_source_fields(imp.source) f
  where r.data ? f.field
    and (r.uid is null or case f.kind
          when 'date' then (r.cur->>f.field)::date is distinct from (r.data->>f.field)::date
          when 'numeric' then (r.cur->>f.field)::numeric is distinct from (r.data->>f.field)::numeric
          when 'integer' then (r.cur->>f.field)::integer is distinct from round((r.data->>f.field)::numeric)::integer
          else r.cur->>f.field is distinct from r.data->>f.field end)
$$;
revoke execute on function public.unit_import_diff(uuid) from public, anon, authenticated;

-- What the admin sees before confirming. At most 300 changes and 300 unknown
-- units are listed; the counts are complete.
create or replace function public.unit_import_preview(p_import_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v jsonb;
  v_diff public.unit_diff_row[];
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import unit files.' using errcode = '42501';
  end if;
  if not exists (select 1 from unit_imports where id = p_import_id) then
    raise exception 'Upload not found.' using errcode = 'P0002';
  end if;
  select coalesce(array_agg(d), '{}') into v_diff from public.unit_import_diff(p_import_id) d;
  select jsonb_build_object(
    'rows', (select count(*) from unit_import_rows where import_id = p_import_id),
    'units_added', (select count(distinct unit_code) from unnest(v_diff) where kind = 'new'),
    'units_changed', (select count(distinct unit_id) from unnest(v_diff) where kind = 'change'),
    'values_changed', (select count(*) from unnest(v_diff) where kind = 'change'),
    'values_kept', (select count(*) from unnest(v_diff) where kind = 'kept'),
    'units_unknown', (select count(distinct unit_code) from unnest(v_diff) where kind = 'unknown'),
    'changes', coalesce((select jsonb_agg(jsonb_build_object('unit', d.unit_code, 'field', d.field,
                                 'old', d.old_value, 'new', d.new_value, 'kept', d.kind = 'kept')
                                 order by d.unit_code, d.field)
                         from (select * from unnest(v_diff) where kind in ('change', 'kept')
                               order by 2, 3 limit 300) d), '[]'::jsonb),
    'added', coalesce((select jsonb_agg(u order by u)
                       from (select distinct unit_code u from unnest(v_diff) where kind = 'new'
                             order by 1 limit 300) a), '[]'::jsonb),
    'unknown', coalesce((select jsonb_agg(u order by u)
                         from (select distinct unit_code u from unnest(v_diff) where kind = 'unknown'
                               order by 1 limit 300) a), '[]'::jsonb)
  ) into v;
  return v;
end
$$;
revoke execute on function public.unit_import_preview(uuid) from public, anon;
grant execute on function public.unit_import_preview(uuid) to authenticated;

-- ---------------------------------------------------------------- apply
create or replace function public.unit_import_apply(p_import_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_import unit_imports%rowtype;
  v_note text;
  v_field record;
  v_added integer;
  v_units integer;
  v_values integer;
  v_kept integer;
  v_unknown integer;
  v_diff public.unit_diff_row[];
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import unit files.' using errcode = '42501';
  end if;
  select * into v_import from unit_imports where id = p_import_id for update;
  if not found then raise exception 'Upload not found.' using errcode = 'P0002'; end if;
  if v_import.applied_at is not null then
    raise exception 'This upload was already applied.' using errcode = '23514';
  end if;
  v_note := 'Unit import: ' || v_import.file_name;

  select coalesce(array_agg(d), '{}') into v_diff from public.unit_import_diff(p_import_id) d;

  select count(distinct unit_code) filter (where kind = 'new'),
         count(distinct unit_id) filter (where kind = 'change'),
         count(*) filter (where kind = 'change'),
         count(*) filter (where kind = 'kept'),
         count(distinct unit_code) filter (where kind = 'unknown')
    into v_added, v_units, v_values, v_kept, v_unknown
  from unnest(v_diff);

  -- New units (All Sales only).
  insert into units (unit_code, project, built_up_area, grace_period, contract_date, delivery_date, sales_status, status)
  select ir.unit_code, ir.data->>'project', (ir.data->>'built_up_area')::numeric,
         round((ir.data->>'grace_period')::numeric)::integer,
         (ir.data->>'contract_date')::date, (ir.data->>'delivery_date')::date, ir.data->>'sales_status',
         public.unit_status(null, null, ir.data->>'sales_status')
  from unit_import_rows ir
  where ir.import_id = p_import_id
    and ir.unit_key in (select lower(btrim(d.unit_code)) from unnest(v_diff) d where d.kind = 'new')
  on conflict (unit_code) do nothing;

  -- Changed values, one field at a time.
  for v_field in select * from public.unit_source_fields(v_import.source) loop
    execute format(
      'update units u set %1$I = d.new_value::%2$s
       from unnest($1) d where d.unit_id = u.id and d.field = %1$L and d.kind = ''change''',
      v_field.field, v_field.kind) using v_diff;
  end loop;

  insert into change_log (table_name, record_id, field, old_value, new_value, note, changed_by)
  select 'units', d.unit_id, d.field, d.old_value, d.new_value, v_note, auth.uid()
  from unnest(v_diff) d where d.kind = 'change';

  -- Status, as the workbook works it out, for the units this file touched.
  with s as (
    select u.id, u.status as old_status,
           public.unit_status(u.cr_status, u.pm_status, u.sales_status) as new_status
    from units u
    where lower(btrim(u.unit_code)) in (select unit_key from unit_import_rows where import_id = p_import_id)
      and not ('status' = any (u.manually_edited_fields))
  ), upd as (
    update units u set status = s.new_status
    from s where s.id = u.id and s.old_status is distinct from s.new_status
    returning u.id, s.old_status, s.new_status
  )
  insert into change_log (table_name, record_id, field, old_value, new_value, note, changed_by)
  select 'units', upd.id, 'status', upd.old_status, upd.new_status, v_note, auth.uid() from upd;

  update unit_imports set
    applied_at = now(),
    rows_in_file = (select count(*) from unit_import_rows where import_id = p_import_id),
    units_added = v_added, units_changed = v_units, values_changed = v_values,
    values_kept = v_kept, units_unknown = v_unknown
  where id = p_import_id;

  return jsonb_build_object('units_added', v_added, 'units_changed', v_units,
                            'values_changed', v_values, 'values_kept', v_kept,
                            'units_unknown', v_unknown);
end
$$;
revoke execute on function public.unit_import_apply(uuid) from public, anon;
grant execute on function public.unit_import_apply(uuid) to authenticated;
