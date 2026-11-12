-- Contractor targets (docs/SPEC.md → thing 18). Per contractor agreement:
-- the contractor's invoiced progress (uploaded monthly from a template the
-- tool produces) and a month-end target, proposed from the PM's target on the
-- same case, editable, then issued. Targets are cumulative fractions (0.6 =
-- 60%); amounts are agreement value in EGP.

-- ---------------------------------------------------------------- the contractor's site engineer
alter table public.agreements add column if not exists site_engineer text
  check (site_engineer is null or char_length(site_engineer) <= 120);

-- An agreement's value in EGP (a few are in euros or dollars, with a rate).
create or replace function public.agreement_value_egp(p_total numeric, p_currency text, p_rate numeric)
returns numeric
language sql immutable
set search_path = public
as $$
  select coalesce(p_total, 0) *
         case when upper(coalesce(p_currency, 'EGP')) in ('EGP', 'LE') then 1 else coalesce(p_rate, 1) end
$$;

-- ---------------------------------------------------------------- progress from the contractor's invoices
create table public.contractor_progress_uploads (
  id uuid primary key default gen_random_uuid(),
  file_name text not null check (char_length(file_name) between 1 and 300),
  uploaded_by uuid default auth.uid() references public.profiles (id),
  uploaded_at timestamptz not null default now(),
  rows_in_file integer not null default 0,
  agreements_changed integer not null default 0,
  engineers_changed integer not null default 0
);
alter table public.contractor_progress_uploads enable row level security;
create policy contractor_progress_uploads_select on public.contractor_progress_uploads
  for select using ((select public.is_admin()));

-- Append-only; the latest row (by entered_at) is the agreement's progress.
create table public.agreement_progress (
  id uuid primary key default gen_random_uuid(),
  agreement_id uuid not null references public.agreements (id),
  poc numeric(6, 4) not null check (poc >= 0 and poc <= 1),
  invoice_no text check (invoice_no is null or char_length(invoice_no) <= 60),
  invoice_date date,
  upload_id uuid references public.contractor_progress_uploads (id),
  note text check (note is null or char_length(note) <= 300),
  entered_by uuid default auth.uid() references public.profiles (id),
  entered_at timestamptz not null default clock_timestamp()
);
create index agreement_progress_agreement_idx on public.agreement_progress (agreement_id, entered_at desc);
alter table public.agreement_progress enable row level security;
create policy agreement_progress_select on public.agreement_progress
  for select using (
    -- the agreements' own RLS decides who sees which
    exists (select 1 from public.agreements a where a.id = agreement_progress.agreement_id)
  );

create view public.agreement_latest_progress
with (security_invoker = true) as
select distinct on (p.agreement_id) p.agreement_id, p.poc, p.invoice_no, p.invoice_date, p.entered_at
from public.agreement_progress p
order by p.agreement_id, p.entered_at desc;

-- Open agreements: on a Works case that is Active and not VOID / Cancelled /
-- Fees, and either the case is not finished or the contractor is below 100%.
create view public.contractor_agreements
with (security_invoker = true) as
select a.id as agreement_id,
       a.finance_system,
       coalesce(a.subcontract_serial, a.agreement_id::text) as agreement_ref,
       a.subcontractor as contractor,
       a.site_engineer,
       public.agreement_value_egp(a.total, a.currency, a.rate) as value_egp,
       a.case_id,
       c.case_ref,
       c.unit_code,
       coalesce(c.scope_of_work, c.service) as scope,
       c.status as case_status,
       c.stream,
       coalesce(lp.poc, 0) as progress,
       lp.invoice_no,
       lp.invoice_date,
       lp.entered_at as progress_at
from public.agreements a
join public.cases c on c.id = a.case_id
left join public.agreement_latest_progress lp on lp.agreement_id = a.id
where c.category = 'works'
  and c.record_class = 'active'
  and c.status not in ('void', 'cancelled', 'fees')
  and coalesce(lp.poc, 0) < 1
  and (c.status <> 'completed' or lp.poc is not null)
  and public.agreement_value_egp(a.total, a.currency, a.rate) > 0;

-- The admin's template, checked: what an upload would change. Rows:
-- [{agreement_id, poc (0–1), invoice_no?, invoice_date?, site_engineer?}].
create or replace function public.contractor_progress_preview(p_rows jsonb)
returns jsonb
language plpgsql security definer stable
set search_path = public
as $$
declare
  v_out jsonb;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can upload contractor progress.' using errcode = '42501';
  end if;
  with r as (
    select (x ->> 'agreement_id')::uuid as agreement_id,
           nullif(x ->> 'poc', '')::numeric as poc,
           nullif(btrim(x ->> 'site_engineer'), '') as site_engineer
    from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x
  ),
  j as (
    select r.*, a.id is not null as known,
           coalesce(lp.poc, 0) as before_poc,
           a.site_engineer as before_engineer,
           coalesce(a.subcontract_serial, a.agreement_id::text) as ref,
           c.unit_code
    from r
    left join agreements a on a.id = r.agreement_id
    left join cases c on c.id = a.case_id
    left join agreement_latest_progress lp on lp.agreement_id = r.agreement_id
  )
  select jsonb_build_object(
    'rows', (select count(*) from j),
    'unknown', (select count(*) from j where not known),
    'progress_changed', (select count(*) from j where known and poc is not null and poc <> before_poc),
    'lower', (select coalesce(jsonb_agg(jsonb_build_object('ref', ref, 'unit', unit_code, 'before', before_poc, 'after', poc)), '[]')
              from j where known and poc is not null and poc < before_poc),
    'engineers_changed', (select count(*) from j where known and site_engineer is not null
                           and site_engineer is distinct from before_engineer),
    'invalid', (select count(*) from j where poc is not null and (poc < 0 or poc > 1))
  ) into v_out;
  return v_out;
end $$;

create or replace function public.contractor_progress_apply(p_file_name text, p_rows jsonb)
returns jsonb
language plpgsql security definer
set search_path = public
as $$
declare
  v_upload uuid;
  v_changed integer;
  v_eng integer;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can upload contractor progress.' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_array_elements(coalesce(p_rows, '[]'::jsonb)) x
             where nullif(x ->> 'poc', '')::numeric not between 0 and 1) then
    raise exception 'A progress figure must be between 0%% and 100%%.' using errcode = '23514';
  end if;
  insert into contractor_progress_uploads (file_name, rows_in_file)
  values (left(coalesce(nullif(btrim(p_file_name), ''), 'upload'), 300), jsonb_array_length(coalesce(p_rows, '[]'::jsonb)))
  returning id into v_upload;

  with r as (
    select (x ->> 'agreement_id')::uuid as agreement_id,
           nullif(x ->> 'poc', '')::numeric as poc,
           nullif(btrim(x ->> 'invoice_no'), '') as invoice_no,
           nullif(x ->> 'invoice_date', '')::date as invoice_date
    from jsonb_array_elements(p_rows) x
  ), ins as (
    insert into agreement_progress (agreement_id, poc, invoice_no, invoice_date, upload_id)
    select r.agreement_id, r.poc, r.invoice_no, r.invoice_date, v_upload
    from r
    join agreements a on a.id = r.agreement_id
    left join agreement_latest_progress lp on lp.agreement_id = r.agreement_id
    where r.poc is not null and r.poc is distinct from lp.poc
    returning 1
  )
  select count(*) into v_changed from ins;

  with r as (
    select (x ->> 'agreement_id')::uuid as agreement_id, nullif(btrim(x ->> 'site_engineer'), '') as site_engineer
    from jsonb_array_elements(p_rows) x
  ), upd as (
    update agreements a set site_engineer = left(r.site_engineer, 120)
    from r
    where a.id = r.agreement_id and r.site_engineer is not null
      and r.site_engineer is distinct from a.site_engineer
    returning 1
  )
  select count(*) into v_eng from upd;

  update contractor_progress_uploads
     set agreements_changed = v_changed, engineers_changed = v_eng
   where id = v_upload;
  return jsonb_build_object('progress_changed', v_changed, 'engineers_changed', v_eng);
end $$;

-- ---------------------------------------------------------------- monthly targets
create table public.contractor_target_months (
  month date primary key check (extract(day from month) = 1),
  status text not null default 'draft' check (status in ('draft', 'issued')),
  generation integer not null default 0,
  generated_at timestamptz,
  generated_by uuid references public.profiles (id),
  issued_at timestamptz,
  issued_by uuid references public.profiles (id)
);
alter table public.contractor_target_months enable row level security;
create policy contractor_target_months_select on public.contractor_target_months
  for select using (auth.uid() is not null);

create table public.contractor_targets (
  month date not null references public.contractor_target_months (month),
  generation integer not null,
  agreement_id uuid not null references public.agreements (id),
  case_id uuid not null references public.cases (id),
  contractor text,
  site_engineer text,
  value_egp numeric not null,
  current_poc numeric not null,
  -- cumulative month-end target, from the PM's target on the case
  proposal_pct numeric not null,
  override_pct numeric check (override_pct is null or (override_pct >= 0 and override_pct <= 1)),
  override_note text,
  override_by uuid references public.profiles (id),
  final_pct numeric generated always as (coalesce(override_pct, proposal_pct)) stored,
  primary key (month, generation, agreement_id)
);
create index contractor_targets_case_idx on public.contractor_targets (case_id);
alter table public.contractor_targets enable row level security;
create policy contractor_targets_select on public.contractor_targets
  for select using (
    (select public.sees_all_cases())
    or (public.holds_case(case_id)
        and exists (select 1 from public.contractor_target_months m
                    where m.month = contractor_targets.month and m.status = 'issued'))
  );

create or replace function public.assert_contractor_month_open(p_month date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change contractor targets.' using errcode = '42501';
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Choose a month.' using errcode = '23514';
  end if;
  if exists (select 1 from contractor_target_months where month = p_month and status = 'issued') then
    raise exception 'This month has been issued and can no longer change.' using errcode = '23514';
  end if;
end $$;

-- Proposal: the PM's month-end target on the case (its progress then plus
-- this month's target), never below what the contractor has invoiced. With
-- no PM target, the contractor's current progress (nothing to add).
create or replace function public.generate_contractor_targets(p_month date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_gen integer;
  v_n integer;
begin
  perform public.assert_contractor_month_open(p_month);
  insert into contractor_target_months (month, generation, generated_at, generated_by)
  values (p_month, 1, now(), auth.uid())
  on conflict (month) do update
    set generation = contractor_target_months.generation + 1, generated_at = now(), generated_by = auth.uid()
  returning generation into v_gen;

  insert into contractor_targets (month, generation, agreement_id, case_id, contractor, site_engineer,
                                  value_egp, current_poc, proposal_pct)
  select p_month, v_gen, ca.agreement_id, ca.case_id, ca.contractor, ca.site_engineer, ca.value_egp, ca.progress,
         greatest(ca.progress, least(1, coalesce(pm.target_poc, ca.progress)))
  from contractor_agreements ca
  left join lateral (
    select t.current_poc + t.final_pct as target_poc
    from case_targets t
    join target_months m on m.month = t.month and m.generation = t.generation
    where t.month = p_month and t.case_id = ca.case_id
  ) pm on true;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

create or replace function public.override_contractor_target(p_month date, p_agreement_id uuid, p_pct numeric, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_contractor_month_open(p_month);
  if p_pct is not null and (p_pct < 0 or p_pct > 1) then
    raise exception 'A target must be between 0%% and 100%%.' using errcode = '23514';
  end if;
  if p_pct is not null and (p_note is null or char_length(btrim(p_note)) < 3) then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  update contractor_targets
     set override_pct = p_pct, override_note = nullif(btrim(coalesce(p_note, '')), ''), override_by = auth.uid()
   where month = p_month and agreement_id = p_agreement_id
     and generation = (select generation from contractor_target_months where month = p_month);
  if not found then raise exception 'That agreement has no target this month.' using errcode = 'P0002'; end if;
end $$;

create or replace function public.issue_contractor_targets(p_month date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_contractor_month_open(p_month);
  if not exists (select 1 from contractor_targets t join contractor_target_months m
                   on m.month = t.month and m.generation = t.generation where t.month = p_month) then
    raise exception 'Generate the targets first.' using errcode = '23514';
  end if;
  update contractor_target_months set status = 'issued', issued_at = now(), issued_by = auth.uid()
   where month = p_month;
end $$;

-- The month's targets (latest generation), with the progress invoiced since.
create view public.contractor_month_targets
with (security_invoker = true) as
select t.month, t.agreement_id, t.case_id, t.contractor, t.site_engineer, t.value_egp,
       t.current_poc, t.proposal_pct, t.override_pct, t.override_note, t.final_pct,
       greatest(0, t.final_pct - t.current_poc) * t.value_egp as target_egp,
       coalesce(lp.poc, t.current_poc) as progress_now,
       greatest(0, least(t.final_pct, coalesce(lp.poc, t.current_poc)) - t.current_poc) * t.value_egp as achieved_egp,
       m.status as month_status,
       coalesce(a.subcontract_serial, a.agreement_id::text) as agreement_ref,
       a.finance_system,
       c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service) as scope,
       cp.pm_names
from public.contractor_targets t
join public.contractor_target_months m on m.month = t.month and m.generation = t.generation
join public.agreements a on a.id = t.agreement_id
join public.cases c on c.id = t.case_id
left join public.agreement_latest_progress lp on lp.agreement_id = t.agreement_id
left join public.case_current_pms cp on cp.case_id = t.case_id;

revoke execute on function public.contractor_progress_preview(jsonb) from public, anon;
revoke execute on function public.contractor_progress_apply(text, jsonb) from public, anon;
revoke execute on function public.generate_contractor_targets(date) from public, anon;
revoke execute on function public.override_contractor_target(date, uuid, numeric, text) from public, anon;
revoke execute on function public.issue_contractor_targets(date) from public, anon;
revoke execute on function public.assert_contractor_month_open(date) from public, anon;
grant execute on function public.contractor_progress_preview(jsonb) to authenticated, service_role;
grant execute on function public.contractor_progress_apply(text, jsonb) to authenticated, service_role;
grant execute on function public.generate_contractor_targets(date) to authenticated, service_role;
grant execute on function public.override_contractor_target(date, uuid, numeric, text) to authenticated, service_role;
grant execute on function public.issue_contractor_targets(date) to authenticated, service_role;
grant execute on function public.assert_contractor_month_open(date) to authenticated, service_role;
