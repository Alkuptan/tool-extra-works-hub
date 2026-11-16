-- 0027_assign_hold_today_cycle
-- (1) An admin takes a case away from its PM (docs/SPEC.md, plan 018).
-- (2) A PM puts their own cases of a unit on hold, or resumes them, from the
--     newsletter page — no request to the admin (DECISIONS 0036).
-- (3) The newsletter cycle is the day: one edition per day, made by itself.
-- Additive only; no new table.

-- ---------------------------------------------------------------- unassign
-- Closes whoever holds the case now (they stay on its history). A case that
-- had not started goes back to Unassigned; one already in progress keeps its
-- status and simply has no PM.
create or replace function public.unassign_case(p_case_id uuid, p_note text)
returns void
language plpgsql security definer
set search_path = public
as $$
declare v_case cases%rowtype; v_names text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can unassign cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  select string_agg(pm.name, ' / ' order by pm.name) into v_names
  from assignments a join project_managers pm on pm.id = a.pm_id
  where a.case_id = p_case_id and a.to_date is null and a.assignment_type in ('current', 'shared');
  if v_names is null then return; end if; -- nobody holds it
  update assignments set assignment_type = 'previous', to_date = current_date
  where case_id = p_case_id and to_date is null and assignment_type in ('current', 'shared');
  if v_case.status = 'not_started' then
    update cases set status = 'unassigned' where id = p_case_id;
  end if;
  perform public.write_change('cases', p_case_id, 'pm', v_names, 'unassigned', p_note);
end
$$;
revoke execute on function public.unassign_case(uuid, text) from public, anon;
grant execute on function public.unassign_case(uuid, text) to authenticated;

-- The bulk save, as in 0026, with one addition: an assignment with no PM
-- unassigns the case.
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
      if nullif(r ->> 'pm_id', '') is null then
        perform public.unassign_case((r ->> 'case_id')::uuid, p_note);
      else
        perform public.assign_case((r ->> 'case_id')::uuid, (r ->> 'pm_id')::uuid, false, p_note);
      end if;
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


-- ---------------------------------------------------------------- hold from the newsletter page
-- Puts the caller's open works cases of a unit on hold with one reason, or
-- resumes the ones on hold. An admin acts on every case of the unit; a PM on
-- the cases they hold. Each case gets the same record a direct admin hold
-- makes (case_requests 'direct' + case_holds), so the hold days, the moved
-- finish dates on resume and the history all work as for any hold.
-- Returns how many cases changed.
create or replace function public.set_unit_hold(p_unit_id uuid, p_on boolean, p_reason text)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_unit text;
  v_admin boolean := public.is_admin();
  c record;
  v_req uuid;
  v_n integer := 0;
begin
  if not (v_admin or public.pm_holds_unit(p_unit_id)) then
    raise exception 'You can only do this on your own units.' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Give a reason.' using errcode = '23514';
  end if;
  select unit_code into v_unit from units where id = p_unit_id;
  if v_unit is null then raise exception 'Unit not found.' using errcode = 'P0002'; end if;

  for c in
    select cs.id, cs.status from cases cs
    where (lower(btrim(cs.unit_code)) = lower(btrim(v_unit))
           or public.unit_loose_key(cs.unit_code) = public.unit_loose_key(v_unit))
      and cs.category = 'works' and cs.record_class <> 'historic'
      and (v_admin or public.holds_case(cs.id))
      and ((p_on and cs.status in ('not_started', 'in_progress')) or (not p_on and cs.status = 'hold'))
      -- a request waiting for the admin is decided first, not overtaken
      and not exists (select 1 from case_requests q where q.case_id = cs.id and q.status = 'waiting')
    order by cs.id
    for update
  loop
    insert into case_requests (case_id, kind, finish, reason, status, requested_by,
                               decided_by, decided_at, decision_note, approved_finish)
    values (c.id, case when p_on then 'hold' else 'resume' end, case when p_on then 'both' end,
            btrim(p_reason), 'direct', auth.uid(), auth.uid(), clock_timestamp(), btrim(p_reason),
            case when p_on then 'both' end)
    returning id into v_req;
    perform public.apply_hold(v_req, c.id, case when p_on then 'hold' else 'resume' end,
                              case when p_on then 'both' end, btrim(p_reason));
    v_n := v_n + 1;
  end loop;
  return v_n;
end
$$;
revoke execute on function public.set_unit_hold(uuid, boolean, text) from public, anon;
grant execute on function public.set_unit_hold(uuid, boolean, text) to authenticated;

-- ---------------------------------------------------------------- the cycle is the day
-- Today's edition (Cairo date), made on first use. Nobody opens or closes
-- cycles any more: a newsletter is dated the day it is looked at, and "sent"
-- means sent that day. The label carries over from the last edition.
create or replace function public.todays_edition() returns uuid
language plpgsql security definer
set search_path = public
as $$
declare v_id uuid; v_today date := public.schedule_today(); v_label text;
begin
  if auth.uid() is null then
    raise exception 'Sign in first.' using errcode = '42501';
  end if;
  select id into v_id from editions where footer_date = v_today order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  perform pg_advisory_xact_lock(hashtext('todays_edition'));
  select id into v_id from editions where footer_date = v_today order by created_at limit 1;
  if v_id is not null then return v_id; end if;
  select footer_label into v_label from editions order by footer_date desc, created_at desc limit 1;
  insert into editions (footer_label, footer_date, status, created_by)
  values (coalesce(v_label, 'Bi-Weekly Newsletter'), v_today, 'draft', auth.uid())
  returning id into v_id;
  return v_id;
end
$$;
revoke execute on function public.todays_edition() from public, anon;
grant execute on function public.todays_edition() to authenticated;
