-- Paid date = invoice date, zone = sector, and the client from the planning
-- sheet where there is none (0068, plan 062 step 1). Rolled back.
--   psql "$DB_URL" -v ON_ERROR_STOP=1 -f supabase/tests/paid_date_zone.test.sql
begin;

create or replace function pg_temp.ok(p_cond boolean, p_what text) returns void language plpgsql as $$
begin
  if p_cond is not true then raise exception 'FAILED: %', p_what; end if;
  raise notice 'ok   %', p_what;
end $$;

insert into public.units (unit_code, delivery_date, handover_date) values
  ('PZ-UNIT-1', '2026-01-01', '2026-02-01'),
  ('PZ-UNIT-2', '2028-06-01', null);

insert into public.cases (id, finance_system, invoice_id, category, status, invoice_date, invoice_paid_on,
                          sector, zone, unit_code, record_class, amount_before_vat_egp, total_incl_vat_egp) values
  -- no paid date: takes the invoice date; unit handed over before it: After Delivery
  ('8e333333-0000-4000-8000-0000000000a1', 'GS', 990940001, 'works', 'not_started', '2026-11-20', null, 'PZ Sector', null, 'PZ-UNIT-1', 'active', 1000, 1140),
  -- a paid date already there is kept; a zone already there is kept
  ('8e333333-0000-4000-8000-0000000000a2', 'GS', 990940002, 'works', 'not_started', '2026-11-20', '2026-10-01', 'PZ Sector', 'PZ Zone', 'PZ-UNIT-1', 'active', 1000, 1140),
  -- long before the unit's delivery: Before Delivery
  ('8e333333-0000-4000-8000-0000000000a3', 'RE', 990940003, 'works', 'not_started', '2026-11-20', null, null, '  ', 'PZ-UNIT-2', 'active', 1000, 1140),
  -- historic: left as it is
  ('8e333333-0000-4000-8000-0000000000a4', 'GS', 990940004, 'works', 'completed', '2020-01-05', null, 'PZ Sector', null, 'PZ-UNIT-1', 'historic', 1000, 1140),
  -- no invoice date: nothing to take
  ('8e333333-0000-4000-8000-0000000000a5', 'GS', 990940005, 'works', 'not_started', null, null, null, null, null, 'active', 1000, 1140);

select pg_temp.ok((select invoice_paid_on = '2026-11-20' and zone = 'PZ Sector' and stream = 'after_delivery'
                   from cases where invoice_id = 990940001),
  'a new case with no paid date takes the invoice date, its zone is the sector, and the stream follows');
select pg_temp.ok((select invoice_paid_on = '2026-10-01' and zone = 'PZ Zone' from cases where invoice_id = 990940002),
  'a paid date and a zone already there are kept');
select pg_temp.ok((select invoice_paid_on = '2026-11-20' and stream = 'before_delivery' and zone is null
                   from cases where invoice_id = 990940003),
  'paid long before the delivery date: Before Delivery; no sector and no other case of the unit: no zone');
select pg_temp.ok((select invoice_paid_on is null and zone is null from cases where invoice_id = 990940004),
  'a historic record is left as it is');
select pg_temp.ok((select invoice_paid_on is null and zone is null and stream is null from cases where invoice_id = 990940005),
  'no invoice date, no sector, no unit: nothing is made up');

-- a later case of the unit, with neither zone nor sector, takes the unit's zone
insert into public.cases (id, finance_system, invoice_id, category, status, invoice_date, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('8e333333-0000-4000-8000-0000000000a6', 'RE', 990940006, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-1', 1000, 1140);
select pg_temp.ok((select zone in ('PZ Zone', 'PZ Sector') from cases where invoice_id = 990940006),
  'a case with neither zone nor sector takes the zone of the unit''s other cases');

-- a unit new to the register: the zone its neighbours (same letters in front) carry
insert into public.cases (finance_system, invoice_id, category, status, zone, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp)
select 'GS', 990941000 + g, 'works', 'completed',
       case when g <= 2 then 'qzx  zone' else 'QZX Zone' end, 'QZX-' || g, 1000, 1140
from generate_series(1, 20) g;
insert into public.cases (finance_system, invoice_id, category, status, zone, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp)
select 'GS', 990942000 + g, 'works', 'completed',
       case when g <= 5 then 'QZY One' else 'QZY Two' end, 'QZY' || g || '-1', 1000, 1140
from generate_series(1, 10) g;
insert into public.cases (finance_system, invoice_id, category, status, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('GS', 990943001, 'works', 'not_started', 'qzx-077', 1000, 1140),
  ('GS', 990943002, 'works', 'not_started', 'QZY77-2', 1000, 1140),
  ('GS', 990943003, 'works', 'not_started', '77-QZX', 1000, 1140);
select pg_temp.ok((select zone = 'QZX Zone' from cases where invoice_id = 990943001),
  'no sector and a unit with no other case: the zone the neighbouring units all carry');
select pg_temp.ok((select zone is null from cases where invoice_id = 990943002),
  'neighbours split between two zones give nothing');
select pg_temp.ok((select zone is null from cases where invoice_id = 990943003),
  'a unit code that starts with a number has no neighbours to ask');
update public.cases set zone = 'QZX Other' where invoice_id = 990941003;
insert into public.cases (finance_system, invoice_id, category, status, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('GS', 990943004, 'works', 'not_started', 'QZX-078', 1000, 1140);
select pg_temp.ok((select zone = 'QZX Zone' from cases where invoice_id = 990943004),
  'one stray among twenty does not stop it (95% agree)');

-- the import brings the invoice date later
update public.cases set invoice_date = '2026-12-02' where invoice_id = 990940005;
select pg_temp.ok((select invoice_paid_on = '2026-12-02' from cases where invoice_id = 990940005),
  'an invoice date that arrives later fills the empty paid date');
-- a paid date typed by a person is not moved by a new invoice date
update public.cases set invoice_date = '2026-12-09' where invoice_id = 990940002;
select pg_temp.ok((select invoice_paid_on = '2026-10-01' from cases where invoice_id = 990940002),
  'a paid date already there does not follow a changed invoice date');
-- a save that touches none of the rule's columns does not run it
update public.cases set invoice_paid_on = null where invoice_id = 990940004;
update public.cases set notes = 'x' where invoice_id = 990940004;
select pg_temp.ok((select invoice_paid_on is null from cases where invoice_id = 990940004), 'historic stays empty on a later save');

-- the client's name from the unit's other cases (0072), when they agree on one
update public.cases set client_name = 'Mr.  Unit Owner' where invoice_id = 990940001;
update public.cases set client_name = 'mr. unit owner' where invoice_id = 990940002;
insert into public.cases (finance_system, invoice_id, category, status, invoice_date, unit_code, client_name, record_class,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('RE', 990940007, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-1', null, 'active', 1000, 1140),
  ('RE', 990940008, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-1', 'Typed Name', 'active', 1000, 1140),
  ('RE', 990940009, 'works', 'completed', '2020-12-01', 'PZ-UNIT-1', null, 'historic', 1000, 1140);
select pg_temp.ok((select lower(regexp_replace(client_name, '\s+', ' ', 'g')) = 'mr. unit owner' from cases where invoice_id = 990940007),
  'a new case with no client name takes the one name the unit''s other cases carry (case and spacing apart)');
select pg_temp.ok((select client_name = 'Typed Name' from cases where invoice_id = 990940008), 'a name that came with the case is kept');
select pg_temp.ok((select client_name is null from cases where invoice_id = 990940009), 'a historic record takes none');
insert into public.cases (finance_system, invoice_id, category, status, invoice_date, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('RE', 990940010, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-1', 1000, 1140),
  ('RE', 990940011, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-2', 1000, 1140);
select pg_temp.ok((select client_name is null from cases where invoice_id = 990940010),
  'the unit''s cases now carry two different names: none is taken');
select pg_temp.ok((select client_name is null from cases where invoice_id = 990940011), 'a unit with no named case gives none');
-- a unit's own client still wins
update public.units set client_name = 'Units Screen Name' where unit_code = 'PZ-UNIT-2';
insert into public.cases (finance_system, invoice_id, category, status, invoice_date, unit_code,
                          amount_before_vat_egp, total_incl_vat_egp) values
  ('RE', 990940012, 'works', 'not_started', '2026-12-01', 'PZ-UNIT-2', 1000, 1140);
select pg_temp.ok((select client_name = 'Units Screen Name' from cases where invoice_id = 990940012), 'a client set on Units wins');

-- the client from the planning sheet: only where there is none
update public.cases set client_name = null where invoice_id = 990940002;
update public.cases set client_name = 'Stored Name', client_email = null where invoice_id = 990940001;
select pg_temp.ok(
  (select jsonb_array_length(public.fill_client_from_sheet('GS', '[
      {"invoice_id":"990940001","client_name":"Sheet Name","client_email":"sheet@test.local"},
      {"invoice_id":"990940002","client_name":"Sheet Two","client_email":"not an address"},
      {"invoice_id":"999999999","client_name":"Nobody","client_email":""}]'::jsonb, 'Test fill', false) -> 'changes') = 2)
  and (select client_email is null from cases where invoice_id = 990940001),
  'report only: two fills listed (an email, a name), nothing written');
select public.fill_client_from_sheet('GS', '[
      {"invoice_id":"990940001","client_name":"Sheet Name","client_email":"sheet@test.local"},
      {"invoice_id":"990940002","client_name":"Sheet Two","client_email":"not an address"}]'::jsonb, 'Test fill', true);
select pg_temp.ok((select client_name = 'Stored Name' and client_email = 'sheet@test.local' from cases where invoice_id = 990940001),
  'a stored name is kept, the missing email is filled');
select pg_temp.ok((select client_name = 'Sheet Two' and client_email is null from cases where invoice_id = 990940002),
  'a missing name is filled; text that is not an address is not taken as an email');
select pg_temp.ok((select count(*) = 2 from change_log where note = 'Test fill'), 'each fill is in the change history');

-- only the server script may call it
set local role authenticated;
select set_config('request.jwt.claim.sub', '00000000-0000-0000-0000-000000000001', true);
do $$
begin
  perform public.fill_client_from_sheet('GS', '[]'::jsonb, 'Test fill', false);
  raise exception 'FAILED: a signed-in person could call fill_client_from_sheet';
exception when insufficient_privilege then
  raise notice 'ok   a signed-in person cannot call fill_client_from_sheet';
end $$;

rollback;
