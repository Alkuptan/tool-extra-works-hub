-- 0032_sheet_update_both_systems
-- The planning-sheet update (0026 apply_sheet_update) only knew the After
-- Delivery workbook, whose invoices are Gouna Services'. The Before Delivery
-- workbook lists OD Real Estate invoices, so the same rules now take the
-- finance system as an argument. Nothing else changes: a blank never wipes a
-- value, progress only goes up, a PM is set only on a case nobody holds, Hold
-- is never entered or left, every change is in the change history.
-- Service key only, as before.

create or replace function public.apply_sheet_update_for(p_system text, p_rows jsonb, p_note text, p_apply boolean)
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
revoke execute on function public.apply_sheet_update_for(text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.apply_sheet_update_for(text, jsonb, text, boolean) to service_role;

-- the old name keeps working, for Gouna Services
create or replace function public.apply_sheet_update(p_rows jsonb, p_note text, p_apply boolean)
returns jsonb
language sql security definer
set search_path = public
as $$
  select public.apply_sheet_update_for('GS', p_rows, p_note, p_apply)
$$;
