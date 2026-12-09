-- The meeting list (the owner, 2026-12-09, plan 045): a note is added to a
-- case from the cases list, and the list is filtered by contractor.

-- ---------------------------------------------------------------- a note, added on top
-- A dated line "[09 Dec 2026 · Name] text" goes ABOVE what the case's notes
-- already hold, so the first line is always the latest note. The admin, or
-- whoever holds the case (its PM, the team leader). Kept in the change
-- history like every other change, under the person's name.
create function public.add_case_note(p_case_id uuid, p_note text) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_case cases%rowtype;
  v_text text := btrim(regexp_replace(coalesce(p_note, ''), '\s+', ' ', 'g'));
  v_name text;
  v_new text;
begin
  if auth.uid() is null or not (public.is_admin() or public.holds_case(p_case_id)) then
    raise exception 'You can only add a note to your own cases.' using errcode = '42501';
  end if;
  if char_length(v_text) < 2 then
    raise exception 'Type the note first.' using errcode = '23514';
  end if;
  if char_length(v_text) > 1000 then
    raise exception 'A note is at most 1,000 characters.' using errcode = '23514';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.record_class = 'historic' then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  select coalesce(nullif(btrim(full_name), ''), email) into v_name from profiles where id = auth.uid();
  v_new := concat_ws(E'\n',
    '[' || to_char(public.schedule_today(), 'DD Mon YYYY') || ' · ' || coalesce(v_name, 'Someone') || '] ' || v_text,
    nullif(btrim(coalesce(v_case.notes, '')), ''));
  if char_length(v_new) > 5000 then
    raise exception 'The notes of this case are full. Shorten the old notes on the case page first.'
      using errcode = '23514';
  end if;
  -- the legacy guard on cases refuses a PM on a legacy case
  update cases set notes = v_new where id = p_case_id;
  insert into change_log (table_name, record_id, record_label, field, old_value, new_value, note, changed_by)
  values ('cases', p_case_id, v_case.case_ref, 'notes', v_case.notes, v_new, 'Note added from the cases list', auth.uid());
  return v_new;
end $$;
revoke execute on function public.add_case_note(uuid, text) from public, anon;
grant execute on function public.add_case_note(uuid, text) to authenticated;

-- ---------------------------------------------------------------- the contractors to choose from
-- Every contractor named on an agreement the caller may read (RLS on
-- agreements decides: all for admins and viewers, a PM's own cases).
create function public.list_case_contractors() returns setof text
language sql stable security invoker set search_path = public as $$
  select distinct btrim(subcontractor) from agreements
  where nullif(btrim(subcontractor), '') is not null
  order by 1
$$;
revoke execute on function public.list_case_contractors() from public, anon;
grant execute on function public.list_case_contractors() to authenticated;
