-- 0034_sheet_pm_reassign
-- The planning-sheet update sets a PM only where nobody holds the case. When
-- the owner asks for it, this brings the PMs of OPEN cases in line with the
-- sheet, the same way the Assign dialog does:
--   * one name in the sheet: the case is handed over to that PM; whoever held
--     it stays on the case history as previous;
--   * two names ("A / B"): both hold it as shared; anyone else holding it is
--     moved to previous.
-- Closed cases, legacy cases and fees are never touched; a name that is not
-- in the PM list changes nothing on its case and is reported. Every hand-over
-- is in the change history. Service key only.
create or replace function public.reassign_from_sheet(p_system text, p_rows jsonb, p_note text, p_apply boolean)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  r jsonb;
  v_case cases%rowtype;
  v_name text;
  v_pm uuid;
  v_want uuid[];
  v_have uuid[];
  v_old text;
  v_new text;
  v_shared boolean;
  v_unknown text;
  v_changes jsonb := '[]';
  v_skipped jsonb := '[]';
begin
  perform public.assert_service_caller();
  if p_system is null or p_system not in ('GS', 'RE') then
    raise exception 'Unknown finance system.' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;

  for r in select * from jsonb_array_elements(p_rows) loop
    if jsonb_array_length(coalesce(r -> 'pm_names', '[]')) = 0 then continue; end if;
    select * into v_case from cases
    where finance_system = p_system and invoice_id = nullif(r ->> 'invoice_id', '')::bigint
    for update;
    if not found then continue; end if;
    if v_case.category <> 'works' or v_case.is_legacy
       or v_case.status not in ('unassigned', 'not_started', 'in_progress', 'hold') then
      continue;
    end if;

    v_want := '{}';
    v_unknown := null;
    for v_name in select btrim(value) from jsonb_array_elements_text(r -> 'pm_names') loop
      if v_name = '' then continue; end if;
      select pm.id into v_pm from project_managers pm
      where lower(pm.name) = lower(v_name)
         or lower(v_name) = any (select lower(v) from unnest(pm.name_variants) v)
      order by pm.is_active desc limit 1;
      if v_pm is null then v_unknown := v_name; exit; end if;
      if not (v_pm = any (v_want)) then v_want := v_want || v_pm; end if;
    end loop;
    if v_unknown is not null then
      v_skipped := v_skipped || jsonb_build_object('invoice', r ->> 'invoice_id', 'why',
        'PM "' || v_unknown || '" is not in the PM list');
      continue;
    end if;
    if cardinality(v_want) = 0 then continue; end if;

    select coalesce(array_agg(a.pm_id), '{}') into v_have from assignments a
    where a.case_id = v_case.id and a.to_date is null and a.assignment_type in ('current', 'shared');
    if v_have @> v_want and v_want @> v_have then continue; end if; -- already as the sheet says

    select string_agg(pm.name, ' / ' order by pm.name) into v_old from project_managers pm where pm.id = any (v_have);
    select string_agg(pm.name, ' / ' order by pm.name) into v_new from project_managers pm where pm.id = any (v_want);
    v_changes := v_changes || jsonb_build_object('case', v_case.case_ref, 'unit', v_case.unit_code,
                                                 'old', coalesce(v_old, 'nobody'), 'new', v_new);
    if p_apply then
      v_shared := cardinality(v_want) > 1;
      -- whoever holds it and is not in the sheet steps back, and stays on record
      update assignments set assignment_type = 'previous', to_date = public.schedule_today()
      where case_id = v_case.id and to_date is null and assignment_type in ('current', 'shared')
        and not (pm_id = any (v_want));
      -- those who stay hold it the way the sheet says
      update assignments
      set assignment_type = (case when v_shared then 'shared' else 'current' end)::public.assignment_type
      where case_id = v_case.id and to_date is null and assignment_type in ('current', 'shared')
        and pm_id = any (v_want);
      insert into assignments (case_id, pm_id, assignment_type, from_date, note)
      select v_case.id, w, (case when v_shared then 'shared' else 'current' end)::public.assignment_type,
             public.schedule_today(), btrim(p_note)
      from unnest(v_want) w
      where not (w = any (v_have));
      update cases set status = 'not_started' where id = v_case.id and status = 'unassigned';
      insert into change_log (table_name, record_id, field, old_value, new_value, note)
      values ('cases', v_case.id, 'pm', coalesce(v_old, 'nobody'), v_new, btrim(p_note));
    end if;
  end loop;

  return jsonb_build_object('applied', p_apply, 'changes', v_changes, 'skipped', v_skipped);
end
$$;
revoke execute on function public.reassign_from_sheet(text, jsonb, text, boolean) from public, anon, authenticated;
grant execute on function public.reassign_from_sheet(text, jsonb, text, boolean) to service_role;
