-- Timeline templates: handing over at the end, and the duration is the
-- contractual one (mobilization is before it). Two photos on the photo
-- layout can sit side by side (plan 031).

-- Handing over takes the last days of the contractual duration: the short
-- figure, or the long one when the duration is at least `handover_long_from`.
alter table public.schedule_templates
  add column handover_days_short int not null default 7
    check (handover_days_short between 0 and 90),
  add column handover_days_long int not null default 14
    check (handover_days_long between 0 and 90),
  add column handover_long_from int not null default 150
    check (handover_long_from between 1 and 1500);

-- Handing over is now its own bar: take it out of the activity lists that had
-- it as a share. Not an edit made on a screen, so the audit trigger is off.
alter table public.schedule_templates disable trigger schedule_templates_audit;
update public.schedule_templates t
set activities = coalesce(
  (select jsonb_agg(a order by ord)
   from jsonb_array_elements(t.activities) with ordinality x(a, ord)
   where lower(btrim(a ->> 'name')) not in ('handing over', 'handover', 'hand over')),
  '[]'::jsonb)
where exists (
  select 1 from jsonb_array_elements(t.activities) a
  where lower(btrim(a ->> 'name')) in ('handing over', 'handover', 'hand over'));
alter table public.schedule_templates enable trigger schedule_templates_audit;

-- Two photos on the photo layout: one above the other (as before, null) or
-- side by side.
alter table public.newsletter_units
  add column photo_split text
    check (photo_split is null or photo_split in ('stacked', 'side_by_side'));
