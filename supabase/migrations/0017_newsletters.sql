-- Unit newsletters (roadmap item 9, docs/SPEC.md → thing 17).
--
-- Unit Newsletter Studio moves into the hub. Its own "units" and "quotations"
-- came from the follow-up sheet; here they come from the register:
--   newsletter_units       — what the owner sets per unit (names, clients,
--                            overrides, design, patch, thread…), keyed by units.id
--   newsletter_case_ticks  — which cases a unit's newsletter includes
--   newsletter_quotations  — a view over cases in the shape the newsletter
--                            engine expects (one row per open Works case)
--   newsletter_unit_index  — one row per unit that has a newsletter
-- The rest keeps the old tool's names and shapes: gantt_schedules (now per
-- case), gantt_activities, unit_photos (+ the private unit-photos bucket),
-- editions, edition_units, newsletter_templates, mail_settings,
-- pm_mail_routing.
--
-- Who: admins and viewers read everything; a PM reads and edits units where
-- they hold a current case. Editions, designs and mail wording: admin only.

-- ---------------------------------------------------------------- types
create type public.nl_stage as enum ('initiation', 'design', 'quotation', 'construction', 'handover');
create type public.gantt_tone as enum ('normal', 'attention');
create type public.edition_status as enum ('draft', 'exported', 'archived');
create type public.template_kind as enum ('timeline', 'photos', 'before_delivery');

-- A case belongs to the unit with the same code, ignoring case and outer
-- spaces (as the unit imports do). When no unit has that code exactly, a code
-- that differs only by dashes, dots or spaces ("UJ07" for "UJ-07") is used,
-- but only when it points to exactly one unit: "A-01" and "A-0-1" are
-- different units.
create or replace function public.unit_loose_key(p_code text)
returns text
language sql immutable
set search_path = public
as $$ select regexp_replace(lower(coalesce(p_code, '')), '[^a-z0-9]', '', 'g') $$;

create index if not exists units_loose_key on public.units (public.unit_loose_key(unit_code));

-- security definer: a plain lookup of a unit id, run once per case; checking
-- RLS inside it on every call made the newsletter reads 80 times slower.
create or replace function public.unit_id_for_code(p_code text)
returns uuid
language sql security definer stable
set search_path = public
as $$
  select coalesce(
    (select id from units where lower(btrim(unit_code)) = lower(btrim(p_code)) limit 1),
    (select min(id::text)::uuid from units where unit_loose_key(unit_code) = unit_loose_key(p_code)
     having count(*) = 1)
  )
$$;
revoke execute on function public.unit_id_for_code(text) from public, anon;
grant execute on function public.unit_id_for_code(text) to authenticated, service_role;

-- ---------------------------------------------------------------- access
-- Does the signed-in PM hold a current case on this unit?
create or replace function public.pm_holds_unit(p_unit_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1
    from assignments a
    join cases c on c.id = a.case_id
    where public.unit_id_for_code(c.unit_code) = p_unit_id
      and a.pm_id = public.current_pm_id()
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;

create or replace function public.can_read_nl_unit(p_unit_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select public.sees_all_cases() or public.pm_holds_unit(p_unit_id)
$$;

-- Viewers (role member) read only.
create or replace function public.can_write_nl_unit(p_unit_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select public.is_admin() or public.pm_holds_unit(p_unit_id)
$$;

create or replace function public.can_write_case(p_case_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select public.is_admin() or public.holds_case(p_case_id)
$$;

-- ---------------------------------------------------------------- per-unit settings
create table public.newsletter_units (
  unit_id uuid primary key references public.units (id) on delete cascade,
  -- null = the name suggested from zone + code
  display_name text check (display_name is null or char_length(display_name) between 1 and 200),
  -- null = follow the cases' client name / client email
  client_name text check (client_name is null or char_length(client_name) <= 300),
  client_emails text check (client_emails is null or char_length(client_emails) <= 2000),
  client_titles jsonb not null default '{}'::jsonb check (jsonb_typeof(client_titles) = 'object'),
  client_shown text[]
    check (client_shown is null or array_length(client_shown, 1) is null or array_length(client_shown, 1) <= 20),
  onedrive_folder_url text check (onedrive_folder_url is null or char_length(onedrive_folder_url) <= 2000),
  stage_override public.nl_stage,
  concerns_override jsonb,
  design_overrides jsonb,
  patch text check (patch is null or char_length(trim(patch)) between 1 and 60),
  patch_changed_at timestamptz,
  schedule_plan text check (schedule_plan is null or schedule_plan in ('photos_only', 'timeline')),
  paused_until date,
  thread_message_id text check (
    thread_message_id is null
    or (thread_message_id ~ '^<[^<>[:space:]]+@[^<>[:space:]]+>$' and char_length(thread_message_id) <= 998)
  ),
  thread_message_at timestamptz,
  poc_override numeric(5, 2) check (poc_override is null or (poc_override >= 0 and poc_override <= 100)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index newsletter_units_patch_idx on public.newsletter_units (lower(trim(patch)));
create trigger newsletter_units_updated_at
  before update on public.newsletter_units
  for each row execute function public.set_updated_at();

create or replace function public.touch_patch_changed_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.patch is not null then new.patch_changed_at := now(); end if;
  elsif new.patch is distinct from old.patch then
    new.patch_changed_at := now();
  end if;
  return new;
end
$$;
create trigger newsletter_units_patch_changed
  before insert or update on public.newsletter_units
  for each row execute function public.touch_patch_changed_at();

alter table public.newsletter_units enable row level security;
create policy newsletter_units_select on public.newsletter_units
  for select using (public.can_read_nl_unit(unit_id));
create policy newsletter_units_insert on public.newsletter_units
  for insert with check (public.can_write_nl_unit(unit_id));
create policy newsletter_units_update on public.newsletter_units
  for update using (public.can_write_nl_unit(unit_id)) with check (public.can_write_nl_unit(unit_id));

-- ---------------------------------------------------------------- case ticks
create table public.newsletter_case_ticks (
  case_id uuid primary key references public.cases (id) on delete cascade,
  include boolean not null,
  updated_at timestamptz not null default now()
);
create trigger newsletter_case_ticks_updated_at
  before update on public.newsletter_case_ticks
  for each row execute function public.set_updated_at();
alter table public.newsletter_case_ticks enable row level security;
create policy newsletter_case_ticks_select on public.newsletter_case_ticks
  for select using (public.can_see_case(case_id));
create policy newsletter_case_ticks_insert on public.newsletter_case_ticks
  for insert with check (public.can_write_case(case_id));
create policy newsletter_case_ticks_update on public.newsletter_case_ticks
  for update using (public.can_write_case(case_id)) with check (public.can_write_case(case_id));

-- ---------------------------------------------------------------- Gantt (one per case)
create table public.gantt_schedules (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null unique references public.cases (id) on delete cascade,
  row_label text not null default '' check (char_length(row_label) <= 120),
  -- the case's planned start / Max Contractual the schedule was built against
  source_start_date date,
  source_finish_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger gantt_schedules_updated_at
  before update on public.gantt_schedules
  for each row execute function public.set_updated_at();
alter table public.gantt_schedules enable row level security;
create policy gantt_schedules_select on public.gantt_schedules
  for select using (public.can_see_case(case_id));
create policy gantt_schedules_insert on public.gantt_schedules
  for insert with check (public.can_write_case(case_id));
create policy gantt_schedules_update on public.gantt_schedules
  for update using (public.can_write_case(case_id)) with check (public.can_write_case(case_id));
create policy gantt_schedules_delete on public.gantt_schedules
  for delete using (public.can_write_case(case_id));

create table public.gantt_activities (
  id uuid primary key default gen_random_uuid(),
  schedule_id uuid not null references public.gantt_schedules (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 300),
  start_date date not null,
  finish_date date not null,
  tone public.gantt_tone not null default 'normal',
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint gantt_activities_dates_ordered check (finish_date >= start_date)
);
create index gantt_activities_schedule_idx on public.gantt_activities (schedule_id, sort_order);
create trigger gantt_activities_updated_at
  before update on public.gantt_activities
  for each row execute function public.set_updated_at();

create or replace function public.case_of_schedule(p_schedule_id uuid)
returns uuid
language sql security definer stable
set search_path = public
as $$
  select case_id from gantt_schedules where id = p_schedule_id
$$;

alter table public.gantt_activities enable row level security;
create policy gantt_activities_select on public.gantt_activities
  for select using (public.can_see_case(public.case_of_schedule(schedule_id)));
create policy gantt_activities_insert on public.gantt_activities
  for insert with check (public.can_write_case(public.case_of_schedule(schedule_id)));
create policy gantt_activities_update on public.gantt_activities
  for update using (public.can_write_case(public.case_of_schedule(schedule_id)))
  with check (public.can_write_case(public.case_of_schedule(schedule_id)));
create policy gantt_activities_delete on public.gantt_activities
  for delete using (public.can_write_case(public.case_of_schedule(schedule_id)));

-- ---------------------------------------------------------------- photos
create table public.unit_photos (
  id uuid primary key default gen_random_uuid(),
  unit_id uuid not null references public.units (id) on delete cascade,
  source_url text check (source_url is null or char_length(source_url) between 1 and 2000),
  storage_path text,
  description text not null default '' check (char_length(description) <= 500),
  taken_at timestamptz,
  is_selected boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint unit_photos_has_a_source check (source_url is not null or storage_path is not null)
);
create index unit_photos_unit_idx on public.unit_photos (unit_id);
create index unit_photos_selected_idx on public.unit_photos (unit_id, sort_order) where is_selected;
create unique index unit_photos_source_url_key on public.unit_photos (unit_id, source_url) where source_url is not null;
create unique index unit_photos_storage_path_key on public.unit_photos (storage_path) where storage_path is not null;
create trigger unit_photos_updated_at
  before update on public.unit_photos
  for each row execute function public.set_updated_at();
alter table public.unit_photos enable row level security;
create policy unit_photos_select on public.unit_photos
  for select using (public.can_read_nl_unit(unit_id));
create policy unit_photos_insert on public.unit_photos
  for insert with check (public.can_write_nl_unit(unit_id));
create policy unit_photos_update on public.unit_photos
  for update using (public.can_write_nl_unit(unit_id)) with check (public.can_write_nl_unit(unit_id));
create policy unit_photos_delete on public.unit_photos
  for delete using (public.can_write_nl_unit(unit_id));

-- Files live under "<unit id>/…" in a private bucket, 10 MB each at most
-- (photos are shrunk in the browser to ~1–2 MB before upload).
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('unit-photos', 'unit-photos', false, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/avif', 'image/gif'])
on conflict (id) do nothing;

create or replace function public.storage_object_unit_id(object_name text)
returns uuid
language plpgsql immutable
set search_path = public
as $$
begin
  return split_part(object_name, '/', 1)::uuid;
exception when others then
  return null;
end
$$;

create policy unit_photos_objects_select on storage.objects
  for select using (bucket_id = 'unit-photos' and public.can_read_nl_unit(public.storage_object_unit_id(name)));
create policy unit_photos_objects_insert on storage.objects
  for insert with check (bucket_id = 'unit-photos' and public.can_write_nl_unit(public.storage_object_unit_id(name)));
create policy unit_photos_objects_update on storage.objects
  for update using (bucket_id = 'unit-photos' and public.can_write_nl_unit(public.storage_object_unit_id(name)));
create policy unit_photos_objects_delete on storage.objects
  for delete using (bucket_id = 'unit-photos' and public.can_write_nl_unit(public.storage_object_unit_id(name)));

-- ---------------------------------------------------------------- editions
create table public.editions (
  id uuid primary key default gen_random_uuid(),
  footer_label text not null default 'Bi-Weekly Newsletter' check (char_length(footer_label) between 1 and 120),
  footer_date date not null,
  status public.edition_status not null default 'draft',
  created_by uuid not null references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index editions_footer_date_idx on public.editions (footer_date desc);
create trigger editions_updated_at
  before update on public.editions
  for each row execute function public.set_updated_at();
alter table public.editions enable row level security;
create policy editions_select on public.editions
  for select using (auth.uid() is not null);
create policy editions_admin_insert on public.editions
  for insert with check (public.is_admin() and created_by = auth.uid());
create policy editions_admin_update on public.editions
  for update using (public.is_admin()) with check (public.is_admin());
create policy editions_admin_delete on public.editions
  for delete using (public.is_admin());

create table public.edition_units (
  id uuid primary key default gen_random_uuid(),
  edition_id uuid not null references public.editions (id) on delete cascade,
  unit_id uuid not null references public.units (id) on delete cascade,
  -- what was exported, frozen; photos are referenced by id, never copied
  snapshot jsonb,
  exported_at timestamptz,
  sent_at timestamptz,
  sent_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index edition_units_key on public.edition_units (edition_id, unit_id);
create index edition_units_unit_idx on public.edition_units (unit_id);
create trigger edition_units_updated_at
  before update on public.edition_units
  for each row execute function public.set_updated_at();
alter table public.edition_units enable row level security;
create policy edition_units_select on public.edition_units
  for select using (public.can_read_nl_unit(unit_id));
-- Exporting a unit (PM on own units) records it in the edition.
create policy edition_units_insert on public.edition_units
  for insert with check (public.can_write_nl_unit(unit_id));
create policy edition_units_update on public.edition_units
  for update using (public.can_write_nl_unit(unit_id)) with check (public.can_write_nl_unit(unit_id));
create policy edition_units_admin_delete on public.edition_units
  for delete using (public.is_admin());

-- ---------------------------------------------------------------- designs
create table public.newsletter_templates (
  kind public.template_kind primary key,
  overrides jsonb not null default '{}'::jsonb,
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger newsletter_templates_updated_at
  before update on public.newsletter_templates
  for each row execute function public.set_updated_at();
alter table public.newsletter_templates enable row level security;
create policy newsletter_templates_select on public.newsletter_templates
  for select using (auth.uid() is not null);
create policy newsletter_templates_admin_insert on public.newsletter_templates
  for insert with check (public.is_admin());
create policy newsletter_templates_admin_update on public.newsletter_templates
  for update using (public.is_admin()) with check (public.is_admin());
insert into public.newsletter_templates (kind) values ('timeline'), ('photos'), ('before_delivery');

-- ---------------------------------------------------------------- covering email
create table public.mail_settings (
  id boolean primary key default true check (id),
  subject_template text not null default '{unit} Newsletter'
    check (char_length(subject_template) between 1 and 300),
  body_template text not null default $default$Dear {firstname},
Kindly find attached the latest newsletter as of {date}.
{newsletter}
Should you have any questions or require further clarification, please do not hesitate to reach out to us.
Thank you for your continued trust and understanding.$default$
    check (char_length(body_template) between 1 and 8000),
  always_cc text[] not null default '{}'
    check (array_length(always_cc, 1) is null or array_length(always_cc, 1) <= 50),
  image_width_px integer not null default 500 check (image_width_px between 200 and 1400),
  signature_html text check (signature_html is null or char_length(signature_html) <= 4000),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger mail_settings_updated_at
  before update on public.mail_settings
  for each row execute function public.set_updated_at();
alter table public.mail_settings enable row level security;
create policy mail_settings_select on public.mail_settings
  for select using (auth.uid() is not null);
create policy mail_settings_admin_insert on public.mail_settings
  for insert with check (public.is_admin());
create policy mail_settings_admin_update on public.mail_settings
  for update using (public.is_admin()) with check (public.is_admin());
insert into public.mail_settings (id) values (true);

create table public.pm_mail_routing (
  id uuid primary key default gen_random_uuid(),
  pm_name text not null check (char_length(trim(pm_name)) between 1 and 200),
  cc_emails text[] not null default '{}'
    check (array_length(cc_emails, 1) is null or array_length(cc_emails, 1) <= 20),
  updated_by uuid references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index pm_mail_routing_name_key on public.pm_mail_routing (lower(trim(pm_name)));
create trigger pm_mail_routing_updated_at
  before update on public.pm_mail_routing
  for each row execute function public.set_updated_at();
alter table public.pm_mail_routing enable row level security;
create policy pm_mail_routing_select on public.pm_mail_routing
  for select using (auth.uid() is not null);
create policy pm_mail_routing_admin_insert on public.pm_mail_routing
  for insert with check (public.is_admin());
create policy pm_mail_routing_admin_update on public.pm_mail_routing
  for update using (public.is_admin()) with check (public.is_admin());
create policy pm_mail_routing_admin_delete on public.pm_mail_routing
  for delete using (public.is_admin());

-- ---------------------------------------------------------------- the cases, as the newsletter reads them
-- One row per Works case that is Active, not VOID or Cancelled, on a known
-- unit, and not Completed (or Completed in the last 30 days; a Completed case
-- with no finish date is old history). RLS on cases applies
-- (security_invoker): a PM sees only the cases they hold.
create view public.newsletter_quotations
with (security_invoker = true) as
select c.id,
       u.id as unit_id,
       c.case_ref,
       c.finance_system,
       coalesce(c.quotation_id::text, c.case_ref) as quote_number,
       c.invoice_id::text as invoice_number,
       -- the follow-up sheet's "Value Of Invoice" (DATA-DICTIONARY)
       coalesce(c.total_incl_vat_egp, 0) as invoice_value,
       coalesce(c.scope_of_work, c.service, '') as scope_of_work,
       least(greatest(coalesce(o.poc_current, 0), 0), 1) as progress,
       o.planned_start as planned_start_date,
       o.max_contractual as max_contractual_date,
       case
         when c.status = 'completed' then 'Completed'
         when coalesce(o.poc_current, 0) >= 1 then 'Completed'
         when c.status = 'hold' then 'Hold'
         when c.status = 'in_progress' then 'In Progress'
         else 'Not Started'
       end as project_status,
       c.status,
       c.notes,
       coalesce(t.include, c.status <> 'completed') as include_in_newsletter,
       c.stream,
       c.zone,
       c.client_name,
       c.client_email,
       o.pm_names as assigned_pm,
       o.bd_window_start,
       greatest(c.revised_finish, o.bd_window_end) as bd_expected_finish,
       u.delivery_date as contractual_delivery_date,
       o.bd_status,
       c.actual_finish,
       c.updated_at
from public.cases c
-- matched once per case (a join on the function would test every unit)
cross join lateral (select public.unit_id_for_code(c.unit_code) as unit_id) m
join public.units u on u.id = m.unit_id
join public.case_overview o on o.id = c.id
left join public.newsletter_case_ticks t on t.case_id = c.id
where c.category = 'works'
  and c.record_class = 'active'
  and c.status not in ('void', 'cancelled', 'fees')
  and (c.status <> 'completed' or c.actual_finish >= current_date - 30);

-- One row per unit with a newsletter, with the owner's settings.
create view public.newsletter_unit_index
with (security_invoker = true) as
select u.id as unit_id,
       u.unit_code,
       u.project,
       min(q.zone) as zone,
       bool_or(q.stream = 'after_delivery') as has_after_delivery,
       bool_or(q.stream = 'before_delivery') as has_before_delivery,
       string_agg(distinct q.assigned_pm, ' / ') as assigned_pm,
       count(*)::int as case_count,
       bool_and(q.project_status = 'Completed') as all_completed
from public.newsletter_quotations q
join public.units u on u.id = q.unit_id
group by u.id, u.unit_code, u.project;

-- ---------------------------------------------------------------- storage used (admin)
create or replace function public.storage_usage()
returns table (bucket text, files bigint, bytes bigint)
language plpgsql security definer stable
set search_path = public, storage
as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can see the storage used.' using errcode = '42501';
  end if;
  return query
    select o.bucket_id::text, count(*)::bigint,
           coalesce(sum((o.metadata ->> 'size')::bigint), 0)::bigint
    from storage.objects o
    group by o.bucket_id
    order by 1;
end
$$;
revoke execute on function public.storage_usage() from public, anon;
grant execute on function public.storage_usage() to authenticated;
