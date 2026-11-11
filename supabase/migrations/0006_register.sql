-- The extra-works register: cases, agreements, units, project managers,
-- assignments, POC updates, import batches and the change log.
--
-- Two fields are never merged (SPEC "Two fields that must never be merged"):
--   finance_system  GS = Gouna Services, RE = OD Real Estate (separate serials)
--   stream          after_delivery / before_delivery, set per case
--
-- Writes to cases, assignments and poc_updates happen ONLY through the
-- security-definer functions in 0007, so the field-level rules (PM cannot lower
-- a POC, an admin change needs a note) cannot be bypassed from the browser.

create type public.ew_stream as enum ('after_delivery', 'before_delivery');
create type public.case_category as enum ('works', 'fees');
create type public.fee_type as enum
  ('admin', 'design', 'land_utilization', 'storage', 'violation', 'other');
create type public.record_class as enum ('active', 'historic', 'backlog');
create type public.case_status as enum
  ('unassigned', 'not_started', 'in_progress', 'completed', 'hold', 'cancelled', 'void', 'fees');
create type public.assignment_type as enum ('current', 'previous', 'shared');

-- ---------------------------------------------------------------- project managers
create table public.project_managers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (char_length(name) between 1 and 120),
  is_active boolean not null default true,
  is_legacy boolean not null default false,
  team text,
  work_email text,
  name_variants text[] not null default '{}',
  profile_id uuid unique references public.profiles (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger project_managers_updated_at
  before update on public.project_managers
  for each row execute function public.set_updated_at();
alter table public.project_managers enable row level security;

create or replace function public.current_pm_id()
returns uuid
language sql security definer stable
set search_path = public
as $$
  select id from project_managers where profile_id = auth.uid() and is_active
$$;

-- "Sees everything": admins and viewers (role member). PMs do not.
create or replace function public.sees_all_cases()
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from profiles
    where id = auth.uid() and is_active and role in ('admin', 'member')
  )
$$;

create policy project_managers_select on public.project_managers
  for select using (auth.uid() is not null);
create policy project_managers_admin_insert on public.project_managers
  for insert with check (public.is_admin());
create policy project_managers_admin_update on public.project_managers
  for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- units
create table public.units (
  id uuid primary key default gen_random_uuid(),
  unit_code text not null unique,
  project text,
  built_up_area numeric,
  grace_period integer,
  contract_date date,
  delivery_date date,
  readiness_date date,
  snag_start_date date,
  handover_notice_date date,
  handover_date date,
  sales_status text,
  pm_status text,
  cr_status text,
  status text,
  manually_edited_fields text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create trigger units_updated_at
  before update on public.units
  for each row execute function public.set_updated_at();
alter table public.units enable row level security;
create policy units_select on public.units
  for select using (auth.uid() is not null);

-- ---------------------------------------------------------------- import batches
create table public.import_batches (
  id uuid primary key default gen_random_uuid(),
  file_name text not null,
  report_type text not null check (report_type in ('invoice_detail', 'invoice_summary', 'agreement')),
  finance_system text not null check (finance_system in ('GS', 'RE')),
  uploaded_by uuid references public.profiles (id),
  uploaded_at timestamptz not null default now(),
  finished_at timestamptz,
  rows_added integer not null default 0,
  rows_changed integer not null default 0,
  rows_unchanged integer not null default 0,
  rows_rejected integer not null default 0,
  rejected jsonb not null default '[]'::jsonb
);
alter table public.import_batches enable row level security;
create policy import_batches_admin_select on public.import_batches
  for select using (public.is_admin());

-- ---------------------------------------------------------------- cases
create table public.cases (
  id uuid primary key default gen_random_uuid(),
  finance_system text not null check (finance_system in ('GS', 'RE')),
  invoice_id bigint not null check (invoice_id > 0),
  case_ref text generated always as (finance_system || '-' || invoice_id::text) stored,
  quotation_id bigint,
  -- imported from iGouna
  invoice_date date,
  client_id bigint,
  client_name text,
  igouna_unit_id bigint,
  unit_code text,
  sector text,
  unit_type text,
  service text,
  subtotal_currency numeric,
  vat_currency numeric,
  total_currency numeric,
  rate numeric,
  discount numeric,
  amount_before_vat_egp numeric,
  total_incl_vat_egp numeric,
  -- agreement figures as iGouna reports them on the invoice; the subtotal is
  -- before tax and is what margin is measured against
  agreement_subtotal_egp numeric,
  agreement_total_egp numeric,
  igouna_completion_ratio numeric,
  igouna_completion_date date,
  in_igouna_report boolean not null default true,
  placeholder_invoice_number boolean not null default false,
  -- typed in the tool
  stream public.ew_stream,
  category public.case_category not null default 'works',
  fee_type public.fee_type,
  record_class public.record_class not null default 'active',
  status public.case_status not null default 'unassigned',
  -- the status exactly as the planning sheet had it, kept for reference
  sheet_status text,
  scope_of_work text,
  zone text,
  invoice_paid_on date,
  actual_start date,
  contractual_duration_days integer,
  duration_days integer,
  revised_finish date,
  contractual_revised_finish date,
  actual_finish date,
  ew_expected_finish date,
  client_email text,
  handover_email_status text,
  hold_reason text,
  action_required text,
  notes text,
  -- imported fields an admin changed by hand; imports report a difference
  -- instead of replacing these
  overridden_fields text[] not null default '{}',
  value_changed_flag boolean not null default false,
  first_batch_id uuid references public.import_batches (id),
  last_batch_id uuid references public.import_batches (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (finance_system, invoice_id),
  check ((category = 'fees') = (fee_type is not null))
);
create index cases_status_idx on public.cases (status);
create index cases_class_idx on public.cases (record_class);
create index cases_unit_idx on public.cases (unit_code);
create index cases_quotation_idx on public.cases (finance_system, quotation_id);
create index cases_ref_idx on public.cases (case_ref);
create trigger cases_updated_at
  before update on public.cases
  for each row execute function public.set_updated_at();
alter table public.cases enable row level security;

-- Admin-only money: dry cost. Margin is derived from it in a view, so a PM
-- cannot read either at the database level.
create table public.case_financials (
  case_id uuid primary key references public.cases (id),
  dry_cost_egp numeric,
  dry_cost_before_tax_egp numeric,
  dry_cost_source text not null default 'none'
    check (dry_cost_source in ('igouna', 'agreement_total', 'manual', 'none')),
  updated_at timestamptz not null default now()
);
create trigger case_financials_updated_at
  before update on public.case_financials
  for each row execute function public.set_updated_at();
alter table public.case_financials enable row level security;
create policy case_financials_admin_select on public.case_financials
  for select using (public.is_admin());

-- ---------------------------------------------------------------- assignments
create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id),
  pm_id uuid not null references public.project_managers (id),
  assignment_type public.assignment_type not null default 'current',
  from_date date,
  to_date date,
  inferred boolean not null default false,
  note text,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default now()
);
create index assignments_case_idx on public.assignments (case_id);
create index assignments_pm_idx on public.assignments (pm_id) where to_date is null;
alter table public.assignments enable row level security;

-- Does the signed-in person hold this case now?
create or replace function public.holds_case(p_case_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select exists (
    select 1 from assignments a
    where a.case_id = p_case_id
      and a.pm_id = public.current_pm_id()
      and a.assignment_type in ('current', 'shared')
      and a.to_date is null
  )
$$;

create or replace function public.can_see_case(p_case_id uuid)
returns boolean
language sql security definer stable
set search_path = public
as $$
  select public.sees_all_cases() or public.holds_case(p_case_id)
$$;

create policy cases_select on public.cases
  for select using (public.sees_all_cases() or public.holds_case(id));
create policy assignments_select on public.assignments
  for select using (public.can_see_case(case_id));

-- ---------------------------------------------------------------- agreements
create table public.agreements (
  id uuid primary key default gen_random_uuid(),
  finance_system text not null check (finance_system in ('GS', 'RE')),
  agreement_id bigint not null,
  invoice_id bigint,
  case_id uuid references public.cases (id),
  quotation_id bigint,
  subcontract_serial text,
  job_number text,
  subcontractor text,
  engineer text,
  period_days integer,
  agreement_date date,
  currency text,
  rate numeric,
  total numeric,
  last_batch_id uuid references public.import_batches (id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (finance_system, agreement_id)
);
create index agreements_case_idx on public.agreements (case_id);
create index agreements_invoice_idx on public.agreements (finance_system, invoice_id);
create trigger agreements_updated_at
  before update on public.agreements
  for each row execute function public.set_updated_at();
alter table public.agreements enable row level security;
create policy agreements_select on public.agreements
  for select using (
    public.sees_all_cases() or (case_id is not null and public.holds_case(case_id))
  );

-- ---------------------------------------------------------------- POC updates
-- Append-only: corrections are new rows. The latest row (by entered_at) is the
-- case's current cumulative POC.
create table public.poc_updates (
  id uuid primary key default gen_random_uuid(),
  case_id uuid not null references public.cases (id),
  week_start date not null,
  poc numeric(6, 4) not null check (poc >= 0 and poc <= 1),
  reason text,
  source text not null default 'tool' check (source in ('tool', 'migration')),
  entered_by uuid references public.profiles (id),
  -- clock time, not transaction time: two entries in one transaction still order
  entered_at timestamptz not null default clock_timestamp()
);
create index poc_updates_case_idx on public.poc_updates (case_id, entered_at desc);
alter table public.poc_updates enable row level security;
create policy poc_updates_select on public.poc_updates
  for select using (public.can_see_case(case_id));

create or replace function public.forbid_poc_rewrite()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  raise exception 'POC history is append-only. Record a new figure instead.'
    using errcode = '42501';
end
$$;
create trigger poc_updates_append_only
  before update or delete on public.poc_updates
  for each row execute function public.forbid_poc_rewrite();

-- ---------------------------------------------------------------- change log
create table public.change_log (
  id uuid primary key default gen_random_uuid(),
  table_name text not null,
  record_id uuid not null,
  field text not null,
  old_value text,
  new_value text,
  note text not null check (char_length(btrim(note)) >= 3),
  changed_by uuid references public.profiles (id),
  changed_at timestamptz not null default now()
);
create index change_log_record_idx on public.change_log (record_id, changed_at desc);
alter table public.change_log enable row level security;
create policy change_log_admin_select on public.change_log
  for select using (public.is_admin());
create trigger change_log_append_only
  before update or delete on public.change_log
  for each row execute function public.forbid_poc_rewrite();

-- ---------------------------------------------------------------- reading views
-- security_invoker: the views apply the caller's RLS on the tables beneath.

create view public.case_latest_poc
with (security_invoker = true) as
select distinct on (p.case_id)
  p.case_id,
  p.poc as poc_current,
  p.week_start as poc_week_start,
  p.entered_at as poc_entered_at,
  lag_poc.poc as poc_previous
from public.poc_updates p
left join lateral (
  select q.poc from public.poc_updates q
  where q.case_id = p.case_id and q.entered_at < p.entered_at
  order by q.entered_at desc limit 1
) lag_poc on true
order by p.case_id, p.entered_at desc;

create view public.case_agreement_totals
with (security_invoker = true) as
with per_contractor as (
  select case_id, subcontractor,
         sum(total * coalesce(rate, 1)) as contractor_total,
         string_agg(subcontract_serial, ', ' order by agreement_id) as serials
  from public.agreements
  where case_id is not null
  group by case_id, subcontractor
),
ranked as (
  select *, row_number() over (partition by case_id order by contractor_total desc nulls last, subcontractor) as rn
  from per_contractor
)
select r.case_id,
       t.agreement_value_egp,
       t.agreement_count,
       r.subcontractor as contractor,
       r.serials as contractor_serials
from ranked r
join (
  select case_id, sum(total * coalesce(rate, 1)) as agreement_value_egp, count(*) as agreement_count
  from public.agreements where case_id is not null group by case_id
) t using (case_id)
where r.rn = 1;

create view public.case_current_pms
with (security_invoker = true) as
select a.case_id,
       string_agg(pm.name, ' / ' order by a.assignment_type, pm.name) as pm_names,
       array_agg(pm.id) as pm_ids
from public.assignments a
join public.project_managers pm on pm.id = a.pm_id
where a.to_date is null and a.assignment_type in ('current', 'shared')
group by a.case_id;

create view public.case_overview
with (security_invoker = true) as
select c.*,
       lp.poc_current,
       lp.poc_previous,
       lp.poc_week_start,
       lp.poc_entered_at,
       at.agreement_value_egp,
       at.agreement_count,
       at.contractor,
       at.contractor_serials,
       cp.pm_names,
       cp.pm_ids,
       case when c.category = 'works' and c.amount_before_vat_egp is not null
            then (1 - coalesce(lp.poc_current, 0)) * c.amount_before_vat_egp end as backlog_egp
from public.cases c
left join public.case_latest_poc lp on lp.case_id = c.id
left join public.case_agreement_totals at on at.case_id = c.id
left join public.case_current_pms cp on cp.case_id = c.id;

-- Admin-only: rows exist only for callers who can read case_financials.
create view public.case_margins
with (security_invoker = true) as
select f.case_id,
       f.dry_cost_egp,
       f.dry_cost_source,
       c.amount_before_vat_egp,
       at.agreement_value_egp,
       -- before tax on both sides; falls back to the agreement report's
       -- tax-inclusive total only when iGouna gave no subtotal
       case when c.amount_before_vat_egp > 0
                 and coalesce(c.agreement_subtotal_egp, at.agreement_value_egp) is not null
            then (c.amount_before_vat_egp - coalesce(c.agreement_subtotal_egp, at.agreement_value_egp))
                 / c.amount_before_vat_egp end as margin,
       case when c.amount_before_vat_egp > 0 and f.dry_cost_egp is not null
            then (c.amount_before_vat_egp - f.dry_cost_egp) / c.amount_before_vat_egp end as target_margin
from public.case_financials f
join public.cases c on c.id = f.case_id
left join public.case_agreement_totals at on at.case_id = f.case_id;

-- Project managers with their case counts and linked login, for the admin list.
create view public.pm_overview
with (security_invoker = true) as
select pm.*,
       pr.full_name as login_name,
       pr.email as login_email,
       coalesce(k.open_cases, 0) as open_cases,
       coalesce(k.held_cases, 0) as held_cases,
       coalesce(k.previous_cases, 0) as previous_cases
from public.project_managers pm
left join public.profiles pr on pr.id = pm.profile_id
left join (
  select a.pm_id,
         count(*) filter (where a.to_date is null and a.assignment_type in ('current', 'shared')
                          and c.record_class <> 'historic'
                          and c.status in ('unassigned', 'not_started', 'in_progress', 'hold')) as open_cases,
         count(*) filter (where a.to_date is null and a.assignment_type in ('current', 'shared')) as held_cases,
         count(*) filter (where a.assignment_type = 'previous') as previous_cases
  from public.assignments a
  join public.cases c on c.id = a.case_id
  group by a.pm_id
) k on k.pm_id = pm.id;

-- The access helpers are for signed-in callers only.
revoke execute on function public.current_pm_id() from public, anon;
revoke execute on function public.sees_all_cases() from public, anon;
revoke execute on function public.holds_case(uuid) from public, anon;
revoke execute on function public.can_see_case(uuid) from public, anon;
grant execute on function public.current_pm_id() to authenticated, service_role;
grant execute on function public.sees_all_cases() to authenticated, service_role;
grant execute on function public.holds_case(uuid) to authenticated, service_role;
grant execute on function public.can_see_case(uuid) to authenticated, service_role;
