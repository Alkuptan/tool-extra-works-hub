# 010 — Unit newsletters

Roadmap item 9. Spec: `docs/SPEC.md` → thing 17, screens 18–21.

## Decisions taken with the owner (2026-11-12)

- Everything in the old newsletter tool moves across, past cycles included.
- Before Delivery units use the photos page with Before Delivery dates and
  the hub's Before Delivery status.
- Admins do everything; a PM works on units where they hold a current case;
  viewers read and export.
- The old tool is left running as it is (newsletter work moves to the hub).

## Built

- `0017_newsletters.sql`: `newsletter_units` (the owner's settings per hub
  unit), `newsletter_case_ticks`, `gantt_schedules` (now per case) and
  `gantt_activities`, `unit_photos` + private `unit-photos` bucket (folders by
  unit), `editions`, `edition_units`, `newsletter_templates`, `mail_settings`,
  `pm_mail_routing`; views `newsletter_quotations` (open Works cases in the
  shape the engine expects) and `newsletter_unit_index`; `pm_holds_unit`,
  `can_read_nl_unit`, `can_write_nl_unit`, `can_write_case`; admin
  `storage_usage()`.
- The old tool's code under `src/lib/newsletter/` (engine, exports) and
  `src/features/newsletter-*` / `newsletters`; its sheet upload, upload
  history, PM name mapping and "missing from sheet" are gone.
  `newsletter-units/queries.ts` builds the old unit shape from the hub.
- Before Delivery: start = Before Delivery window start, finish = expected
  finish, third panel = contractual delivery, pill = worst Before Delivery
  status of the ticked cases; never a Gantt (`to-view.ts`, `card-labels.ts`).
- Screens under Newsletters (tabs): Overview, Units (stream filter, 50 per
  page), What changed, Export (one unit at a time), Cycles, Email, Design
  (admin, a real preview per master), Storage (admin). The old Quick screen
  had already been folded into Units.
- Live newsletters are dated today (DECISIONS 0024); cases find their unit
  by `unit_id_for_code()` (DECISIONS 0025).
- `scripts/migrate-newsletters.ts` (`pnpm migrate-newsletters[:local]`):
  dry run by default, `--apply` to write; units by code, cases by invoice
  then quotation on the same unit, people by email; photo ids kept so past
  cycles still find their photos; prints everything it could not match.

## Checked

`newsletters.test.sql` 25 checks plus the nine other SQL files; 440 unit
tests; e2e; build; browser as admin (cycle, rename, photos, timeline, JPG
export recorded with photo references), as PM (own unit only, others 404,
Design/Storage refused) and as viewer (read-only, export available).

## Not now

Sending from the tool; reading photos from SharePoint directly.
