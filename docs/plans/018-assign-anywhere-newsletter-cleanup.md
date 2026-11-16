# 018 — Assign from anywhere; Assignments page removed; newsletter clean-up

Spec: `docs/SPEC.md` → thing 5 (where the PM is changed), the newsletter
section ("Changed 2026-11-16"), the role table. DECISIONS 0036, 0037.
Asked by the owner 2026-11-16.

## Built

- `0027_assign_hold_today_cycle.sql`: `unassign_case`; `admin_bulk_save` with
  unassign; `set_unit_hold`; `todays_edition`. No new table.
- Cases: `PmAssign` (dialog: assign, share, unassign) on the PM cell of All
  cases and the PM card of the case page; "No PM" in the PM filter; "→
  Unassign" in the bulk sheet. The Assign card on the case page is replaced
  by the PM card.
- Removed: `/assignments`, its nav entry, the assignment queue and bulk
  handover screens and their two actions (the database functions stay).
- Newsletters: tabs cut to Units, Email, Design, Storage; `/newsletters`
  opens Units; list filters and columns trimmed; two fixed patches; unit page
  with two independently scrolling panes; `HoldBox`; photos reduced to "Add
  photos" + the site photos folder box; the OneDrive link field, patch adder,
  pausing, batch export, cycles and What changed code deleted.

## Permissions (three places)

- Hold by a PM: `set_unit_hold` (admin, or `pm_holds_unit` and per case
  `holds_case`); `canHoldUnit` + the action; the role table row.
- Unassign: `unassign_case` (admin); `requireRole("admin")`; the role table.

## Tests

`supabase/tests/assign_hold_cycle.test.sql` (19 checks); unit tests for the
schemas and `canHoldUnit`. Browser: admin (unassign and reassign from All
cases, PM card dialog, No PM filter, newsletter tabs / filters / columns /
patches, removed pages give 404), PM (panes, hold then resume, My cases and
the case page show Hold with the reason, photos box), viewer (no hold, no add
photos).

## Not done, and why

- **The Before Delivery sheet**: the workbook has not been uploaded.
- **OneDrive sign-in with the PM's account**: needs a Microsoft app
  registration (dev team). The site photos folder box reads the folder
  OneDrive keeps on the computer instead.
