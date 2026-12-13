-- Plan 062 step 4 (owner, 2026-12-13): "i want the hold reson to update and
-- be added to the notes".
--
-- A case's hold reason is written when it goes on hold (apply_hold) or when
-- someone changes it in the case's form (pm_update_case). Either way, a new
-- reason now also puts a dated line on top of the case's notes, as "Add a
-- note" does (0050 add_case_note), so the reason shows in the Latest note
-- column and stays in the notes after the case is resumed.
-- One rule for every path: a trigger on the column. Script loads (no person
-- signed in) are not touched.

create or replace function public.case_hold_reason_to_notes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_reason text := btrim(regexp_replace(coalesce(new.hold_reason, ''), '\s+', ' ', 'g'));
  v_name text;
  v_line text;
  v_notes text;
begin
  if auth.uid() is null or v_reason = ''
     or v_reason = btrim(regexp_replace(coalesce(old.hold_reason, ''), '\s+', ' ', 'g')) then
    return new;
  end if;
  select coalesce(nullif(btrim(full_name), ''), email) into v_name from profiles where id = auth.uid();
  v_line := '[' || to_char(public.schedule_today(), 'DD Mon YYYY') || ' · ' || coalesce(v_name, 'Someone')
            || '] Hold reason: ' || v_reason;
  v_notes := concat_ws(E'\n', v_line, nullif(btrim(coalesce(new.notes, '')), ''));
  -- full notes: the hold is not refused for it, the reason stays in its own box
  if char_length(v_notes) > 5000 then return new; end if;
  insert into change_log (table_name, record_id, record_label, field, old_value, new_value, note, changed_by)
  values ('cases', new.id, new.case_ref, 'notes', new.notes, v_notes, 'Hold reason added to the notes', auth.uid());
  new.notes := v_notes;
  return new;
end
$$;

create trigger cases_hold_reason_to_notes
  before update of hold_reason on public.cases
  for each row execute function public.case_hold_reason_to_notes();
