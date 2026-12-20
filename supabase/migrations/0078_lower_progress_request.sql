-- 0078_lower_progress_request
-- Plan 068 step 2 (DECISIONS 0083): a project manager who needs a figure below
-- what the case started the month with sends it to the admin; it takes effect
-- when the admin approves, on the Requests screen like a new finish date.

alter table public.case_requests
  add column new_poc numeric check (new_poc is null or (new_poc >= 0 and new_poc <= 1));
alter table public.case_requests drop constraint case_requests_kind_check;
alter table public.case_requests
  add constraint case_requests_kind_check check (kind in ('finish_date', 'hold', 'resume', 'lower_progress'));
alter table public.case_requests
  add constraint case_requests_lower_needs_poc check (kind <> 'lower_progress' or new_poc is not null);

-- ---------------------------------------------------------------- PM: ask
-- Offered for any works case the PM holds that is still in the register, a
-- completed one included (a figure of an earlier month can be wrong there too).
create function public.request_lower_poc(p_case_id uuid, p_poc numeric, p_reason text) returns uuid
language plpgsql security definer set search_path = public as $$
declare
  v_case cases%rowtype;
  v_last numeric;
  v_id uuid;
begin
  if not public.holds_case(p_case_id) then
    raise exception 'You can only ask about your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if v_case.category <> 'works' or v_case.record_class = 'historic' or v_case.status in ('cancelled', 'void') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_poc is null or p_poc < 0 or p_poc > 1 then
    raise exception 'Progress must be between 0 and 100%%.' using errcode = '23514';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Give a reason.' using errcode = '23514';
  end if;
  if exists (select 1 from case_requests where case_id = p_case_id and status = 'waiting') then
    raise exception 'This case already has a request waiting for the admin.' using errcode = '23514';
  end if;
  select poc into v_last from poc_updates where case_id = p_case_id order by entered_at desc limit 1;
  if p_poc >= coalesce(v_last, 0) then
    raise exception 'This figure is not lower than the progress the case has now.' using errcode = '23514';
  end if;
  if p_poc >= public.month_start_poc(p_case_id, date_trunc('month', public.schedule_today())::date) then
    raise exception 'This figure needs no approval: save it in the progress box with the reason.' using errcode = '23514';
  end if;
  insert into case_requests (case_id, kind, new_poc, reason, requested_by)
  values (p_case_id, 'lower_progress', round(p_poc, 4), btrim(p_reason), auth.uid())
  returning id into v_id;
  return v_id;
end $$;
revoke execute on function public.request_lower_poc(uuid, numeric, text) from public, anon;
grant execute on function public.request_lower_poc(uuid, numeric, text) to authenticated;

-- ---------------------------------------------------------------- admin: decide
-- 0010's function with the new kind: approving records the figure (the
-- admin's own lowering, `record_poc`, with the PM's reason).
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

  if r.kind = 'lower_progress' then
    -- the case may have moved since the PM asked
    if coalesce((select poc from poc_updates where case_id = r.case_id order by entered_at desc limit 1), 0) <= r.new_poc then
      raise exception 'The progress of this case is already at or below the figure asked for. Reject the request.'
        using errcode = '23514';
    end if;
    update case_requests set status = 'approved', decided_by = auth.uid(), decided_at = clock_timestamp(),
                             decision_note = btrim(p_note)
    where id = r.id;
    perform public.record_poc(r.case_id, r.new_poc, 'Approved request: ' || r.reason);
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
