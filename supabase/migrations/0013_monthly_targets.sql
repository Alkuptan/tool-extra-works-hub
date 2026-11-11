-- Roadmap item 5: monthly PM targets (docs/SPEC.md → thing 11). The admin
-- enters the month's revenue requirement, generates a proposal (deadlines
-- first, then raised to meet the requirement), overrides cases, and issues.
-- Targets are increments as fractions (0.25 = 25 points), EGP before VAT.

-- ---------------------------------------------------------------- tables
create table public.target_requirements (
  month date not null check (extract(day from month) = 1),
  stream public.ew_stream not null,
  amount_egp numeric not null check (amount_egp >= 0),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (month, stream)
);
alter table public.target_requirements enable row level security;
-- the requirement is a finance figure: as visible as finance
create policy target_requirements_select on public.target_requirements
  for select using ((select public.sees_finance()));

create table public.target_months (
  month date primary key check (extract(day from month) = 1),
  status text not null default 'draft' check (status in ('draft', 'issued')),
  -- each Generate makes a new set; earlier proposals are kept, the latest counts
  generation integer not null default 0,
  generated_at timestamptz,
  generated_by uuid references public.profiles (id),
  issued_at timestamptz,
  issued_by uuid references public.profiles (id)
);
alter table public.target_months enable row level security;
create policy target_months_select on public.target_months
  for select using (auth.uid() is not null);

create table public.case_targets (
  month date not null references public.target_months (month),
  generation integer not null,
  case_id uuid not null references public.cases (id),
  stream public.ew_stream not null,
  amount_before_vat_egp numeric not null,
  current_poc numeric not null,
  deadline_date date,
  deadline_pct numeric not null default 0,
  raised_pct numeric not null default 0,
  proposal_pct numeric generated always as (deadline_pct + raised_pct) stored,
  override_pct numeric check (override_pct is null or override_pct >= 0),
  override_note text,
  override_by uuid references public.profiles (id),
  final_pct numeric generated always as (coalesce(override_pct, deadline_pct + raised_pct)) stored,
  primary key (month, generation, case_id)
);
alter table public.case_targets enable row level security;
create index case_targets_case_idx on public.case_targets (case_id);
-- Admins and viewers: every case. A PM: their own cases, once the month is issued.
create policy case_targets_select on public.case_targets
  for select using (
    (select public.sees_all_cases())
    or (public.holds_case(case_id)
        and exists (select 1 from public.target_months m where m.month = case_targets.month and m.status = 'issued'))
  );

-- ---------------------------------------------------------------- admin writes
create or replace function public.assert_target_month_open(p_month date) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'Only an admin can change targets.' using errcode = '42501';
  end if;
  if p_month is null or extract(day from p_month) <> 1 then
    raise exception 'Choose a month.' using errcode = '23514';
  end if;
  if exists (select 1 from target_months where month = p_month and status = 'issued') then
    raise exception 'This month has been issued and can no longer change.' using errcode = '23514';
  end if;
end $$;

create or replace function public.set_target_requirement(p_month date, p_stream public.ew_stream, p_amount numeric)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_target_month_open(p_month);
  if p_amount is null or p_amount < 0 then
    raise exception 'Enter an amount of 0 or more.' using errcode = '23514';
  end if;
  insert into target_requirements (month, stream, amount_egp, updated_by)
  values (p_month, p_stream, p_amount, auth.uid())
  on conflict (month, stream) do update
    set amount_egp = excluded.amount_egp, updated_by = auth.uid(), updated_at = now();
end $$;

-- Deadlines first, then raised to meet the requirement, nearest deadline first.
-- Regenerating replaces the proposal and clears overrides (the admin is told).
create or replace function public.generate_targets(p_month date) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_month_end date := (p_month + interval '1 month' - interval '1 day')::date;
  v_stream public.ew_stream;
  v_deficit numeric;
  r record;
  v_add numeric;
  v_n integer;
  v_gen integer;
begin
  perform public.assert_target_month_open(p_month);
  insert into target_months (month, generation, generated_at, generated_by) values (p_month, 1, now(), auth.uid())
  on conflict (month) do update
    set generation = target_months.generation + 1, generated_at = now(), generated_by = auth.uid()
  returning generation into v_gen;

  insert into case_targets (month, generation, case_id, stream, amount_before_vat_egp, current_poc, deadline_date, deadline_pct)
  select p_month, v_gen, o.id, o.stream, o.amount_before_vat_egp, o.poc,
         case when o.stream = 'after_delivery' then o.max_planned else u.delivery_date end,
         greatest(0, least(1 - o.poc,
           case
             when o.stream = 'after_delivery' then
               case
                 when o.max_planned is null or coalesce(o.actual_start, o.planned_start) is null then 0
                 when v_month_end >= o.max_planned or o.max_planned <= coalesce(o.actual_start, o.planned_start) then 1
                 else greatest(0, least(1, (v_month_end - coalesce(o.actual_start, o.planned_start))::numeric
                                           / (o.max_planned - coalesce(o.actual_start, o.planned_start))))
               end - o.poc
             else
               case
                 when u.delivery_date is null then 0
                 else (1 - o.poc) / greatest(1,
                        (extract(year from u.delivery_date) - extract(year from p_month)) * 12
                        + extract(month from u.delivery_date) - extract(month from p_month) + 1)
               end
           end))
  from (
    select c.id, c.stream, c.amount_before_vat_egp, c.unit_code, c.actual_start, c.planned_start, c.max_planned,
           coalesce(c.poc_current, 0) as poc
    from case_overview c
    where c.category = 'works' and c.record_class <> 'historic' and c.stream is not null
      and c.status in ('unassigned', 'not_started', 'in_progress')
      and coalesce(c.amount_before_vat_egp, 0) > 0
      and coalesce(c.poc_current, 0) < 1
  ) o
  left join units u on u.unit_code = o.unit_code;
  get diagnostics v_n = row_count;

  -- raise per stream until the requirement is met
  foreach v_stream in array array['after_delivery', 'before_delivery']::public.ew_stream[] loop
    select coalesce(q.amount_egp, 0) - coalesce((select sum(t.deadline_pct * t.amount_before_vat_egp)
                                                 from case_targets t where t.month = p_month and t.generation = v_gen
                                                   and t.stream = v_stream), 0)
      into v_deficit
    from (select 1) x left join target_requirements q on q.month = p_month and q.stream = v_stream;
    continue when v_deficit is null or v_deficit <= 0;
    for r in
      select t.case_id, t.amount_before_vat_egp, 1 - t.current_poc - t.deadline_pct as room
      from case_targets t join cases c on c.id = t.case_id
      where t.month = p_month and t.generation = v_gen and t.stream = v_stream
        and (t.current_poc > 0 or c.status = 'in_progress')
        and 1 - t.current_poc - t.deadline_pct > 0.00001
      order by t.deadline_date nulls last, t.case_id
    loop
      exit when v_deficit <= 0;
      v_add := least(r.room, v_deficit / r.amount_before_vat_egp);
      update case_targets set raised_pct = v_add
      where month = p_month and generation = v_gen and case_id = r.case_id;
      v_deficit := v_deficit - v_add * r.amount_before_vat_egp;
    end loop;
  end loop;
  return v_n;
end $$;

create or replace function public.override_target(p_month date, p_case_id uuid, p_pct numeric, p_note text)
returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_target_month_open(p_month);
  if p_pct is not null and (p_pct < 0 or p_pct > 1) then
    raise exception 'A target must be between 0 and 100 points.' using errcode = '23514';
  end if;
  if p_note is null or char_length(btrim(p_note)) < 3 then
    raise exception 'A note is required.' using errcode = '23514';
  end if;
  update case_targets set override_pct = p_pct, override_note = btrim(p_note), override_by = auth.uid()
  where month = p_month and case_id = p_case_id
    and generation = (select generation from target_months where month = p_month);
  if not found then raise exception 'That case has no target this month.' using errcode = 'P0002'; end if;
end $$;

create or replace function public.issue_targets(p_month date) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.assert_target_month_open(p_month);
  if not exists (select 1 from case_targets t join target_months m on m.month = t.month and m.generation = t.generation
                 where t.month = p_month) then
    raise exception 'Generate the targets first.' using errcode = '23514';
  end if;
  update target_months set status = 'issued', issued_at = now(), issued_by = auth.uid() where month = p_month;
end $$;

-- The targets that count: the latest generation of each month.
create view public.month_targets
with (security_invoker = true) as
select t.*, m.status as month_status,
       c.case_ref, c.unit_code, coalesce(c.scope_of_work, c.service) as scope, c.status as case_status,
       cp.pm_names, cp.pm_ids,
       t.final_pct * t.amount_before_vat_egp as final_egp
from public.case_targets t
join public.target_months m on m.month = t.month and m.generation = t.generation
join public.cases c on c.id = t.case_id
left join public.case_current_pms cp on cp.case_id = t.case_id;

-- ---------------------------------------------------------------- actual revenue
-- A finance file closes the month before its "as of" date when dated the 1st
-- (as of 1 Nov = end of October), or its own month otherwise (as of 31 Oct).
-- Actual for month M, per finance line = deferred at the end of M − 1 minus
-- deferred at the end of M; a line new in M starts from its full amount.
create view public.finance_actuals
with (security_invoker = true) as
with ups as (
  select u.id, u.finance_system,
         date_trunc('month', u.as_of - 1)::date as closes,
         row_number() over (partition by u.finance_system, date_trunc('month', u.as_of - 1)
                            order by u.as_of desc, u.uploaded_at desc) as rn
  from public.finance_uploads u
),
latest as (select * from ups where rn = 1),
pairs as (
  select cur.finance_system, cur.closes as month, cur.id as cur_id, prev.id as prev_id
  from latest cur
  join latest prev on prev.finance_system = cur.finance_system
                  and prev.closes = (cur.closes - interval '1 month')::date
)
select p.finance_system, p.month, k.key_id,
       coalesce(v.remaining, c.amount) - coalesce(c.remaining, 0) as actual_incl_vat
from pairs p
cross join lateral (
  select key_id from public.finance_rows where upload_id = p.cur_id
  union
  select key_id from public.finance_rows where upload_id = p.prev_id
) k
left join public.finance_rows c on c.upload_id = p.cur_id and c.key_id = k.key_id
left join public.finance_rows v on v.upload_id = p.prev_id and v.key_id = k.key_id;

-- The same per case, before VAT with the case's own ratio. GS by invoice; RE by
-- quotation, credited to its largest invoice (as in finance_comparison).
create view public.case_actuals
with (security_invoker = true) as
select a.month, a.finance_system, a.key_id, c.id as case_id, c.stream,
       a.actual_incl_vat,
       a.actual_incl_vat * case when c.total_incl_vat_egp > 0
                                then c.amount_before_vat_egp / c.total_incl_vat_egp else 1 end as actual_before_vat
from public.finance_actuals a
left join lateral (
  select x.* from public.cases x
  where x.finance_system = a.finance_system
    and case when a.finance_system = 'GS' then x.invoice_id = a.key_id else x.quotation_id = a.key_id end
  order by x.total_incl_vat_egp desc nulls last, x.invoice_id desc
  limit 1
) c on true;

revoke execute on function public.assert_target_month_open(date) from public, anon, authenticated;
revoke execute on function public.set_target_requirement(date, public.ew_stream, numeric) from public, anon;
grant execute on function public.set_target_requirement(date, public.ew_stream, numeric) to authenticated;
revoke execute on function public.generate_targets(date) from public, anon;
grant execute on function public.generate_targets(date) to authenticated;
revoke execute on function public.override_target(date, uuid, numeric, text) from public, anon;
grant execute on function public.override_target(date, uuid, numeric, text) to authenticated;
revoke execute on function public.issue_targets(date) from public, anon;
grant execute on function public.issue_targets(date) to authenticated;
