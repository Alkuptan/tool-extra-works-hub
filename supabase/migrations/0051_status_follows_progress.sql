-- The status of a works case follows its progress (the owner, 2026-12-08):
-- 0% = Not started, above 0% = In progress, 100% = Completed. Nobody sets
-- these three by hand any more, the admin included. What people still choose:
-- Hold on / off (the hold flow, every PM on their own cases and the admin),
-- and the admin's Cancelled / VOID.
--
-- One rule for every screen, kept in the database: when a signed-in person's
-- change would put a works case into one of the three, the status is taken
-- from the progress instead. Loads run by scripts (planning sheets, imports)
-- are left alone: they have no signed-in person and carry the sheet's status.

create function public.status_for_progress(p_poc numeric) returns public.case_status
language sql immutable set search_path = public as $$
  select case when coalesce(p_poc, 0) >= 1 then 'completed'
              when coalesce(p_poc, 0) > 0 then 'in_progress'
              else 'not_started' end::public.case_status
$$;

create function public.status_follows_progress() returns trigger
language plpgsql security definer set search_path = public as $$
declare v_poc numeric; v_today date;
begin
  if new.status is not distinct from old.status
     or new.status not in ('not_started', 'in_progress', 'completed')
     or new.category <> 'works' or new.record_class = 'historic'
     or auth.uid() is null then
    return new;
  end if;
  select poc into v_poc from poc_updates where case_id = new.id order by entered_at desc limit 1;
  new.status := public.status_for_progress(v_poc);
  if new.status = 'completed' and old.status <> 'completed' then
    v_today := public.schedule_today();
    new.actual_start := coalesce(new.actual_start, v_today);
    new.actual_finish := coalesce(new.actual_finish, v_today);
    new.completed_by_progress_on := coalesce(new.completed_by_progress_on, v_today);
  end if;
  return new;
end $$;
revoke execute on function public.status_follows_progress() from public, anon, authenticated;

-- named to run after cases_guard_hold and cases_legacy_guard
create trigger cases_status_follows_progress before update of status on public.cases
  for each row execute function public.status_follows_progress();

-- ---------------------------------------------------------------- recording progress
-- As in 0049, plus the way back to Not started when an admin corrects the
-- progress to 0%.
create or replace function public.record_poc(p_case_id uuid, p_poc numeric, p_reason text default null)
returns numeric
language plpgsql security definer
set search_path = public
as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_admin boolean := public.is_admin();
  v_today date := public.schedule_today();
begin
  if not (v_admin or public.holds_case(p_case_id)) then
    raise exception 'You can only update your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'fees' then
    raise exception 'Fees have no progress to record.' using errcode = '23514';
  end if;
  if v_case.record_class = 'historic' or v_case.status in ('cancelled', 'void') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_poc is null or p_poc < 0 or p_poc > 1 then
    raise exception 'Progress must be between 0 and 100%%.' using errcode = '23514';
  end if;

  select poc into v_last from poc_updates where case_id = p_case_id order by entered_at desc limit 1;
  if v_last is not null and p_poc < v_last then
    if not v_admin then
      raise exception 'Progress cannot go down. Ask an admin to correct it.' using errcode = '42501';
    end if;
    if p_reason is null or char_length(btrim(p_reason)) < 3 then
      raise exception 'A reason is required to lower the progress.' using errcode = '23514';
    end if;
  end if;

  insert into poc_updates (case_id, week_start, poc, reason, entered_by)
  values (p_case_id, public.week_start_of(v_today), round(p_poc, 4), nullif(btrim(coalesce(p_reason, '')), ''), auth.uid());

  if p_poc >= 1 and v_case.status in ('not_started', 'in_progress') then
    -- finished: Completed today; the handover email stays due
    update cases
       set status = 'completed',
           actual_start = coalesce(actual_start, v_today),
           actual_finish = coalesce(actual_finish, v_today),
           completed_by_progress_on = v_today
     where id = p_case_id;
    perform public.write_change('cases', p_case_id, 'status', v_case.status::text, 'completed',
                                'Progress reached 100%');
  elsif p_poc > 0 and p_poc < 1 and v_case.status = 'not_started' then
    update cases set status = 'in_progress', actual_start = coalesce(actual_start, v_today) where id = p_case_id;
  elsif p_poc < 1 and v_case.status = 'completed' then
    update cases set status = public.status_for_progress(p_poc), actual_finish = null, dlp_end = null,
                     completed_by_progress_on = null
     where id = p_case_id;
    -- its handover will be due again when the case is back at 100%
    update client_emails
       set undone_at = now(), undone_by = auth.uid(),
           undo_note = 'Progress lowered after the handover: ' || coalesce(btrim(p_reason), '')
     where kind = 'handover' and undone_at is null and p_case_id = any (case_ids);
  elsif p_poc = 0 and v_case.status = 'in_progress' then
    update cases set status = 'not_started' where id = p_case_id;
  end if;
  return coalesce(p_poc - coalesce(v_last, 0), 0);
end
$$;

-- ---------------------------------------------------------------- ending a hold
-- As in 0010; the case goes back to where its progress says (it was: the
-- status it had before the hold), Completed with today's finish at 100%.
create or replace function public.apply_hold(
  p_request uuid, p_case uuid, p_kind text, p_finish text, p_note text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_case cases%rowtype;
  v_hold case_holds%rowtype;
  v_days integer := 0;
  v_max_p date; v_max_c date;
  v_back public.case_status;
  v_today date := public.schedule_today();
begin
  select * into v_case from cases where id = p_case for update;
  perform set_config('app.hold_flow', 'on', true);
  if p_kind = 'hold' then
    insert into case_holds (case_id, started_on, shift, status_before, start_request_id)
    values (p_case, v_today, p_finish, v_case.status, p_request);
    update cases set status = 'hold', hold_reason = (select reason from case_requests where id = p_request)
    where id = p_case;
    perform public.write_change('cases', p_case, 'status', v_case.status::text, 'hold', p_note);
  else
    select * into v_hold from case_holds where case_id = p_case and ended_on is null for update;
    if found then
      v_days := v_today - v_hold.started_on;
      select max_planned, max_contractual into v_max_p, v_max_c from case_overview where id = p_case;
      update case_holds set ended_on = v_today, end_request_id = p_request where id = v_hold.id;
      if v_days > 0 and v_hold.shift <> 'none' then
        perform public.apply_finish(p_request, p_case, v_hold.shift,
          v_max_p + v_days, v_max_c + v_days, p_note || ' (after ' || v_days || ' days on hold)');
      end if;
    end if;
    v_back := public.status_for_progress(
      (select poc from poc_updates where case_id = p_case order by entered_at desc limit 1));
    if v_back = 'completed' then
      update cases set status = 'completed',
                       actual_start = coalesce(actual_start, v_today),
                       actual_finish = coalesce(actual_finish, v_today),
                       completed_by_progress_on = coalesce(completed_by_progress_on, v_today)
      where id = p_case;
    else
      update cases set status = v_back where id = p_case;
    end if;
    perform public.write_change('cases', p_case, 'status', 'hold', v_back::text, p_note);
    update case_requests set hold_days = v_days where id = p_request;
  end if;
  perform set_config('app.hold_flow', '', true);
end $$;
