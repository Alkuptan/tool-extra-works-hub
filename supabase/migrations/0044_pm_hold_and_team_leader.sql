-- Plan 038 (owner, 2026-12-07):
--  1. A PM puts their own case on hold, and takes it off, themselves — no
--     request to the admin (the screens no longer offer one for a hold). A hold moves both finish dates by the days held
--     (the owner's choice; the same as a hold set from the unit page, 0034).
--  2. A team leader reads what their team's PMs read: cases, progress,
--     targets, newsletters, emails. Reading only — every write rule still asks
--     holds_case / pm_holds_unit, which mean "my own".
--
-- Who leads a team is what the admin typed on the Project managers page: the
-- team's leader email is the PM's sign-in or work email, or the leader name is
-- the PM's name (DECISIONS 0052).

-- ---------------------------------------------------------------- team reads
create or replace function public.my_pm_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select public.current_pm_id() where public.current_pm_id() is not null
  union
  select mate.id
  from project_managers me
  join profiles p on p.id = me.profile_id
  join teams t
    on lower(btrim(t.leader_email)) in (lower(btrim(p.email)), lower(btrim(coalesce(me.work_email, ''))))
    or lower(btrim(t.leader_name)) = lower(btrim(me.name))
  join project_managers mate on lower(btrim(mate.team)) = lower(btrim(t.name))
  where me.id = public.current_pm_id()
$$;
revoke all on function public.my_pm_ids() from public, anon;
grant execute on function public.my_pm_ids() to authenticated, service_role;

-- The one list every read rule uses (0041): now the leader's team's cases too.
create or replace function public.my_case_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.case_id from assignments a
  where a.pm_id in (select public.my_pm_ids())
    and a.assignment_type in ('current', 'shared') and a.to_date is null
$$;

-- Reading a unit's newsletter: asked from the unit's side, as 0040 does.
create or replace function public.pm_reads_unit(p_unit_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from units u
    join cases c on public.unit_loose_key(c.unit_code) = public.unit_loose_key(u.unit_code)
    join assignments a on a.case_id = c.id
    where u.id = p_unit_id
      and public.unit_id_for_code(c.unit_code) = p_unit_id
      and a.pm_id in (select public.my_pm_ids())
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;
revoke all on function public.pm_reads_unit(uuid) from public, anon;
grant execute on function public.pm_reads_unit(uuid) to authenticated, service_role;

create or replace function public.can_read_nl_unit(p_unit_id uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select public.sees_all_cases() or public.pm_reads_unit(p_unit_id)
$$;

alter policy client_emails_select on public.client_emails
  using (
    (select public.sees_all_cases())
    or exists (select 1 from unnest(case_ids) x where x in (select public.my_case_ids()))
  );

-- ------------------------------------------------------------- the PM's hold
create or replace function public.pm_set_hold(p_case_id uuid, p_on boolean, p_reason text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_id uuid; v_kind text := case when p_on then 'hold' else 'resume' end;
begin
  if not public.holds_case(p_case_id) then
    raise exception 'You can only do this on your own cases.' using errcode = '42501';
  end if;
  if p_reason is null or char_length(btrim(p_reason)) < 3 then
    raise exception 'Give a reason.' using errcode = '23514';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if v_case.category <> 'works' or v_case.record_class = 'historic' or v_case.is_legacy
     or v_case.status in ('completed', 'cancelled', 'void', 'fees') then
    raise exception 'This case is closed.' using errcode = '23514';
  end if;
  if p_on and v_case.status not in ('not_started', 'in_progress') then
    raise exception 'Only a case that is not started or in progress can go on hold.' using errcode = '23514';
  end if;
  if not p_on and v_case.status <> 'hold' then
    raise exception 'This case is not on hold.' using errcode = '23514';
  end if;
  -- an older request for the same thing no longer waits for anyone
  update case_requests set status = 'withdrawn'
  where case_id = p_case_id and status = 'waiting' and kind in ('hold', 'resume');

  insert into case_requests (case_id, kind, finish, reason, status, requested_by,
                             decided_by, decided_at, decision_note, approved_finish)
  values (p_case_id, v_kind, case when p_on then 'both' end, btrim(p_reason), 'direct', auth.uid(),
          auth.uid(), clock_timestamp(), btrim(p_reason), case when p_on then 'both' end)
  returning id into v_id;
  perform public.apply_hold(v_id, p_case_id, v_kind, case when p_on then 'both' end, btrim(p_reason));
  return v_id;
end $$;
revoke all on function public.pm_set_hold(uuid, boolean, text) from public, anon;
grant execute on function public.pm_set_hold(uuid, boolean, text) to authenticated, service_role;

-- What the screens need to tell "mine" from "my team's", in one trip.
create or replace function public.my_pm_scope() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'own_pm_id', public.current_pm_id(),
    'own_name', (select name from project_managers where id = public.current_pm_id()),
    'leads', exists (select 1 from public.my_pm_ids() x where x is distinct from public.current_pm_id())
  )
$$;
revoke all on function public.my_pm_scope() from public, anon;
grant execute on function public.my_pm_scope() to authenticated, service_role;
