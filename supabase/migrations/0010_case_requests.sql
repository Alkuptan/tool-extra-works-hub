-- Roadmap item 2 plus the owner's hold flow (docs/SPEC.md → things 8 and 9).
-- A PM asks; the admin decides. Finish-date changes and holds share one
-- request list so the admin has one queue and each case one history.

-- ---------------------------------------------------------------- tables
create table public.case_requests (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id),
  kind text not null check (kind in ('finish_date', 'hold', 'resume')),
  -- finish_date: which finish was asked for. hold: which dates the hold moves
  -- when it ends (chosen by the admin on approval).
  finish text check (finish in ('planned', 'contractual', 'both', 'none')),
  new_date date,
  reason text not null check (char_length(btrim(reason)) >= 3),
  status text not null default 'waiting'
    check (status in ('waiting', 'approved', 'rejected', 'withdrawn', 'direct')),
  requested_by uuid references public.profiles (id),
  requested_at timestamptz not null default clock_timestamp(),
  decided_by uuid references public.profiles (id),
  decided_at timestamptz,
  decision_note text,
  approved_finish text check (approved_finish in ('planned', 'contractual', 'both', 'none')),
  -- what the decision did, for the history
  hold_days integer,
  planned_before date,
  planned_after date,
  contractual_before date,
  contractual_after date,
  check (kind <> 'finish_date' or new_date is not null)
);
alter table public.case_requests enable row level security;
create index case_requests_case_idx on public.case_requests (case_id, requested_at desc);
create unique index case_requests_one_waiting on public.case_requests (case_id) where status = 'waiting';

-- Read like the case itself. Writes only through the functions below.
create policy case_requests_select on public.case_requests
  for select using ((select public.sees_all_cases()) or public.holds_case(case_id));

create table public.case_holds (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id),
  started_on date not null,
  ended_on date,
  shift text not null check (shift in ('planned', 'contractual', 'both', 'none')),
  status_before public.case_status not null,
  start_request_id uuid references public.case_requests (id),
  end_request_id uuid references public.case_requests (id),
  check (ended_on is null or ended_on >= started_on)
);
alter table public.case_holds enable row level security;
create unique index case_holds_one_open on public.case_holds (case_id) where ended_on is null;
create index case_holds_case_idx on public.case_holds (case_id);

create policy case_holds_select on public.case_holds
  for select using ((select public.sees_all_cases()) or public.holds_case(case_id));

-- ---------------------------------------------------------------- Hold only through the flow
-- Any other path that moves a case into or out of Hold is refused: the status
-- box, the admin field form, an import. The flow below sets app.hold_flow.
create or replace function public.guard_hold_status() returns trigger
language plpgsql set search_path = public as $$
begin
  if (new.status = 'hold') is distinct from (old.status = 'hold')
     and coalesce(current_setting('app.hold_flow', true), '') <> 'on' then
    raise exception 'Use "Ask for hold" or "Ask to resume" to move a case into or out of Hold.'
      using errcode = '23514';
  end if;
  return new;
end $$;
create trigger cases_guard_hold before update of status on public.cases
  for each row execute function public.guard_hold_status();

-- ---------------------------------------------------------------- applying a decision
-- Moves a finish date and records it. Runs inside the request functions only.
create or replace function public.apply_finish(
  p_request uuid, p_case uuid, p_finish text, p_planned date, p_contractual date, p_note text
) returns void
language plpgsql security definer set search_path = public as $$
declare v_old_p date; v_old_c date;
begin
  select revised_finish, contractual_revised_finish into v_old_p, v_old_c from cases where id = p_case for update;
  if p_finish in ('planned', 'both') and p_planned is not null then
    update cases set revised_finish = p_planned where id = p_case;
    perform public.write_change('cases', p_case, 'revised_finish', v_old_p::text, p_planned::text, p_note);
  end if;
  if p_finish in ('contractual', 'both') and p_contractual is not null then
    update cases set contractual_revised_finish = p_contractual where id = p_case;
    perform public.write_change('cases', p_case, 'contractual_revised_finish', v_old_c::text, p_contractual::text, p_note);
  end if;
  update case_requests set
    planned_before = case when p_finish in ('planned', 'both') then v_old_p end,
    planned_after = case when p_finish in ('planned', 'both') then p_planned end,
    contractual_before = case when p_finish in ('contractual', 'both') then v_old_c end,
    contractual_after = case when p_finish in ('contractual', 'both') then p_contractual end
  where id = p_request;
end $$;

-- Starts or ends a hold. p_finish = which dates the hold moves (start only).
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
begin
  select * into v_case from cases where id = p_case for update;
  perform set_config('app.hold_flow', 'on', true);
  if p_kind = 'hold' then
    insert into case_holds (case_id, started_on, shift, status_before, start_request_id)
    values (p_case, public.schedule_today(), p_finish, v_case.status, p_request);
    update cases set status = 'hold', hold_reason = (select reason from case_requests where id = p_request)
    where id = p_case;
    perform public.write_change('cases', p_case, 'status', v_case.status::text, 'hold', p_note);
  else
    select * into v_hold from case_holds where case_id = p_case and ended_on is null for update;
    if found then
      v_days := public.schedule_today() - v_hold.started_on;
      v_back := v_hold.status_before;
      select max_planned, max_contractual into v_max_p, v_max_c from case_overview where id = p_case;
      update case_holds set ended_on = public.schedule_today(), end_request_id = p_request where id = v_hold.id;
      if v_days > 0 and v_hold.shift <> 'none' then
        perform public.apply_finish(p_request, p_case, v_hold.shift,
          v_max_p + v_days, v_max_c + v_days, p_note || ' (after ' || v_days || ' days on hold)');
      end if;
    end if;
    -- a hold from before this feature has no record: back to where its progress says
    if v_back is null or v_back not in ('not_started', 'in_progress') then
      v_back := case when coalesce((select poc from poc_updates where case_id = p_case
                                    order by entered_at desc limit 1), 0) > 0
                     then 'in_progress' else 'not_started' end;
    end if;
    update cases set status = v_back where id = p_case;
    perform public.write_change('cases', p_case, 'status', 'hold', v_back::text, p_note);
    update case_requests set hold_days = v_days where id = p_request;
  end if;
  perform set_config('app.hold_flow', '', true);
end $$;

-- ---------------------------------------------------------------- PM: ask
create or replace function public.request_case_change(
  p_case_id uuid, p_kind text, p_finish text, p_new_date date, p_reason text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_id uuid;
begin
  if not public.holds_case(p_case_id) then
    raise exception 'You can only ask about your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if v_case.category <> 'works' or v_case.record_class = 'historic'
     or v_case.status in ('completed', 'cancelled', 'void', 'fees') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Give a reason.' using errcode = '23514';
  end if;
  if exists (select 1 from case_requests where case_id = p_case_id and status = 'waiting') then
    raise exception 'This case already has a request waiting for the admin.' using errcode = '23514';
  end if;
  if p_kind = 'finish_date' then
    if p_finish not in ('planned', 'contractual', 'both') or p_new_date is null then
      raise exception 'Choose which finish and the new date.' using errcode = '23514';
    end if;
  elsif p_kind = 'hold' then
    if v_case.status not in ('not_started', 'in_progress') then
      raise exception 'Only a case that is not started or in progress can go on hold.' using errcode = '23514';
    end if;
    p_finish := null; p_new_date := null;
  elsif p_kind = 'resume' then
    if v_case.status <> 'hold' then
      raise exception 'This case is not on hold.' using errcode = '23514';
    end if;
    p_finish := null; p_new_date := null;
  else
    raise exception 'Unknown request.' using errcode = '23514';
  end if;
  insert into case_requests (case_id, kind, finish, new_date, reason, requested_by)
  values (p_case_id, p_kind, p_finish, p_new_date, btrim(p_reason), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

create or replace function public.withdraw_case_request(p_request_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update case_requests set status = 'withdrawn', decided_by = auth.uid(), decided_at = clock_timestamp()
  where id = p_request_id and status = 'waiting' and requested_by = auth.uid();
  if not found then
    raise exception 'Only your own request, while it is still waiting, can be withdrawn.' using errcode = '42501';
  end if;
end $$;

-- ---------------------------------------------------------------- admin: decide
create or replace function public.decide_case_request(
  p_request_id uuid, p_approve boolean, p_finish text, p_note text
) returns void
language plpgsql security definer set search_path = public as $$
declare r case_requests%rowtype; v_finish text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can decide.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  select * into r from case_requests where id = p_request_id for update;
  if not found or r.status <> 'waiting' then
    raise exception 'This request is no longer waiting.' using errcode = '23514';
  end if;
  v_finish := coalesce(nullif(p_finish, ''), r.finish);

  if not p_approve then
    update case_requests set status = 'rejected', decided_by = auth.uid(), decided_at = clock_timestamp(),
                             decision_note = btrim(p_note)
    where id = r.id;
    return;
  end if;

  if r.kind = 'finish_date' and v_finish not in ('planned', 'contractual', 'both') then
    raise exception 'Choose which finish to change.' using errcode = '23514';
  end if;
  if r.kind = 'hold' and v_finish is null then
    raise exception 'Choose which finish dates this hold will move.' using errcode = '23514';
  end if;
  update case_requests set status = 'approved', decided_by = auth.uid(), decided_at = clock_timestamp(),
                           decision_note = btrim(p_note), approved_finish = v_finish
  where id = r.id;
  if r.kind = 'finish_date' then
    perform public.apply_finish(r.id, r.case_id, v_finish, r.new_date, r.new_date, btrim(p_note));
  else
    -- the case may have changed since the PM asked
    if r.kind = 'hold' and (select status from cases where id = r.case_id) not in ('not_started', 'in_progress') then
      raise exception 'The case is no longer open for a hold.' using errcode = '23514';
    end if;
    if r.kind = 'resume' and (select status from cases where id = r.case_id) <> 'hold' then
      raise exception 'The case is no longer on hold.' using errcode = '23514';
    end if;
    perform public.apply_hold(r.id, r.case_id, r.kind, v_finish, btrim(p_note));
  end if;
end $$;

-- An admin acts directly: change a finish, put on hold, resume. Recorded as a
-- request with status "direct" so the case keeps one list.
create or replace function public.admin_case_change(
  p_case_id uuid, p_kind text, p_finish text, p_new_date date, p_note text
) returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_id uuid;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can do this.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if exists (select 1 from case_requests where case_id = p_case_id and status = 'waiting') then
    raise exception 'Decide the waiting request on this case first.' using errcode = '23514';
  end if;
  if p_kind = 'finish_date' then
    if p_finish not in ('planned', 'contractual', 'both') or p_new_date is null then
      raise exception 'Choose which finish and the new date.' using errcode = '23514';
    end if;
  elsif p_kind = 'hold' then
    if v_case.status not in ('not_started', 'in_progress') then
      raise exception 'Only a case that is not started or in progress can go on hold.' using errcode = '23514';
    end if;
    if p_finish not in ('planned', 'contractual', 'both', 'none') then
      raise exception 'Choose which finish dates this hold will move.' using errcode = '23514';
    end if;
  elsif p_kind = 'resume' then
    if v_case.status <> 'hold' then
      raise exception 'This case is not on hold.' using errcode = '23514';
    end if;
    p_finish := null;
  else
    raise exception 'Unknown change.' using errcode = '23514';
  end if;
  insert into case_requests (case_id, kind, finish, new_date, reason, status, requested_by,
                             decided_by, decided_at, decision_note, approved_finish)
  values (p_case_id, p_kind, p_finish, case when p_kind = 'finish_date' then p_new_date end, btrim(p_note),
          'direct', auth.uid(), auth.uid(), clock_timestamp(), btrim(p_note), p_finish)
  returning id into v_id;
  if p_kind = 'finish_date' then
    perform public.apply_finish(v_id, p_case_id, p_finish, p_new_date, p_new_date, btrim(p_note));
  else
    perform public.apply_hold(v_id, p_case_id, p_kind, p_finish, btrim(p_note));
  end if;
  return v_id;
end $$;

-- ---------------------------------------------------------------- reading
-- Hold counter per case: days on the current hold and over all holds.
create view public.case_hold_totals
with (security_invoker = true) as
select h.case_id,
       sum(coalesce(h.ended_on, public.schedule_today()) - h.started_on)::integer as hold_days_total,
       max(case when h.ended_on is null then public.schedule_today() - h.started_on end)::integer as hold_days_current,
       max(case when h.ended_on is null then h.started_on end) as on_hold_since,
       count(*)::integer as hold_count
from public.case_holds h
group by h.case_id;

revoke execute on function public.apply_finish(uuid, uuid, text, date, date, text) from public, anon, authenticated;
revoke execute on function public.apply_hold(uuid, uuid, text, text, text) from public, anon, authenticated;
revoke execute on function public.guard_hold_status() from public, anon, authenticated;
revoke execute on function public.request_case_change(uuid, text, text, date, text) from public, anon;
grant execute on function public.request_case_change(uuid, text, text, date, text) to authenticated;
revoke execute on function public.withdraw_case_request(uuid) from public, anon;
grant execute on function public.withdraw_case_request(uuid) to authenticated;
revoke execute on function public.decide_case_request(uuid, boolean, text, text) from public, anon;
grant execute on function public.decide_case_request(uuid, boolean, text, text) to authenticated;
revoke execute on function public.admin_case_change(uuid, text, text, date, text) from public, anon;
grant execute on function public.admin_case_change(uuid, text, text, date, text) to authenticated;
