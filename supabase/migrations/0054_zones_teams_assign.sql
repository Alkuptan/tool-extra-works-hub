-- The owner, 2026-12-09 (plan 049, step 5):
--   * a team for each zone, so a new case with no PM belongs to a team and its
--     team leader gives it to a PM; an unknown zone stays with the admin
--   * a team leader assigns, shares and reassigns among their own team, and
--     takes the cases nobody holds in their team's zones
--   * a new invoice on a unit that already has a running case goes to the PMs
--     of that case when the import finishes
--
-- A case's team is never stored on the case: it is looked up from the zone
-- (then the iGouna sector) each time, so it follows the Zones screen and holds
-- for the cases already in the register too. Cases that have PMs keep them.

-- ---------------------------------------------------------------- zones → team
-- One name as the tool reads it: capitals and extra spaces aside ("Ancient
-- hill" and "Ancient Hill" are one zone). The TS twin is zoneKey().
create or replace function public.zone_key(p_name text) returns text
language sql immutable set search_path = public as $$
  select nullif(lower(regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g')), '')
$$;
revoke execute on function public.zone_key(text) from public, anon;
grant execute on function public.zone_key(text) to authenticated, service_role;

create table public.zone_teams (
  id uuid primary key default gen_random_uuid(),
  zone_key text not null unique,
  -- the name as it was written when the team was chosen
  zone_name text not null,
  team_id uuid not null references public.teams (id) on delete cascade,
  updated_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
alter table public.zone_teams enable row level security;
-- everyone signed in reads it (a list shows "Unassigned · Team 1"); the admin sets it
create policy zone_teams_select on public.zone_teams for select using (auth.uid() is not null);
create policy zone_teams_admin_insert on public.zone_teams for insert with check (public.is_admin());
create policy zone_teams_admin_update on public.zone_teams
  for update using (public.is_admin()) with check (public.is_admin());
create policy zone_teams_admin_delete on public.zone_teams for delete using (public.is_admin());
create trigger zone_teams_updated_at before update on public.zone_teams
  for each row execute function public.set_updated_at();
create trigger zone_teams_audit after insert or update or delete on public.zone_teams
  for each row execute function public.audit_row('id', 'zone_name');

-- The team of a case with no PM: by its zone, then by its iGouna sector.
create or replace function public.zone_team_id(p_zone text, p_sector text) returns uuid
language sql stable security definer set search_path = public as $$
  select coalesce(
    (select z.team_id from zone_teams z where z.zone_key = public.zone_key(p_zone)),
    (select z.team_id from zone_teams z where z.zone_key = public.zone_key(p_sector)))
$$;
revoke execute on function public.zone_team_id(text, text) from public, anon;
grant execute on function public.zone_team_id(text, text) to authenticated, service_role;

-- The admin sets a zone's team. Clearing it is a plain removal of the row by
-- the screen's action (the admin's delete rule above): its cases stay with the admin.
create or replace function public.set_zone_team(p_zone_name text, p_team_id uuid) returns void
language plpgsql set search_path = public as $$
declare v_key text := public.zone_key(p_zone_name);
begin
  if not public.is_admin() then
    raise exception 'Only an admin can set a zone''s team.' using errcode = '42501';
  end if;
  if v_key is null or p_team_id is null then
    raise exception 'Name the zone and the team.' using errcode = '23514';
  end if;
  insert into zone_teams (zone_key, zone_name, team_id, updated_by)
  values (v_key, btrim(p_zone_name), p_team_id, auth.uid())
  on conflict (zone_key) do update set team_id = excluded.team_id, updated_by = auth.uid();
end $$;
revoke execute on function public.set_zone_team(text, uuid) from public, anon;
grant execute on function public.set_zone_team(text, uuid) to authenticated;

-- Every zone and sector name the works cases carry, with how many cases name
-- it, for the Zones screen. The caller's own RLS (the screen is the admin's).
create or replace function public.list_zone_names()
returns table (zone_key text, zone_name text, open_cases integer, all_cases integer, team_id uuid)
language sql stable set search_path = public as $$
  with named as (
    select c.zone as name, c.status from cases c
    where c.category = 'works' and c.record_class <> 'historic' and public.zone_key(c.zone) is not null
    union all
    select c.sector, c.status from cases c
    where c.category = 'works' and c.record_class <> 'historic' and public.zone_key(c.sector) is not null
      and public.zone_key(c.sector) is distinct from public.zone_key(c.zone)
  ),
  counted as (
    select public.zone_key(n.name) as k, min(btrim(n.name)) as name,
           count(*) filter (where n.status in ('unassigned', 'not_started', 'in_progress', 'hold'))::integer as open_cases,
           count(*)::integer as all_cases
    from named n group by 1
  )
  select coalesce(c.k, z.zone_key), coalesce(c.name, z.zone_name), coalesce(c.open_cases, 0),
         coalesce(c.all_cases, 0), z.team_id
  from counted c full join zone_teams z on z.zone_key = c.k
$$;
revoke execute on function public.list_zone_names() from public, anon;
grant execute on function public.list_zone_names() to authenticated;

-- ---------------------------------------------------------------- who leads what
-- The teams the signed-in PM leads: named as leader by email or by name, the
-- same match my_pm_ids() makes (0044).
create or replace function public.my_led_team_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select t.id
  from project_managers me
  join profiles p on p.id = me.profile_id
  join teams t
    on lower(btrim(t.leader_email)) in (lower(btrim(p.email)), lower(btrim(coalesce(me.work_email, ''))))
    or lower(btrim(t.leader_name)) = lower(btrim(me.name))
  where me.id = public.current_pm_id()
$$;
revoke execute on function public.my_led_team_ids() from public, anon;
grant execute on function public.my_led_team_ids() to authenticated;

-- What the screens ask once per page: also the PMs a leader may give a case
-- to, and the teams they lead.
create or replace function public.my_pm_scope() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'own_pm_id', public.current_pm_id(),
    'own_name', (select name from project_managers where id = public.current_pm_id()),
    'leads', exists (select 1 from public.my_pm_ids() x where x is distinct from public.current_pm_id()),
    'pm_ids', coalesce((select jsonb_agg(x) from public.my_pm_ids() x), '[]'::jsonb),
    'led_team_ids', coalesce((select jsonb_agg(x) from public.my_led_team_ids() x), '[]'::jsonb)
  )
$$;

-- ---------------------------------------------------------------- what a PM reads
-- A team leader also reads the running cases nobody holds in their team's
-- zones: they are theirs to give out. Nobody else's list changes: the second
-- part runs only for someone who leads a team.
create index if not exists cases_open_works_idx on public.cases (status)
  where category = 'works' and status in ('unassigned', 'not_started', 'in_progress', 'hold');

create or replace function public.my_case_ids() returns setof uuid
language sql stable security definer set search_path = public as $$
  select a.case_id from assignments a
  where a.pm_id in (select public.my_pm_ids())
    and a.assignment_type in ('current', 'shared') and a.to_date is null
  union all
  select c.id
  from (select array_agg(t) as teams from public.my_led_team_ids() t) led
  join cases c
    on c.category = 'works' and c.record_class <> 'historic'
   and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')
  where led.teams is not null
    and public.zone_team_id(c.zone, c.sector) = any (led.teams)
    and not exists (select 1 from assignments a where a.case_id = c.id and a.to_date is null
                    and a.assignment_type in ('current', 'shared'))
$$;

-- ---------------------------------------------------------------- who may assign
-- Null when the signed-in person may give this case to this PM, otherwise why
-- not. The admin always may. A team leader may when the PM is one of theirs
-- and the case is their team's, or nobody's in their team's zones.
create or replace function public.assign_refusal(p_case_id uuid, p_pm_id uuid, p_shared boolean) returns text
language plpgsql stable security definer set search_path = public as $$
declare
  v_case cases%rowtype;
  v_holders integer;
  v_mine integer;
begin
  if public.is_admin() then return null; end if;
  if not exists (select 1 from public.my_led_team_ids()) then
    return 'Only an admin or a team leader can assign cases.';
  end if;
  if p_pm_id is not null and not exists (
       select 1 from project_managers pm
       where pm.id = p_pm_id and pm.is_active and pm.id in (select public.my_pm_ids())) then
    return 'You can give a case only to the project managers of your team.';
  end if;
  select * into v_case from cases where id = p_case_id;
  if not found then return 'Case not found.'; end if;
  select count(*), count(*) filter (where a.pm_id in (select public.my_pm_ids()))
    into v_holders, v_mine
  from assignments a
  where a.case_id = p_case_id and a.to_date is null and a.assignment_type in ('current', 'shared');
  if v_holders = 0 then
    if v_case.category = 'works' and v_case.record_class <> 'historic'
       and public.zone_team_id(v_case.zone, v_case.sector) in (select public.my_led_team_ids()) then
      return null;
    end if;
    return 'This case is not in your team''s zones. Ask the admin to assign it.';
  end if;
  if v_mine = 0 then
    return 'This case is held by another team. Ask the admin.';
  end if;
  -- handing over (or taking off) ends every current holder: all must be the leader's own
  if not coalesce(p_shared, false) and v_mine < v_holders then
    return 'This case is shared with another team. Share it with your PM instead, or ask the admin.';
  end if;
  return null;
end $$;
revoke execute on function public.assign_refusal(uuid, uuid, boolean) from public, anon;
grant execute on function public.assign_refusal(uuid, uuid, boolean) to authenticated;

-- assign_case and unassign_case as they were (0007, 0027), with the admin-only
-- line replaced by the rule above.
create or replace function public.assign_case(
  p_case_id uuid, p_pm_id uuid, p_shared boolean default false, p_note text default null
) returns void
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_why text;
begin
  v_why := public.assign_refusal(p_case_id, p_pm_id, p_shared);
  if v_why is not null then
    raise exception '%', v_why using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id for update;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.category = 'works' and v_case.stream is null then
    raise exception 'Set the stream (After or Before Delivery) before assigning.' using errcode = '23514';
  end if;
  if exists (select 1 from assignments where case_id = p_case_id and pm_id = p_pm_id
             and to_date is null and assignment_type in ('current', 'shared')) then
    return; -- already holds it
  end if;
  if not p_shared then
    -- hand over: close whoever holds it now, keep them on record
    update assignments set assignment_type = 'previous', to_date = current_date
    where case_id = p_case_id and to_date is null and assignment_type in ('current', 'shared');
  else
    update assignments set assignment_type = 'shared'
    where case_id = p_case_id and to_date is null and assignment_type = 'current';
  end if;
  insert into assignments (case_id, pm_id, assignment_type, from_date, note, created_by)
  values (p_case_id, p_pm_id, case when p_shared then 'shared' else 'current' end::public.assignment_type,
          current_date, nullif(btrim(coalesce(p_note, '')), ''), auth.uid());
  if v_case.status = 'unassigned' then
    update cases set status = 'not_started' where id = p_case_id;
  end if;
end $$;

create or replace function public.unassign_case(p_case_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_names text; v_why text;
begin
  -- taking a case off its PMs: the admin, or the leader of every PM who holds it
  v_why := public.assign_refusal(p_case_id, null, false);
  if v_why is not null and exists (
       select 1 from assignments where case_id = p_case_id and to_date is null
       and assignment_type in ('current', 'shared')) then
    raise exception '%', v_why using errcode = '42501';
  end if;
  if not public.is_admin() and not exists (select 1 from public.my_led_team_ids()) then
    raise exception 'Only an admin or a team leader can unassign cases.' using errcode = '42501';
  end if;
  if length(btrim(coalesce(p_note, ''))) < 3 then
    raise exception 'Say why the case is unassigned.' using errcode = '23514';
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
end $$;

-- ---------------------------------------------------------------- the import
-- A new works case on a unit that already has a running case held by PMs goes
-- to those PMs when the import finishes: the same people are on that unit. The
-- running case is the most recently invoiced one. A new case on a unit with no
-- running case stays Unassigned (its team is read from its zone, above).
--
-- The stream is not asked for here: a case straight from iGouna has no paid
-- date yet, so no stream, and waiting for it would leave it with nobody.
alter table public.import_batches add column if not exists auto_assigned integer not null default 0;

create or replace function public.import_finish(p_batch_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_batch import_batches%rowtype;
  c record;
  v_from uuid;
  v_ref text;
  v_n integer;
  v_done integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can import.' using errcode = '42501';
  end if;
  select * into v_batch from import_batches where id = p_batch_id for update;
  if not found or v_batch.finished_at is not null then return; end if;

  for c in
    select n.id, n.unit_code from cases n
    where n.first_batch_id = p_batch_id and n.category = 'works' and n.status = 'unassigned'
      and public.zone_key(n.unit_code) is not null
      and not exists (select 1 from assignments a where a.case_id = n.id and a.to_date is null
                      and a.assignment_type in ('current', 'shared'))
  loop
    select s.id, coalesce(s.case_ref, s.unit_code) into v_from, v_ref
    from cases s
    where s.id <> c.id and lower(btrim(s.unit_code)) = lower(btrim(c.unit_code))
      and s.category = 'works' and s.record_class <> 'historic'
      and s.status in ('not_started', 'in_progress', 'hold')
      and s.first_batch_id is distinct from p_batch_id
      and exists (select 1 from assignments a join project_managers pm on pm.id = a.pm_id and pm.is_active
                  where a.case_id = s.id and a.to_date is null and a.assignment_type in ('current', 'shared'))
    order by s.invoice_date desc nulls last, s.created_at desc
    limit 1;
    continue when v_from is null;
    insert into assignments (case_id, pm_id, assignment_type, from_date, note, created_by)
    select c.id, a.pm_id, a.assignment_type, current_date,
           'Given by the import: same unit as the running case ' || v_ref, auth.uid()
    from assignments a join project_managers pm on pm.id = a.pm_id and pm.is_active
    where a.case_id = v_from and a.to_date is null and a.assignment_type in ('current', 'shared');
    get diagnostics v_n = row_count;
    if v_n > 0 then
      update cases set status = 'not_started' where id = c.id and status = 'unassigned';
      v_done := v_done + 1;
    end if;
    v_from := null;
  end loop;

  update import_batches set finished_at = now(), auto_assigned = v_done where id = p_batch_id;
end $$;
