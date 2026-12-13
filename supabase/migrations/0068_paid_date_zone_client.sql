-- Plan 062 step 1 (owner, 2026-12-13): "the invoice date is the invoice paid
-- on, and the sector is the zone", and the client's name comes from the
-- planning sheet where the register has none.
--
-- 1. A case with no paid date takes its invoice date; a case with no zone
--    takes its sector, else the zone of the unit's other cases. Kept by a
--    trigger that runs before `cases_stream_default` (triggers run in name
--    order), so the stream (After / Before Delivery) follows in the same
--    save. Historic records are left as they are.
-- 2. The cases already in the register are filled once, each change noted in
--    the change history.
-- 3. `fill_client_from_sheet`: the planning sheet's client name / email, only
--    where the case has none (script only).

create or replace function public.case_fill_from_invoice()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.record_class = 'historic' then return new; end if;
  if new.invoice_paid_on is null and new.invoice_date is not null then
    new.invoice_paid_on := new.invoice_date;
  end if;
  if nullif(btrim(coalesce(new.zone, '')), '') is null then
    if nullif(btrim(coalesce(new.sector, '')), '') is not null then
      new.zone := btrim(new.sector);
    elsif new.unit_code is not null then
      new.zone := (
        select c.zone from cases c
        where c.unit_code = new.unit_code and c.id <> new.id
          and nullif(btrim(coalesce(c.zone, '')), '') is not null
        order by c.created_at desc
        limit 1);
    end if;
  end if;
  return new;
end
$$;

-- only when one of the columns the rule reads is written: a progress figure or
-- a note saved on a case does not run it
create trigger cases_fill_from_invoice
  before insert or update of invoice_date, invoice_paid_on, sector, zone, unit_code, record_class
  on public.cases
  for each row execute function public.case_fill_from_invoice();

-- ---------------------------------------------------------------- fill once
do $$
declare
  v_note constant text := 'Filled by rule: paid date = invoice date, zone = sector (plan 062)';
begin
  -- paid date
  with done as (
    update cases c set invoice_paid_on = c.invoice_date
    where c.invoice_paid_on is null and c.invoice_date is not null
      and c.record_class <> 'historic'
    returning c.id, c.case_ref, c.invoice_paid_on)
  insert into change_log (table_name, record_id, field, old_value, new_value, note, record_label)
  select 'cases', d.id, 'invoice_paid_on', null, d.invoice_paid_on::text, v_note, d.case_ref from done d;

  -- zone: the sector, else the unit's other cases (the trigger works it out)
  with before_ as (
    select c.id from cases c
    where nullif(btrim(coalesce(c.zone, '')), '') is null and c.record_class <> 'historic'
      and (nullif(btrim(coalesce(c.sector, '')), '') is not null or c.unit_code is not null)),
  done as (
    update cases c set zone = null
    from before_ b where c.id = b.id
    returning c.id, c.case_ref, c.zone)
  insert into change_log (table_name, record_id, field, old_value, new_value, note, record_label)
  select 'cases', d.id, 'zone', null, d.zone, v_note, d.case_ref from done d where d.zone is not null;

  -- stream: what the dates say, where there is none (as 0039 did)
  with done as (
    update cases c set stream = public.stream_by_dates(c.invoice_paid_on, c.unit_code)
    where c.stream is null and c.category = 'works' and c.record_class <> 'historic'
      and public.stream_by_dates(c.invoice_paid_on, c.unit_code) is not null
    returning c.id, c.case_ref, c.stream)
  insert into change_log (table_name, record_id, field, old_value, new_value, note, record_label)
  select 'cases', d.id, 'stream', null, d.stream::text, v_note, d.case_ref from done d;
end
$$;

-- ------------------------------------------------- client from the sheet
-- Rows: [{ invoice_id, client_name, client_email }]. Fills a case's client
-- name / email only where it has none; a unit's client set on Units still
-- wins everywhere (cases_take_unit_client). Report only unless p_apply.
create or replace function public.fill_client_from_sheet(
  p_system text, p_rows jsonb, p_note text, p_apply boolean)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  r jsonb;
  v_case cases%rowtype;
  v_name text;
  v_email text;
  v_changes jsonb := '[]';
begin
  perform public.assert_service_caller();
  if p_system is null or p_system not in ('GS', 'RE') then
    raise exception 'Unknown finance system.' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    select * into v_case from cases
    where finance_system = p_system and invoice_id = nullif(r ->> 'invoice_id', '')::bigint
    for update;
    if not found then continue; end if;
    v_name := nullif(btrim(coalesce(r ->> 'client_name', '')), '');
    v_email := nullif(btrim(coalesce(r ->> 'client_email', '')), '');

    if v_name is not null and nullif(btrim(coalesce(v_case.client_name, '')), '') is null then
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'client_name');
      if p_apply then
        update cases set client_name = v_name where id = v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note, record_label)
        values ('cases', v_case.id, 'client_name', null, v_name, btrim(p_note), v_case.case_ref);
      end if;
    end if;
    if v_email is not null and position('@' in v_email) > 1
       and nullif(btrim(coalesce(v_case.client_email, '')), '') is null then
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'client_email');
      if p_apply then
        update cases set client_email = v_email where id = v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note, record_label)
        values ('cases', v_case.id, 'client_email', null, v_email, btrim(p_note), v_case.case_ref);
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', p_apply, 'changes', v_changes);
end
$$;

revoke all on function public.fill_client_from_sheet(text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.fill_client_from_sheet(text, jsonb, text, boolean) to service_role;
