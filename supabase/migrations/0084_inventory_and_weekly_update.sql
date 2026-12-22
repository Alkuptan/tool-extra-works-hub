-- 1. The Inventory Compiled Sheet as a fourth unit source file (0016): it
--    lists the units being built, sold or not. It adds a unit the list does not
--    have yet and fills a project / built-up area that is still empty; it never
--    replaces a value (All Sales stays the source of a sold unit's figures), so
--    the order of the weekly uploads does not matter.
-- 2. weekly_update_status(): when each of the week's files was last uploaded,
--    for the admin's reminder on Due actions. It reads the two upload
--    histories; nothing new is stored.

alter table public.unit_imports
  drop constraint unit_imports_source_check,
  add constraint unit_imports_source_check
    check (source in ('sales', 'handovers', 'readiness', 'inventory'));

create or replace function public.unit_source_fields(p_source text)
returns table (field text, kind text) language sql immutable as $$
  select f.field, f.kind from (values
    ('sales', 'project', 'text'), ('sales', 'built_up_area', 'numeric'),
    ('sales', 'grace_period', 'integer'), ('sales', 'contract_date', 'date'),
    ('sales', 'delivery_date', 'date'), ('sales', 'sales_status', 'text'),
    ('handovers', 'handover_notice_date', 'date'), ('handovers', 'handover_date', 'date'),
    ('handovers', 'cr_status', 'text'),
    ('readiness', 'readiness_date', 'date'), ('readiness', 'snag_start_date', 'date'),
    ('readiness', 'pm_status', 'text'),
    ('inventory', 'project', 'text'), ('inventory', 'built_up_area', 'numeric')
  ) as f(source, field, kind)
  where f.source = p_source
$$;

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
  if p_source not in ('sales', 'handovers', 'readiness', 'inventory') then
    raise exception 'Unknown unit file.' using errcode = '23514';
  end if;
  insert into unit_imports (source, file_name) values (p_source, btrim(p_file_name))
  returning id into v_id;
  return v_id;
end
$$;
revoke execute on function public.unit_import_begin(text, text) from public, anon;
grant execute on function public.unit_import_begin(text, text) to authenticated;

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
         case when r.uid is null then (case when imp.source in ('sales', 'inventory') then 'new' else 'unknown' end)
              when f.field = any (r.manually_edited_fields) then 'kept'
              else 'change' end
  from r cross join imp
  cross join lateral public.unit_source_fields(imp.source) f
  where r.data ? f.field
    -- the inventory sheet only fills what a unit does not have yet
    and (imp.source <> 'inventory' or r.uid is null or r.cur->>f.field is null)
    and (r.uid is null or case f.kind
          when 'date' then (r.cur->>f.field)::date is distinct from (r.data->>f.field)::date
          when 'numeric' then (r.cur->>f.field)::numeric is distinct from (r.data->>f.field)::numeric
          when 'integer' then (r.cur->>f.field)::integer is distinct from round((r.data->>f.field)::numeric)::integer
          else r.cur->>f.field is distinct from r.data->>f.field end)
$$;
revoke execute on function public.unit_import_diff(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------- the weekly reminder
create or replace function public.weekly_update_status()
returns jsonb
language plpgsql stable security definer
set search_path = public
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin reads the upload history.' using errcode = '42501';
  end if;
  return jsonb_build_object(
    'sales', (select max(applied_at) from unit_imports where source = 'sales'),
    'inventory', (select max(applied_at) from unit_imports where source = 'inventory'),
    'readiness', (select max(applied_at) from unit_imports where source = 'readiness'),
    'gs_quotations', (select max(finished_at) from import_batches
                      where finance_system = 'GS' and report_type in ('invoice_summary', 'invoice_detail')),
    'gs_agreements', (select max(finished_at) from import_batches
                      where finance_system = 'GS' and report_type = 'agreement'),
    're_quotations', (select max(finished_at) from import_batches
                      where finance_system = 'RE' and report_type in ('invoice_summary', 'invoice_detail')),
    're_agreements', (select max(finished_at) from import_batches
                      where finance_system = 'RE' and report_type = 'agreement'));
end
$$;
revoke execute on function public.weekly_update_status() from public, anon;
grant execute on function public.weekly_update_status() to authenticated;
