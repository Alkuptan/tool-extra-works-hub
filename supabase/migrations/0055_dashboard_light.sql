-- 0055_dashboard_light
-- The dashboard asked for every column of every case (the whole schedule
-- worked out for each, twice: once for the figures, once for the table), and
-- on the cloud that passed the 8-second limit with one person on it
-- (plan 053). Both functions now read only the columns they use, and the case
-- table works the schedule out for the 25 rows on the page only.
-- Same arguments, same result: nothing changes on the screen.

create or replace function public.dashboard(
  p_stream public.ew_stream, p_year integer, p_month integer,
  p_zone text, p_product text, p_contractor text, p_pm uuid,
  p_status text, p_unit text
) returns jsonb
language sql stable set search_path = public as $$
  with base_all as (
    -- only what the figures below use: a column left out is never worked out
    select c.record_class, c.status, c.unit_code, c.invoice_date, c.pm_ids,
           c.amount_before_vat_egp, c.agreement_value_egp, c.backlog_egp,
           c.d_zone, c.d_product, c.d_contractor, c.d_pm, c.d_schedule,
           c.d_awardable, c.d_awarded, c.d_finished
    from dashboard_case_rows c where c.stream = p_stream
  ),
  base as (select * from base_all where record_class <> 'historic'),
  -- every filter except the year and month
  dimmed as (
    select * from base_all b
    where (p_zone is null or b.d_zone = p_zone)
      and (p_product is null or b.d_product = p_product)
      and (p_contractor is null or b.d_contractor = p_contractor)
      and (p_pm is null or p_pm = any (b.pm_ids))
      and (p_status is null or b.status::text = p_status)
      and (p_unit is null or position(lower(btrim(p_unit)) in lower(coalesce(b.unit_code, ''))) > 0)
  ),
  filtered as (
    select * from dimmed b
    where b.record_class <> 'historic'
      and (p_year is null or extract(year from b.invoice_date) = p_year)
      and (p_month is null or extract(month from b.invoice_date) = p_month)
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
    from dimmed c, y
    where extract(year from c.invoice_date) = y.yr
    group by 1
  ),
  dimmed_units as (select distinct unit_code from dimmed where unit_code is not null),
  live_log as (
    select l.kind, l.logged_on
    from case_log l
    where l.removed_at is null and l.unit_code in (select unit_code from dimmed_units)
  ),
  logs as (
    select extract(month from l.logged_on)::integer as m,
           count(*) filter (where l.kind in ('baseline', 'update')) as updates,
           count(*) filter (where l.kind = 'appreciation') as appreciations,
           count(*) filter (where l.kind = 'escalation') as escalations
    from live_log l, y
    where extract(year from l.logged_on) = y.yr
    group by 1
  ),
  -- the chosen year (or this year), one month of it when a month is chosen,
  -- and the same period a year earlier
  periods as (
    select v.which, make_date(y.yr - v.back, m.m, 1) as month
    from y, months m, (values ('current', 0), ('previous', 1)) v(which, back)
    where p_month is null or m.m = p_month
  ),
  period_sales as (
    select p.which, sum(c.amount_before_vat_egp) as sales
    from periods p join dimmed c on date_trunc('month', c.invoice_date)::date = p.month
    group by p.which
  ),
  period_totals as (
    select p.which,
           sum(t.sales_target) as sales_target,
           sum(f.revenue) as revenue,
           sum(f.revenue_target) as revenue_target,
           sum(g.revenue) as gp_revenue,
           sum(g.cogs) as cogs,
           (array_agg(f.deferred order by p.month desc) filter (where f.deferred is not null))[1] as deferred
    from periods p
    left join monthly_sales_targets t on t.stream = p_stream and t.month = p.month
    left join monthly_finance f on f.stream = p_stream and f.month = p.month
    left join monthly_gross_profit g on g.month = p.month
    group by p.which
  )
  select jsonb_build_object(
    'year', (select yr from y),
    'cases', (select count(*) from filtered),
    'units', (select count(distinct unit_code) from filtered),
    'invoice_value', (select coalesce(sum(amount_before_vat_egp), 0) from filtered),
    'agreement_value', (select coalesce(sum(agreement_value_egp), 0) from filtered),
    'active_volume', (select coalesce(sum(backlog_egp), 0) from open_cases),
    'open_cases', (select count(*) from open_cases),
    'by_status', (select coalesce(jsonb_object_agg(status, n), '{}') from
                    (select status, count(*) as n from filtered group by status) s),
    'by_schedule', (select coalesce(jsonb_object_agg(coalesce(d_schedule, 'none'), n), '{}') from
                      (select d_schedule, count(*) as n from filtered group by d_schedule) s),
    'awarded', (select count(*) from filtered where d_awardable and d_awarded),
    'not_awarded', (select count(*) from filtered where d_awardable and not d_awarded),
    'finished', (select coalesce(jsonb_object_agg(d_finished, n), '{}') from
                   (select d_finished, count(*) as n from filtered where d_finished is not null group by d_finished) s),
    'log_totals', (select jsonb_build_object(
                     'newsletters', count(*) filter (where kind = 'update'),
                     'appreciations', count(*) filter (where kind = 'appreciation'),
                     'escalations', count(*) filter (where kind = 'escalation'))
                   from live_log l
                   where (p_year is null or extract(year from l.logged_on) = p_year)
                     and (p_month is null or extract(month from l.logged_on) = p_month)),
    'quotes', (select jsonb_build_object('studied', coalesce(sum(p.studied), 0), 'paid', coalesce(sum(p.paid), 0))
               from monthly_product_counts p
               where (p_year is null or extract(year from p.month) = p_year)
                 and (p_month is null or extract(month from p.month) = p_month)),
    'period', (select coalesce(jsonb_object_agg(t.which, jsonb_build_object(
                 'sales', coalesce(s.sales, 0),
                 'sales_target', t.sales_target,
                 'revenue', t.revenue,
                 'revenue_target', t.revenue_target,
                 'gp_revenue', t.gp_revenue,
                 'cogs', t.cogs,
                 'deferred', t.deferred)), '{}')
               from period_totals t left join period_sales s on s.which = t.which),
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

-- ---------------------------------------------------------------- the case table under the dashboard

-- ---------------------------------------------------------------- the case table under the dashboard
-- Same filters as dashboard(); largest invoice first, one page at a time.
-- The filters and the order need no schedule, so the schedule is worked out
-- for the rows of the page only.
create or replace function public.dashboard_cases(
  p_stream public.ew_stream, p_year integer, p_month integer,
  p_zone text, p_product text, p_contractor text, p_pm uuid,
  p_status text, p_unit text, p_limit integer, p_offset integer
) returns jsonb
language sql stable set search_path = public as $$
  with filtered as (
    select b.id, b.amount_before_vat_egp from dashboard_case_rows b
    where b.stream = p_stream and b.record_class <> 'historic'
      and (p_year is null or extract(year from b.invoice_date) = p_year)
      and (p_month is null or extract(month from b.invoice_date) = p_month)
      and (p_zone is null or b.d_zone = p_zone)
      and (p_product is null or b.d_product = p_product)
      and (p_contractor is null or b.d_contractor = p_contractor)
      and (p_pm is null or p_pm = any (b.pm_ids))
      and (p_status is null or b.status::text = p_status)
      and (p_unit is null or position(lower(btrim(p_unit)) in lower(coalesce(b.unit_code, ''))) > 0)
  ),
  page_ids as (
    select id from filtered
    order by amount_before_vat_egp desc nulls last, id
    limit least(greatest(coalesce(p_limit, 25), 1), 100) offset greatest(coalesce(p_offset, 0), 0)
  ),
  page as (
    select r.* from dashboard_case_rows r
    where r.id = any (array(select id from page_ids))
  )
  select jsonb_build_object(
    'total', (select count(*) from filtered),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object(
               'id', id,
               'case_ref', case_ref,
               'quotation_id', quotation_id,
               'unit_code', unit_code,
               'product', d_product,
               'pm', d_pm,
               'value', amount_before_vat_egp,
               'contractor', d_contractor,
               'paid_on', invoice_paid_on,
               'status', status,
               'schedule', d_schedule,
               'poc', poc_current,
               'planned', case when stream = 'before_delivery' then bd_target_today else target_today end,
               'finish', case when stream = 'before_delivery' then contract_finish else max_contractual end)
             order by amount_before_vat_egp desc nulls last, id), '[]') from page)
  )
$$;
