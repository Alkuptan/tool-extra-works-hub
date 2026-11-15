# 017 — Bulk edit; My cases columns; scrolling list; the planning sheet's update

Spec: `docs/SPEC.md` → Screens 1 and 2, the role table. Asked by the owner
2026-11-15.

## Built

- `0026_bulk_edit_and_sheet_update.sql`
  - `admin_bulk_save(jsonb, note)`: admin only; loops over
    `admin_update_case_field`, `assign_case` and `admin_create_case`, so the
    same rules and history apply; one transaction; a refusal names the case.
  - `apply_sheet_update(rows, note, apply)`: service key only, like the
    initial load. Report mode writes nothing.
- `/cases/bulk` (admin): `BulkGrid`, the same filters as All cases.
- My cases: the standard columns and the column chooser (`saveCaseColumns`
  now accepts any signed-in person), then Last progress, Target this month
  and the progress box.
- `ScrollTable`: the list's frame is sized to the screen; sticky heading row;
  room under the last row. Used on All cases, My cases and the grid.
- `pnpm load-sheet-update[:local] -- --file <workbook> [--apply] [--list]`.

## The planning sheet update: rules

Gouna Services cases by invoice number, from table AD_Main ("Main" tab):

- taken: stream, scope, zone, invoice paid on, actual start, actual finish,
  contractual and planned duration, handover email status, status, progress,
  PM;
- a blank never wipes a stored value; progress only goes up; a PM is set
  only where nobody holds the case; Hold is never entered or left; Fees keep
  their status;
- not taken: unit codes, money, notes, revised finish dates;
- every change is in the change history, noted "From the planning sheet
  (file), date".

Preview on the live data, 15 Nov 2026: 155 changes (26 progress, 23 status,
17 planned and 11 contractual durations, 11 each of stream / scope / zone /
paid on / handover email status, 10 PMs, 9 actual finish, 4 actual start);
left alone: 2 fees cases the sheet calls Completed, and invoices 11397 and
11398, which are not in the register yet (not in an iGouna import).

## Tests

`supabase/tests/bulk_edit.test.sql` (21 checks); `tests/unit/bulk-edit.test.ts`.
Browser: admin (list frame, grid: type, tick and assign, add a row, save, a
refused save changes nothing), viewer and PM (no grid), PM (My cases columns,
chooser, progress boxes).

## Not now

- Arrow-key movement and paste from Excel in the grid.
- The Before Delivery workbook (this script reads the AD one).
