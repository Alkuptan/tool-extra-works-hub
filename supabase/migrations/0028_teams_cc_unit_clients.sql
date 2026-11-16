-- 0028_teams_cc_unit_clients
-- (1) Teams and their leaders, and one CC list for every email the tool
--     prepares (docs/SPEC.md → thing 16, plan 019, DECISIONS 0038).
-- (2) A unit's client name and emails, kept on the unit and used everywhere
--     (plan 019, DECISIONS 0039).
-- Additive only. One new table (teams), with RLS in this file.

-- ---------------------------------------------------------------- teams
-- A team is a name PMs carry (project_managers.team) plus who leads it. The
-- leader need not be a PM. Used for one thing: the leader is copied on every
-- email the tool prepares for a PM of the team. Team mates are not copied on
-- each other's emails.
create table public.teams (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 80),
  leader_name text check (leader_name is null or char_length(btrim(leader_name)) <= 120),
  leader_email text check (leader_email is null or leader_email ~* '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$'),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index teams_name_key on public.teams (lower(btrim(name)));
create trigger teams_updated_at
  before update on public.teams
  for each row execute function public.set_updated_at();
alter table public.teams enable row level security;
-- Anyone signed in reads them: preparing an email on a case needs the leader.
create policy teams_select on public.teams
  for select using (auth.uid() is not null);
create policy teams_admin_insert on public.teams
  for insert with check (public.is_admin());
create policy teams_admin_update on public.teams
  for update using (public.is_admin()) with check (public.is_admin());
create policy teams_admin_delete on public.teams
  for delete using (public.is_admin());

-- The teams PMs already carry.
insert into public.teams (name)
select distinct btrim(team) from public.project_managers
where nullif(btrim(team), '') is not null
on conflict do nothing;

-- Their leaders, read from the newsletter's per-PM CC rules: the address most
-- of a team's PMs copy that is not their own.
update public.teams t
set leader_email = (
  select lower(e)
  from public.project_managers pm
  join public.pm_mail_routing r on lower(btrim(r.pm_name)) = lower(btrim(pm.name))
  cross join lateral unnest(r.cc_emails) e
  where lower(btrim(pm.team)) = lower(btrim(t.name))
    and lower(e) <> lower(coalesce(pm.work_email, ''))
    and e ~* '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$'
  group by lower(e)
  order by count(*) desc, lower(e)
  limit 1
);
update public.teams t
set leader_name = (select pm.name from public.project_managers pm
                   where lower(pm.work_email) = lower(t.leader_email) order by pm.is_active desc limit 1)
where t.leader_email is not null;

-- ---------------------------------------------------------------- one CC list for every email
-- Kept in app_settings (admin-only update, 0012). It starts as the
-- newsletter's "always copy" list, which is no longer edited there.
insert into public.app_settings (key, value)
select 'email_cc', coalesce((select to_jsonb(always_cc) from public.mail_settings limit 1), '[]'::jsonb)
on conflict (key) do nothing;

-- ---------------------------------------------------------------- a unit's client
-- Typed on the Units page or uploaded from its template. Once a unit has
-- them, every case of the unit carries them and an import never replaces or
-- questions them; a unit without them follows iGouna, as before.
alter table public.units add column if not exists client_name text;
alter table public.units add column if not exists client_emails text;

-- Semicolon-separated addresses, tidied: "a@x.com ; b@y.com" -> "a@x.com; b@y.com".
create or replace function public.tidy_emails(p text) returns text
language sql immutable as $$
  select nullif(string_agg(btrim(e), '; ' order by ord), '')
  from regexp_split_to_table(coalesce(p, ''), '[;,\n]') with ordinality as t(e, ord)
  where btrim(e) <> ''
$$;

-- Every case takes its unit's client, when the unit has one.
create or replace function public.cases_take_unit_client() returns trigger
language plpgsql security definer
set search_path = public
as $$
declare v_name text; v_emails text;
begin
  if new.unit_code is null then return new; end if;
  select u.client_name, u.client_emails into v_name, v_emails
  from units u
  where (u.client_name is not null or u.client_emails is not null)
    and (lower(btrim(u.unit_code)) = lower(btrim(new.unit_code))
         or public.unit_loose_key(u.unit_code) = public.unit_loose_key(new.unit_code))
  order by (lower(btrim(u.unit_code)) = lower(btrim(new.unit_code))) desc
  limit 1;
  if v_name is not null then new.client_name := v_name; end if;
  if v_emails is not null then new.client_email := v_emails; end if;
  return new;
end
$$;
create trigger cases_unit_client
  before insert or update of unit_code, client_name, client_email on public.cases
  for each row execute function public.cases_take_unit_client();

-- Sets (or clears) a unit's client and carries it to the unit's cases.
-- A blank clears that part: the cases keep what they have and follow iGouna
-- again from the next import.
create or replace function public.set_unit_client(p_unit_id uuid, p_name text, p_emails text, p_note text)
returns integer
language plpgsql security definer
set search_path = public
as $$
declare
  v_unit units%rowtype;
  v_name text := nullif(btrim(coalesce(p_name, '')), '');
  v_emails text := public.tidy_emails(p_emails);
  e text;
  v_n integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change a unit''s client.' using errcode = '42501';
  end if;
  select * into v_unit from units where id = p_unit_id for update;
  if not found then raise exception 'Unit not found.' using errcode = 'P0002'; end if;
  if v_emails is not null then
    foreach e in array string_to_array(v_emails, '; ') loop
      if e !~* '^[^@\s;,]+@[^@\s;,]+\.[^@\s;,]+$' then
        raise exception '"%" is not an email address (unit %).', e, v_unit.unit_code using errcode = '23514';
      end if;
    end loop;
  end if;
  if v_unit.client_name is distinct from v_name then
    perform public.write_change('units', p_unit_id, 'client_name', v_unit.client_name, v_name, p_note);
  end if;
  if v_unit.client_emails is distinct from v_emails then
    perform public.write_change('units', p_unit_id, 'client_emails', v_unit.client_emails, v_emails, p_note);
  end if;
  update units set client_name = v_name, client_emails = v_emails where id = p_unit_id;
  -- touch the unit's cases: the trigger above writes the client onto each
  update cases c set client_name = c.client_name
  where (v_name is not null or v_emails is not null)
    and (lower(btrim(c.unit_code)) = lower(btrim(v_unit.unit_code))
         or public.unit_loose_key(c.unit_code) = public.unit_loose_key(v_unit.unit_code));
  get diagnostics v_n = row_count;
  return v_n;
end
$$;
revoke execute on function public.set_unit_client(uuid, text, text, text) from public, anon;
grant execute on function public.set_unit_client(uuid, text, text, text) to authenticated;

-- The filled template: [{unit_code, client_name, client_emails}], all or
-- nothing. A unit code the register does not know stops the upload and is named.
create or replace function public.set_unit_clients(p_rows jsonb, p_note text)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare r jsonb; v_id uuid; v_units integer := 0; v_cases integer := 0;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change a unit''s client.' using errcode = '42501';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  if jsonb_array_length(p_rows) > 7000 then
    raise exception 'Too many rows in one upload.' using errcode = '23514';
  end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    select id into v_id from units where lower(btrim(unit_code)) = lower(btrim(r ->> 'unit_code')) limit 1;
    if v_id is null then
      raise exception 'Unit "%" is not in the Units list.', r ->> 'unit_code' using errcode = '23514';
    end if;
    v_cases := v_cases + public.set_unit_client(v_id, r ->> 'client_name', r ->> 'client_emails', p_note);
    v_units := v_units + 1;
  end loop;
  return jsonb_build_object('units', v_units, 'cases', v_cases);
end
$$;
revoke execute on function public.set_unit_clients(jsonb, text) from public, anon;
grant execute on function public.set_unit_clients(jsonb, text) to authenticated;

-- What the template starts from: every unit that has a case or a client, with
-- the unit's own client where set, else what its cases say (iGouna's name, the
-- email typed on a case). `own` tells the two apart.
create or replace function public.unit_clients_sheet() returns jsonb
language sql security definer stable
set search_path = public
as $$
  -- the cases are read once and grouped by unit, then joined: a lookup per
  -- unit would scan every case 5,900 times
  with k as (
    select lower(btrim(c.unit_code)) as code,
           (array_agg(c.client_name order by c.invoice_date desc nulls last)
              filter (where c.client_name is not null))[1] as client_name,
           (array_agg(c.client_email order by c.invoice_date desc nulls last)
              filter (where c.client_email is not null))[1] as client_email
    from cases c
    where c.unit_code is not null
    group by 1
  )
  select case when not public.is_admin() then '[]'::jsonb else coalesce((
    select jsonb_agg(jsonb_build_object(
             'unit_code', u.unit_code,
             'client_name', coalesce(u.client_name, k.client_name),
             'client_emails', coalesce(u.client_emails, k.client_email),
             'own', (u.client_name is not null or u.client_emails is not null))
           order by u.unit_code)
    from units u
    left join k on k.code = lower(btrim(u.unit_code))
    where k.code is not null or u.client_name is not null or u.client_emails is not null
  ), '[]'::jsonb) end
$$;
revoke execute on function public.unit_clients_sheet() from public, anon;
grant execute on function public.unit_clients_sheet() to authenticated;
