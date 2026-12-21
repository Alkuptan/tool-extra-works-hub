-- Plan 079: the admin saves a month's contractor invoice review. One row per
-- month + system + contractor: the lines read from the contractor's file
-- (the ones worth listing) with the total the admin approved on each, and
-- the totals as they stood when saved. Opening a saved month sets the same
-- lines against the tool's figures of that moment again (0080), so the saved
-- row holds the contractor's side and the admin's decision only.
--
-- Admin only, like the review itself: the totals come from the dry cost.

create table public.contractor_invoices (
  id uuid primary key default gen_random_uuid(),
  month date not null check (month = date_trunc('month', month)::date),
  finance_system text not null check (finance_system in ('GS', 'OD')),
  contractor text not null check (contractor in ('golf', 'marina')),
  file_name text not null check (length(file_name) between 1 and 300),
  -- every line of the file, the finished ones included
  lines_read integer not null default 0 check (lines_read >= 0),
  -- [{tab, serial, unit, works, value, before, month, total, claim, approved}]
  lines jsonb not null default '[]'::jsonb check (jsonb_typeof(lines) = 'array'),
  -- how many lines are kept, for the list of saved months (it does not read the lines)
  lines_kept integer generated always as (jsonb_array_length(lines)) stored,
  invoice_claimed numeric,
  invoice_approved numeric,
  revenue_approved numeric,
  revenue_pm numeric,
  saved_by uuid references public.profiles (id) default auth.uid(),
  saved_at timestamptz not null default now(),
  unique (month, finance_system, contractor)
);

alter table public.contractor_invoices enable row level security;

create policy contractor_invoices_admin_select on public.contractor_invoices
  for select using ((select public.is_admin()));
create policy contractor_invoices_admin_insert on public.contractor_invoices
  for insert with check ((select public.is_admin()));
create policy contractor_invoices_admin_update on public.contractor_invoices
  for update using ((select public.is_admin())) with check ((select public.is_admin()));
create policy contractor_invoices_admin_delete on public.contractor_invoices
  for delete using ((select public.is_admin()));
