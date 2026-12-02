-- 0033_old_sheet_fill
-- Filling the register from OLD planning workbooks (2024, 2025). Unlike the
-- live sheet update (0026 / 0032), old data never competes with what the
-- tool already holds:
--   * a field is filled only where the tool's value is empty;
--   * a status is taken only when the sheet closes the case (completed,
--     cancelled, void) and the tool still has it open; Hold and Fees are
--     left alone;
--   * progress is recorded only on a works case that has no progress at all,
--     and it is DATED IN THE PAST (the row's own date, normally its actual
--     finish or the sheet's date), so it never counts as this month's work;
--   * a PM is set only on a case that never had one, dated the same way and
--     marked as inferred.
-- Every change is in the change history. Service key only.
-- docs/SPEC.md → "Old planning sheets", plan 023.

create or replace function public.apply_old_sheet(p_system text, p_rows jsonb, p_note text, p_apply boolean)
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
  v_poc numeric;
  v_pm uuid;
  v_as_of date;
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
    v_as_of := nullif(r ->> 'as_of', '')::date;
    if v_as_of is null or v_as_of >= public.schedule_today() then
      raise exception 'Each old row needs a date in the past (invoice %).', r ->> 'invoice_id' using errcode = '23514';
    end if;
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
      if f.key = 'status' then
        -- only a sheet that closes a case the tool still has open
        if f.value not in ('completed', 'cancelled', 'void')
           or v_old not in ('unassigned', 'not_started', 'in_progress')
           or v_case.category = 'fees' then
          continue;
        end if;
      elsif nullif(btrim(v_old), '') is not null then
        continue; -- the tool has a value: old data does not replace it
      end if;
      select format_type(a.atttypid, a.atttypmod) into v_type
      from pg_attribute a where a.attrelid = 'public.cases'::regclass and a.attname = f.key;
      execute format('select ($1::%s)::text', v_type) into v_new using f.value;
      if v_old is not distinct from v_new then continue; end if;
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', f.key, 'old', v_old, 'new', v_new);
      if p_apply then
        execute format('update cases set %I = $1::%s where id = $2', f.key, v_type) using f.value, v_case.id;
        insert into change_log (table_name, record_id, field, old_value, new_value, note)
        values ('cases', v_case.id, f.key, v_old, v_new, btrim(p_note));
      end if;
    end loop;

    -- progress: only where the tool has none, dated in the past
    v_poc := round(nullif(r ->> 'poc', '')::numeric, 4);
    if v_poc is not null and v_poc > 0 and v_poc <= 1 and v_case.category = 'works'
       and not exists (select 1 from poc_updates p where p.case_id = v_case.id) then
      v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'field', 'progress',
                                                   'old', null, 'new', v_poc::text || ' as of ' || v_as_of::text);
      if p_apply then
        insert into poc_updates (case_id, week_start, poc, reason, source, entered_at)
        values (v_case.id, public.week_start_of(v_as_of), v_poc, btrim(p_note), 'migration',
                (v_as_of::timestamp + interval '12 hours') at time zone 'Africa/Cairo');
      end if;
    end if;

    -- PM: only on a case that never had one
    if nullif(btrim(coalesce(r ->> 'pm_name', '')), '') is not null
       and not exists (select 1 from assignments a where a.case_id = v_case.id) then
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
          insert into assignments (case_id, pm_id, assignment_type, from_date, inferred, note)
          values (v_case.id, v_pm, 'current', v_as_of, true, btrim(p_note));
          update cases set status = 'not_started' where id = v_case.id and status = 'unassigned';
        end if;
      end if;
    end if;
  end loop;

  return jsonb_build_object('applied', p_apply, 'changes', v_changes, 'skipped', v_skipped);
end
$$;
revoke execute on function public.apply_old_sheet(text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.apply_old_sheet(text, jsonb, text, boolean) to service_role;
