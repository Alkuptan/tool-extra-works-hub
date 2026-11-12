# 012 — Review fixes and speed

The owner asked for a whole-tool review before the dev team (2026-11-12).
Two code reviews (security; business rules) and a live timing check.

## Decided with the owner

- A PM leaving: only the database check (active PM login); no session
  banning. PMs lose their Microsoft account anyway.
- Margin derivable from invoice and agreement values: accepted. PMs need the
  agreement value with contractors and the invoice value with clients.

## Built (`0019_review_fixes.sql` and app)

- `current_pm_id()` requires an active login with the PM role.
- Newsletter helper functions: signed-in callers only.
- Contractual target 100% once Max Contractual has passed (late start after
  a short contract read "Ahead").
- `record_poc`: the week in El Gouna time; lowering a handed-over case
  reopens its handover (due again at 100%). `undo_email_sent` logs only real
  changes. `case_email_status`: 100% day in El Gouna time.
- `case_margins` for every case; dry cost falls back to the agreement value.
- Dashboard monthly sales and logs follow the zone/product/contractor/PM
  filters.
- iGouna imports report values kept because an admin changed them
  (`import_batches.overrides_kept`, import result and history).
- Contractor template: plain numbers are percent (1 = 1%); a cell formatted
  as a percentage is read as such.
- Paging: unique order for actual revenue and the Emails list.
- 29 February: DLP end matches the database (28 February).
- Speed (cause found in Cloudflare's statistics: "exceeded resources", and
  in the database: `case_overview` worked out all 12,164 cases' schedules
  for any join or sort):
  - newsletter cases read case by case (1.0 → 0.34 s; one unit 0.9 → 0.04 s);
  - All cases picks its 50 ids from `cases`, then reads those (1.9 → 0.06 s);
  - `case_email_status` reads cases without the schedule (0.56 → 0.03 s);
  - the page frame's menu counts run together;
  - Contractor targets builds only the opened engineer (828 → 80 KB);
  - What changed shows 50 units a page (849 → 170 KB).

## Checked

`review_fixes.test.sql` (16) plus the eleven other SQL files after a rebuild
from scratch; 446 unit tests; e2e; local production timings before/after.

## Not now

Dashboard (one 0.7 s database calculation over all cases); My cases for an
admin (500 rows; PMs see their own).
