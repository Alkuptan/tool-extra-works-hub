-- Roadmap item 6: monthly figures, the case log (updates sent, appreciations,
-- escalations) and the management dashboard (docs/SPEC.md → things 12–14).

-- ---------------------------------------------------------------- monthly figures
-- Finance figures per stream: revenue, its target, deferred revenue. As visible
-- as finance (admins; viewers when switched on).
create table public.monthly_finance (
  month date not null check (extract(day from month) = 1),
  stream public.ew_stream not null,
  revenue numeric,
  revenue_target numeric,
  deferred numeric,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (month, stream)
);
alter table public.monthly_finance enable row level security;
create policy monthly_finance_select on public.monthly_finance
  for select using ((select public.sees_finance()));
create policy monthly_finance_admin_insert on public.monthly_finance
  for insert with check (public.is_admin());
create policy monthly_finance_admin_update on public.monthly_finance
  for update using (public.is_admin()) with check (public.is_admin());

-- The sales target per stream: shown next to sales, which viewers see.
create table public.monthly_sales_targets (
  month date not null check (extract(day from month) = 1),
  stream public.ew_stream not null,
  sales_target numeric not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (month, stream)
);
alter table public.monthly_sales_targets enable row level security;
create policy monthly_sales_targets_select on public.monthly_sales_targets
  for select using ((select public.sees_all_cases()));
create policy monthly_sales_targets_admin_insert on public.monthly_sales_targets
  for insert with check (public.is_admin());
create policy monthly_sales_targets_admin_update on public.monthly_sales_targets
  for update using (public.is_admin()) with check (public.is_admin());

-- Gross profit inputs (one figure each per month). Finance-visible.
create table public.monthly_gross_profit (
  month date primary key check (extract(day from month) = 1),
  revenue numeric not null,
  cogs numeric not null,
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now()
);
alter table public.monthly_gross_profit enable row level security;
create policy monthly_gross_profit_select on public.monthly_gross_profit
  for select using ((select public.sees_finance()));
create policy monthly_gross_profit_admin_insert on public.monthly_gross_profit
  for insert with check (public.is_admin());
create policy monthly_gross_profit_admin_update on public.monthly_gross_profit
  for update using (public.is_admin()) with check (public.is_admin());

-- Quotations studied and paid per product.
create table public.monthly_product_counts (
  month date not null check (extract(day from month) = 1),
  product text not null check (char_length(btrim(product)) > 0),
  studied numeric not null default 0 check (studied >= 0),
  paid numeric not null default 0 check (paid >= 0),
  updated_by uuid references public.profiles (id),
  updated_at timestamptz not null default now(),
  primary key (month, product)
);
alter table public.monthly_product_counts enable row level security;
create policy monthly_product_counts_select on public.monthly_product_counts
  for select using ((select public.sees_all_cases()));
create policy monthly_product_counts_admin_insert on public.monthly_product_counts
  for insert with check (public.is_admin());
create policy monthly_product_counts_admin_update on public.monthly_product_counts
  for update using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------- case log
create table public.case_log (
  id uuid primary key default gen_random_uuid(),
  unit_code text not null,
  case_id uuid references public.cases (id),
  pm_id uuid references public.project_managers (id),
  kind text not null check (kind in ('baseline', 'update', 'appreciation', 'escalation')),
  logged_on date not null,
  note text,
  source text not null default 'tool' check (source in ('tool', 'history')),
  removed_at timestamptz,
  created_by uuid references public.profiles (id),
  created_at timestamptz not null default clock_timestamp()
);
alter table public.case_log enable row level security;
create index case_log_unit_idx on public.case_log (unit_code);
create index case_log_case_idx on public.case_log (case_id);
create index case_log_day_idx on public.case_log (logged_on);
-- Admins and viewers: everything. A PM: entries on cases they hold.
create policy case_log_select on public.case_log
  for select using ((select public.sees_all_cases()) or (case_id is not null and public.holds_case(case_id)));

create or replace function public.log_case_entry(p_case_id uuid, p_kind text, p_on date, p_note text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare v_case cases%rowtype; v_pm uuid; v_id uuid;
begin
  if not (public.is_admin() or public.holds_case(p_case_id)) then
    raise exception 'You can only log on your own cases.' using errcode = '42501';
  end if;
  select * into v_case from cases where id = p_case_id;
  if not found then raise exception 'Case not found.' using errcode = 'P0002'; end if;
  if v_case.unit_code is null then
    raise exception 'This case has no unit to log against.' using errcode = '23514';
  end if;
  if p_kind not in ('baseline', 'update', 'appreciation', 'escalation') then
    raise exception 'Choose what to log.' using errcode = '23514';
  end if;
  if p_on is null or p_on > public.schedule_today() then
    raise exception 'Choose a date, today or earlier.' using errcode = '23514';
  end if;
  -- the PM the entry is about: the case's current holder
  select a.pm_id into v_pm from assignments a
  where a.case_id = p_case_id and a.to_date is null and a.assignment_type = 'current'
  order by a.from_date desc limit 1;
  insert into case_log (unit_code, case_id, pm_id, kind, logged_on, note, created_by)
  values (v_case.unit_code, p_case_id, v_pm, p_kind, p_on, nullif(btrim(coalesce(p_note, '')), ''), auth.uid())
  returning id into v_id;
  return v_id;
end $$;

-- A wrong entry is hidden, not deleted, and the removal is in the change history.
create or replace function public.remove_case_log_entry(p_id uuid, p_note text) returns void
language plpgsql security definer set search_path = public as $$
declare v_kind text;
begin
  if not public.is_admin() then
    raise exception 'Only an admin can remove an entry.' using errcode = '42501';
  end if;
  update case_log set removed_at = now() where id = p_id and removed_at is null returning kind into v_kind;
  if not found then raise exception 'That entry is not there.' using errcode = 'P0002'; end if;
  perform public.write_change('case_log', p_id, 'removed', v_kind, null, p_note);
end $$;

-- One-time load of the Planning Dashboard logs (scripts/load-dashboard-history.ts).
create or replace function public.seed_case_log(p_rows jsonb) returns integer
language plpgsql security definer set search_path = public as $$
declare v_n integer;
begin
  perform public.assert_service_caller();
  if exists (select 1 from case_log where source = 'history') then
    return 0; -- already loaded
  end if;
  insert into case_log (unit_code, pm_id, kind, logged_on, source)
  select csv_text(r ->> 'unit'),
         (select pm.id from project_managers pm
          where lower(pm.name) = lower(csv_text(r ->> 'pm'))
             or lower(csv_text(r ->> 'pm')) = any (select lower(v) from unnest(pm.name_variants) v)
          limit 1),
         csv_text(r ->> 'kind'), csv_date(r ->> 'date'), 'history'
  from jsonb_array_elements(p_rows) r
  where csv_text(r ->> 'unit') is not null and csv_date(r ->> 'date') is not null
    and csv_text(r ->> 'kind') in ('baseline', 'update', 'appreciation', 'escalation');
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------------------------------------------------------------- the dashboard
-- Everything the two pages show for one stream and its filters, in one call.
-- security invoker: the caller's RLS applies (admins and viewers see all cases;
-- finance tables return nothing to those who may not see finance).
create or replace function public.dashboard(
  p_stream public.ew_stream, p_year integer, p_month integer,
  p_zone text, p_product text, p_contractor text, p_pm uuid
) returns jsonb
language sql stable set search_path = public as $$
  with base as (
    select c.*,
           coalesce(nullif(btrim(c.zone), ''), nullif(btrim(c.sector), ''), 'Not set') as d_zone,
           coalesce(initcap(nullif(btrim(c.scope_of_work), '')), case when c.category = 'fees' then 'Fees' end,
                    'Not set') as d_product,
           coalesce(c.contractor, 'Pending agreement') as d_contractor,
           coalesce(c.pm_names, 'Unassigned') as d_pm,
           case when c.stream = 'before_delivery' then c.bd_status else c.contractual_index end as d_schedule
    from case_overview c
    where c.stream = p_stream and c.record_class <> 'historic'
  ),
  filtered as (
    select * from base b
    where (p_year is null or extract(year from b.invoice_date) = p_year)
      and (p_month is null or extract(month from b.invoice_date) = p_month)
      and (p_zone is null or b.d_zone = p_zone)
      and (p_product is null or b.d_product = p_product)
      and (p_contractor is null or b.d_contractor = p_contractor)
      and (p_pm is null or p_pm = any (b.pm_ids))
  ),
  open_cases as (
    select * from filtered where status in ('unassigned', 'not_started', 'in_progress', 'hold')
  ),
  breakdown as (
    select dim, name, count(*) as cases, sum(coalesce(amount_before_vat_egp, 0)) as value,
           sum(case when status in ('unassigned', 'not_started', 'in_progress', 'hold')
                    then coalesce(backlog_egp, 0) else 0 end) as active
    from filtered,
         lateral (values ('zone', d_zone), ('product', d_product), ('contractor', d_contractor), ('pm', d_pm)) v(dim, name)
    group by dim, name
  ),
  months as (select generate_series(1, 12) as m),
  y as (select coalesce(p_year, extract(year from public.schedule_today())::integer) as yr),
  sales as (
    -- sales: the register's invoices of the month, before VAT, historic included
    select extract(month from c.invoice_date)::integer as m, sum(c.amount_before_vat_egp) as sales
    from cases c, y
    where c.stream = p_stream and extract(year from c.invoice_date) = y.yr
    group by 1
  ),
  logs as (
    select extract(month from l.logged_on)::integer as m,
           count(*) filter (where l.kind in ('baseline', 'update')) as updates,
           count(*) filter (where l.kind = 'appreciation') as appreciations,
           count(*) filter (where l.kind = 'escalation') as escalations
    from case_log l, y
    where l.removed_at is null and extract(year from l.logged_on) = y.yr
      and exists (select 1 from cases c where c.unit_code = l.unit_code and c.stream = p_stream)
    group by 1
  )
  select jsonb_build_object(
    'year', (select yr from y),
    'cases', (select count(*) from filtered),
    'invoice_value', (select coalesce(sum(amount_before_vat_egp), 0) from filtered),
    'agreement_value', (select coalesce(sum(agreement_value_egp), 0) from filtered),
    'active_volume', (select coalesce(sum(backlog_egp), 0) from open_cases),
    'open_cases', (select count(*) from open_cases),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from
                    (select status, count(*) as n from filtered group by status) s),
    'by_schedule', (select coalesce(jsonb_object_agg(coalesce(d_schedule, 'none'), n), '{}') from
                      (select d_schedule, count(*) as n from filtered group by d_schedule) s),
    'breakdown', (select coalesce(jsonb_agg(jsonb_build_object('dim', dim, 'name', name, 'cases', cases,
                                                               'value', value, 'active', active)
                                            order by dim, value desc), '[]') from breakdown),
    'monthly', (select jsonb_agg(jsonb_build_object(
                  'm', months.m,
                  'sales', coalesce(s.sales, 0),
                  'sales_target', t.sales_target,
                  'revenue', f.revenue,
                  'revenue_target', f.revenue_target,
                  'deferred', f.deferred,
                  'gp_revenue', g.revenue,
                  'cogs', g.cogs,
                  'updates', coalesce(l.updates, 0),
                  'appreciations', coalesce(l.appreciations, 0),
                  'escalations', coalesce(l.escalations, 0)) order by months.m)
                from months cross join y
                left join sales s on s.m = months.m
                left join logs l on l.m = months.m
                left join monthly_sales_targets t on t.stream = p_stream and t.month = make_date(y.yr, months.m, 1)
                left join monthly_finance f on f.stream = p_stream and f.month = make_date(y.yr, months.m, 1)
                left join monthly_gross_profit g on g.month = make_date(y.yr, months.m, 1)),
    'products', (select coalesce(jsonb_agg(jsonb_build_object('product', product, 'studied', studied, 'paid', paid)
                                           order by product), '[]')
                 from (select p.product, sum(p.studied) as studied, sum(p.paid) as paid
                       from monthly_product_counts p, y
                       where extract(year from p.month) = y.yr group by p.product) pc),
    'options', jsonb_build_object(
      'zones', (select coalesce(jsonb_agg(distinct d_zone), '[]') from base),
      'products', (select coalesce(jsonb_agg(distinct d_product), '[]') from base),
      'contractors', (select coalesce(jsonb_agg(distinct d_contractor), '[]') from base))
  )
$$;

revoke execute on function public.log_case_entry(uuid, text, date, text) from public, anon;
grant execute on function public.log_case_entry(uuid, text, date, text) to authenticated;
revoke execute on function public.remove_case_log_entry(uuid, text) from public, anon;
grant execute on function public.remove_case_log_entry(uuid, text) to authenticated;
revoke execute on function public.seed_case_log(jsonb) from public, anon, authenticated;
grant execute on function public.seed_case_log(jsonb) to service_role;
revoke execute on function public.dashboard(public.ew_stream, integer, integer, text, text, text, uuid) from public, anon;
grant execute on function public.dashboard(public.ew_stream, integer, integer, text, text, text, uuid) to authenticated;
