-- Plan 062 step 2 (owner, 2026-12-13): "allow pms to modify and access the
-- client email not admin only".
--
-- The admin kept the client's email (Units, or the case). Now the person who
-- holds the case (the PM, their team leader) saves it too, from the case's
-- Client emails tab. Same place as the admin's: on the unit when the unit is
-- in Units (every case of the unit takes it, 0028), else on the case.
-- They can add or change it, not empty it; every change is in the history.

create or replace function public.set_case_client_email(p_case_id uuid, p_emails text, p_note text)
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_unit units%rowtype;
  v_emails text := public.tidy_emails(p_emails);
  v_note text := coalesce(nullif(btrim(coalesce(p_note, '')), ''), 'Client email set from the case');
  e text;
  v_n integer := 1;
begin
  if not (public.is_admin() or public.holds_case(p_case_id)) then
    raise exception 'You can set the client''s email only on your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.is_legacy and not public.is_admin() then
    raise exception 'This is a legacy case: only an admin can change it.' using errcode = '42501';
  end if;
  if v_emails is null then
    raise exception 'Enter the client''s email address.' using errcode = '23514';
  end if;
  foreach e in array string_to_array(v_emails, '; ') loop
    if e !~* '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$' then
      raise exception '"%" is not an email address.', e using errcode = '23514';
    end if;
  end loop;

  -- the unit's own record, found as cases_take_unit_client finds it
  if v_case.unit_code is not null then
    select u.* into v_unit from units u
    where lower(btrim(u.unit_code)) = lower(btrim(v_case.unit_code))
       or public.unit_loose_key(u.unit_code) = public.unit_loose_key(v_case.unit_code)
    order by (lower(btrim(u.unit_code)) = lower(btrim(v_case.unit_code))) desc
    limit 1
    for update;
  end if;

  if v_unit.id is not null then
    if v_unit.client_emails is not distinct from v_emails
       and v_case.client_email is not distinct from v_emails then
      return 0;
    end if;
    if v_unit.client_emails is distinct from v_emails then
      perform public.write_change('units', v_unit.id, 'client_emails', v_unit.client_emails, v_emails, v_note);
    end if;
    update units set client_emails = v_emails where id = v_unit.id;
    -- touch the unit's cases: cases_take_unit_client writes the client onto each
    -- (a legacy case is the admin's alone, cases_legacy_guard: it takes the
    -- email the next time an admin's change touches it)
    update cases c set client_name = c.client_name
    where (lower(btrim(c.unit_code)) = lower(btrim(v_unit.unit_code))
           or public.unit_loose_key(c.unit_code) = public.unit_loose_key(v_unit.unit_code))
      and (public.is_admin() or not c.is_legacy);
    get diagnostics v_n = row_count;
    return v_n;
  end if;

  if v_case.client_email is not distinct from v_emails then return 0; end if;
  perform public.write_change('cases', p_case_id, 'client_email', v_case.client_email, v_emails, v_note);
  update cases set client_email = v_emails where id = p_case_id;
  return 1;
end
$$;

revoke all on function public.set_case_client_email(uuid, text, text) from public, anon;
grant execute on function public.set_case_client_email(uuid, text, text) to authenticated, service_role;
