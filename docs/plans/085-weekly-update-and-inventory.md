# 085 — The weekly update reminder, and the Inventory sheet

Owner, 2026-12-22: a reminder at each week's start to update the system with
the sales sheet, the inventory, the readiness sheet, and the quotations and
agreements of the two systems.

## What

- `weekly_update_status()` (0084, admin only): the last applied upload of each
  of seven files, from `unit_imports` and `import_batches`.
- `src/features/imports/weekly.ts`: the list of files, the week's start
  (Sunday, Africa/Cairo), which are due. `WeeklyUpdate` on Due actions (admin):
  amber and open while a file is due, a quiet line once all are in.
- Inventory as a unit source: `parseInventory` (tab "Inventory Compiled
  Sheet", headings Projects / Unit / BUA); 0084 lets the source in, adds its
  unknown units, and applies a value only where the unit has none.

## Checks

`unit_imports.test.sql` (inventory adds / fills / keeps; the reminder is
admin only), unit tests (week start, due rule, the inventory tab), and on the
test copy the owner's three files uploaded one after the other: the box went
from 7 due to 4.

## Not now

Email or phone notifications; the handovers file on the list; counting the
reminder in the menu's number.
