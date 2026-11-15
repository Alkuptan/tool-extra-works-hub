-- 0026_bulk_edit_and_sheet_update
-- (1) The bulk-edit grid of All cases saves many changes at once, all or
--     nothing (docs/SPEC.md → Screens 2, plan 017).
-- (2) The planning sheet's latest figures are brought in by the server
--     script, with a preview (plan 017).
-- Additive only; no new table.

-- ---------------------------------------------------------------- bulk edit: many changes, one note, all or nothing
-- p = { changes: [{case_id, field, value}], assignments: [{case_id, pm_id}],
--       new_cases: [{...admin_create_case fields, pm_id?}] }
-- Every change goes through the same functions as a single edit
-- (admin_update_case_field, assign_case, admin_create_case), so the same rules
-- and the same history apply. One refusal undoes the whole save and names the
-- case it stopped on.
create or replace function public.admin_bulk_save(p jsonb, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r jsonb;
  v_ref text;
  v_id uuid;
  v_changed integer := 0;
  v_assigned integer := 0;
  v_added integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can edit cases in bulk.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required for these changes.' using errcode = '23514';
  end if;
  if coalesce(jsonb_array_length(p -> 'changes'), 0) > 1000
     or coalesce(jsonb_array_length(p -> 'assignments'), 0) > 500
     or coalesce(jsonb_array_length(p -> 'new_cases'), 0) > 100 then
    raise exception 'Too many changes in one save. Save in smaller batches.' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(coalesce(p -> 'changes', '[]')) loop
    select case_ref into v_ref from cases where id = (r ->> 'case_id')::uuid;
    begin
      perform public.admin_update_case_field((r ->> 'case_id')::uuid, r ->> 'field', r ->> 'value', p_note);
    exception when others then
      raise exception '% (%): %', coalesce(v_ref, 'case'), r ->> 'field', sqlerrm using errcode = '23514';
    end;
    v_changed := v_changed + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p -> 'assignments', '[]')) loop
    select case_ref into v_ref from cases where id = (r ->> 'case_id')::uuid;
    begin
      perform public.assign_case((r ->> 'case_id')::uuid, (r ->> 'pm_id')::uuid, false, p_note);
    exception when others then
      raise exception '% (assign): %', coalesce(v_ref, 'case'), sqlerrm using errcode = '23514';
    end;
    v_assigned := v_assigned + 1;
  end loop;

  for r in select * from jsonb_array_elements(coalesce(p -> 'new_cases', '[]')) loop
    begin
      v_id := public.admin_create_case(r, p_note);
      if nullif(r ->> 'pm_id', '') is not null then
        perform public.assign_case(v_id, (r ->> 'pm_id')::uuid, false, p_note);
      end if;
    exception when others then
      raise exception 'New case for unit %: %', coalesce(nullif(btrim(r ->> 'unit_code'), ''), '(no unit)'), sqlerrm
        using errcode = '23514';
    end;
    v_added := v_added + 1;
  end loop;

  return jsonb_build_object('changed', v_changed, 'assigned', v_assigned, 'added', v_added);
end
$$;
revoke execute on function public.admin_bulk_save(jsonb, text) from public, anon;
grant execute on function public.admin_bulk_save(jsonb, text) to authenticated;

-- ---------------------------------------------------------------- the planning sheet's latest figures
-- Server script only (scripts/load-sheet-update.ts), like the initial load.
-- p_rows: [{invoice_id, pm_name?, poc?, fields: {<column>: <text>}}], Gouna
-- Services cases by invoice number. Rules:
--   * a blank in the sheet never wipes a stored value;
--   * progress only goes up (a lower figure is reported, not applied);
--   * a PM is set only on a case nobody holds;
--   * Hold is never entered or left here (that needs a request);
--   * every change is written to the change history with the note.
-- p_apply = false reports what would change and writes nothing.
create or replace function public.apply_sheet_update(p_rows jsonb, p_note text, p_apply boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r jsonb;
  f record;
  v_case cases%rowtype;
  v_old text;
  v_new text;
  v_type text;
  v_last numeric;
  v_poc numeric;
  v_pm uuid;
  v_changes jsonb := '[]';
  v_skipped jsonb := '[]';
  v_fields constant text[] := array[
    'stream', 'scope_of_work', 'zone', 'invoice_paid_on', 'actual_start', 'actual_finish',
    'contractual_duration_days', 'duration_days', 'handover_email_status', 'status'];
begin
  perform public.assert_service_caller();
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    select * into v_case from cases
    where finance_system = 'GS' and invoice_id = nullif(r ->> 'invoice_id', '')::bigint
    for update;
    if not found then
      v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why', 'not in the register');
      continue;
    end if;

    for f in select key, nullif(btrim(value), '') as value from jsonb_each_text(coalesce(r -> 'fields', '{}')) loop
      if f.value is null or not (f.key = any (v_fields)) then continue; end if;
      execute format('select %I::text from cases where id = $1', f.key) into v_old using v_case.id;
      select format_type(a.atttypid, a.atttypmod) into v_type
      from pg_attribute a where a.attrelid = 'public.cases'::regclass and a.attname = f.key;
      execute format('select ($1::%s)::text', v_type) into v_new using f.value;
      if v_old is not distinct from v_new then continue; end if;
      if f.key = 'status' and (v_old = 'hold' or v_new = 'hold' or v_case.category = 'fees') then
        v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why',
          'status ' || v_old || ' -> ' || v_new || ' is not changed from the sheet');
        continue;
      end if;
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', f.key, 'old', v_old, 'new', v_new);
      if p_apply then
        execute format('update cases set %I = $1::%s where id = $2', f.key, v_type) using f.value, v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note)
        values ('cases', v_case.id, f.key, v_old, v_new, btrim(p_note));
      end if;
    end loop;

    -- progress: only upwards, on works cases that are not closed
    v_poc := round(nullif(r ->> 'poc', '')::numeric, 4);
    if v_poc is not null and v_case.category = 'works' then
      select poc into v_last from poc_updates where case_id = v_case.id order by entered_at desc limit 1;
      if v_poc > coalesce(v_last, 0) and v_poc <= 1 then
        v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'progress',
                                                     'old', v_last::text, 'new', v_poc::text);
        if p_apply then
          insert into poc_updates (case_id, week_start, poc, reason, source)
          values (v_case.id, public.week_start_of(public.schedule_today()), v_poc, btrim(p_note), 'migration');
        end if;
      elsif v_last is not null and v_poc < v_last then
        v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why',
          'progress in the sheet (' || v_poc || ') is below the tool''s (' || v_last || ')');
      end if;
    end if;

    -- PM: only where nobody holds the case
    if nullif(btrim(coalesce(r ->> 'pm_name', '')), '') is not null
       and not exists (select 1 from assignments a where a.case_id = v_case.id and a.to_date is null
                       and a.assignment_type in ('current', 'shared')) then
      select pm.id into v_pm from project_managers pm
      where lower(pm.name) = lower(btrim(r ->> 'pm_name'))
         or lower(btrim(r ->> 'pm_name')) = any (select lower(v) from unnest(pm.name_variants) v)
      order by pm.is_active desc limit 1;
      if v_pm is null then
        v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why',
          'PM "' || btrim(r ->> 'pm_name') || '" is not in the PM list');
      else
        v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'pm', 'old', null,
                                                     'new', btrim(r ->> 'pm_name'));
        if p_apply then
          insert into assignments (case_id, pm_id, assignment_type, from_date, note)
          values (v_case.id, v_pm, 'current', public.schedule_today(), btrim(p_note));
          update cases set status = 'not_started' where id = v_case.id and status = 'unassigned';
        end if;
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', p_apply, 'changes', v_changes, 'skipped', v_skipped);
end
$$;
revoke execute on function public.apply_sheet_update(jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.apply_sheet_update(jsonb, text, boolean) to service_role;
