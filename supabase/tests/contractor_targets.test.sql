-- Contractor targets (0018, docs/SPEC.md → thing 18): progress from the
-- template, the proposal from the PM's target, overrides, issue, and who sees
-- what. Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/contractor_targets.test.sql
begin;

create or replace function pg_temp.act_as(p_uid uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p_uid::text, ''), true);
  perform set_config('request.jwt.claims', case when p_uid is null then '' else json_build_object('sub', p_uid, 'role', 'authenticated')::text end, true);
end $$;
create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;
create or replace function pg_temp.refused(p_sql text, p_what text) returns void language plpgsql as $$
begin
  begin
    execute p_sql;
  exception when others then
    raise notice 'ok   % (refused: %)', p_what, sqlerrm;
    return;
  end;
  raise exception 'FAILED: % was allowed', p_what;
end $$;

insert into auth.users (id, email, raw_user_meta_data) values
  ('b6111111-0000-4000-8000-000000000001', 'ct-admin@test.local', '{"full_name":"CT Admin"}'),
  ('b6111111-0000-4000-8000-000000000002', 'ct-pm@test.local', '{"full_name":"CT PM"}'),
  ('b6111111-0000-4000-8000-000000000003', 'ct-other@test.local', '{"full_name":"CT Other"}'),
  ('b6111111-0000-4000-8000-000000000004', 'ct-viewer@test.local', '{"full_name":"CT Viewer"}');
update public.profiles set role = 'admin' where id = 'b6111111-0000-4000-8000-000000000001';
update public.profiles set role = 'project_manager'
 where id in ('b6111111-0000-4000-8000-000000000002', 'b6111111-0000-4000-8000-000000000003');
insert into public.project_managers (id, name, profile_id) values
  ('b6222222-0000-4000-8000-000000000002', 'CT PM', 'b6111111-0000-4000-8000-000000000002'),
  ('b6222222-0000-4000-8000-000000000003', 'CT Other', 'b6111111-0000-4000-8000-000000000003');

insert into public.cases (id, finance_system, invoice_id, quotation_id, unit_code, stream, category, status, amount_before_vat_egp) values
  ('b6333333-0000-4000-8000-000000000001', 'GS', 971000001, 972000001, 'CT-U1', 'after_delivery', 'works', 'in_progress', 1000000),
  ('b6333333-0000-4000-8000-000000000002', 'GS', 971000002, 972000002, 'CT-U2', 'after_delivery', 'works', 'in_progress', 1000000),
  ('b6333333-0000-4000-8000-000000000003', 'GS', 971000003, 972000003, 'CT-U3', 'after_delivery', 'works', 'void', 1000000);
insert into public.assignments (case_id, pm_id, assignment_type, from_date) values
  ('b6333333-0000-4000-8000-000000000001', 'b6222222-0000-4000-8000-000000000002', 'current', current_date),
  ('b6333333-0000-4000-8000-000000000002', 'b6222222-0000-4000-8000-000000000003', 'current', current_date);
insert into public.agreements (id, finance_system, agreement_id, case_id, quotation_id, subcontract_serial, subcontractor, total, currency, rate) values
  ('b6444444-0000-4000-8000-000000000001', 'GS', 979000001, 'b6333333-0000-4000-8000-000000000001', 972000001, '9001', 'Test Contractor', 500000, 'LE', null),
  ('b6444444-0000-4000-8000-000000000002', 'GS', 979000002, 'b6333333-0000-4000-8000-000000000002', 972000002, '9002', 'Test Contractor', 10000, 'U$', 50),
  ('b6444444-0000-4000-8000-000000000003', 'GS', 979000003, 'b6333333-0000-4000-8000-000000000003', 972000003, '9003', 'Test Contractor', 1000, 'LE', null);

-- the PM's own target for December on case 1: 20% now, +30 points
insert into public.target_months (month, status, generation) values ('2099-12-01', 'issued', 1);
insert into public.case_targets (month, generation, case_id, stream, amount_before_vat_egp, current_poc, deadline_pct)
values ('2099-12-01', 1, 'b6333333-0000-4000-8000-000000000001', 'after_delivery', 1000000, 0.2, 0.3);

set local role authenticated;

-- ================= open agreements and their value
select pg_temp.act_as('b6111111-0000-4000-8000-000000000001');
select pg_temp.ok((select count(*) = 2 from contractor_agreements where contractor = 'Test Contractor'),
  'agreements on open Works cases are listed; not one on a VOID case');
select pg_temp.ok((select value_egp = 500000 from contractor_agreements where agreement_id = 'b6444444-0000-4000-8000-000000000002'),
  'an agreement in dollars is valued in EGP at its rate');

-- ================= progress from the template
select pg_temp.ok((select (p->>'progress_changed')::int = 1 and (p->>'engineers_changed')::int = 1
                   from (select public.contractor_progress_preview($$[
                     {"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":0.4,"site_engineer":"Hany Anwar"},
                     {"agreement_id":"b6444444-0000-4000-8000-000000000002","poc":null}
                   ]$$::jsonb) p) x),
  'preview: one progress and one site engineer would change; a blank keeps what is there');
select pg_temp.ok((select count(*) = 0 from agreement_progress where agreement_id::text like 'b6444444-%'),
  'the preview changes nothing');
select public.contractor_progress_apply('progress.xlsx', $$[
  {"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":0.4,"invoice_no":"INV-7","invoice_date":"2099-11-30","site_engineer":"Hany Anwar"},
  {"agreement_id":"b6444444-0000-4000-8000-000000000002","poc":null}
]$$::jsonb);
select pg_temp.ok((select progress = 0.4 and invoice_no = 'INV-7' and site_engineer = 'Hany Anwar'
                   from contractor_agreements where agreement_id = 'b6444444-0000-4000-8000-000000000001'),
  'applied: the invoiced progress, invoice and site engineer are recorded');
select public.contractor_progress_apply('again.xlsx', $$[{"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":0.4}]$$::jsonb);
select pg_temp.ok((select count(*) = 1 from agreement_progress where agreement_id = 'b6444444-0000-4000-8000-000000000001'),
  'the same figure again adds no history entry');
select pg_temp.ok((select (p->'lower'->0->>'after')::numeric = 0.3
                   from (select public.contractor_progress_preview($$[{"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":0.3}]$$::jsonb) p) x),
  'a figure lower than before is flagged in the preview');
select pg_temp.refused($$select public.contractor_progress_apply('bad.xlsx', '[{"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":1.5}]'::jsonb)$$,
  'a figure above 100% is refused');

-- ================= targets
select public.generate_contractor_targets('2099-12-01');
select pg_temp.ok((select final_pct = 0.5 and current_poc = 0.4 and target_egp = 50000
                   from contractor_month_targets where agreement_id = 'b6444444-0000-4000-8000-000000000001'),
  'proposal = the PM''s month-end target on the case (20% + 30 = 50%); amount = (50% - 40%) x 500,000');
select pg_temp.ok((select final_pct = 0 from contractor_month_targets where agreement_id = 'b6444444-0000-4000-8000-000000000002'),
  'with no PM target the agreement stays where it is');
select pg_temp.refused($$select public.override_contractor_target('2099-12-01', 'b6444444-0000-4000-8000-000000000002', 0.6, '')$$,
  'a changed target needs a note');
select public.override_contractor_target('2099-12-01', 'b6444444-0000-4000-8000-000000000002', 0.6, 'Contractor promised the slab');
select pg_temp.ok((select final_pct = 0.6 and target_egp = 300000 from contractor_month_targets
                   where agreement_id = 'b6444444-0000-4000-8000-000000000002'),
  'the admin''s target replaces the proposal');
select public.issue_contractor_targets('2099-12-01');
select pg_temp.refused($$select public.override_contractor_target('2099-12-01', 'b6444444-0000-4000-8000-000000000002', 0.7, 'Too late now')$$,
  'an issued month no longer changes');
select public.contractor_progress_apply('january.xlsx', $$[{"agreement_id":"b6444444-0000-4000-8000-000000000001","poc":0.55}]$$::jsonb);
select pg_temp.ok((select progress_now = 0.55 and achieved_egp = 50000 from contractor_month_targets
                   where agreement_id = 'b6444444-0000-4000-8000-000000000001'),
  'achieved = progress invoiced since, up to the target');

-- ================= who
select pg_temp.act_as('b6111111-0000-4000-8000-000000000002');
select pg_temp.refused($$select public.contractor_progress_apply('x.xlsx', '[]'::jsonb)$$, 'a PM cannot upload contractor progress');
select pg_temp.refused($$select public.generate_contractor_targets('2099-11-01')$$, 'a PM cannot generate contractor targets');
select pg_temp.ok((select count(*) = 1 from contractor_month_targets where month = '2099-12-01'),
  'a PM sees the issued contractor targets on their own cases only');
select pg_temp.ok((select count(*) = 2 from agreement_progress where agreement_id = 'b6444444-0000-4000-8000-000000000001'),
  'a PM sees the progress history of their own agreements');
select pg_temp.ok((select count(*) = 0 from agreement_progress where agreement_id = 'b6444444-0000-4000-8000-000000000002'),
  'but not another PM''s');
select pg_temp.act_as('b6111111-0000-4000-8000-000000000004');
select pg_temp.ok((select count(*) = 2 from contractor_month_targets where month = '2099-12-01'
                   and agreement_id::text like 'b6444444-%'), 'a viewer sees every contractor target');
select pg_temp.refused($$select public.issue_contractor_targets('2099-11-01')$$, 'a viewer cannot issue');
select pg_temp.ok((select count(*) = 0 from contractor_progress_uploads), 'nor see the upload log');

rollback;
