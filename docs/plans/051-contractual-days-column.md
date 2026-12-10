# Plan 051 — a Contractual days column on the cases list

The owner, 2026-12-10: "I want to be able to make the contractual duration
column visible in the list or not, to choose that from the columns, also want
to be able to edit them from this view as admin, PM to not be able to edit
contractual durations."

## Built

- `contractual_days` in `columns.ts` and `COLUMN_KEYS`: not in the standard
  view, chosen from Columns; sorts by `contractual_duration_days` (a column
  of `cases`, so a plain sort); offered in the export.
- `DaysInput` in the row for the admin on a case that is not historic: a box
  and a Save days button that shows once the figure differs. It saves through
  `adminUpdateCaseField` (admin only; `admin_update_case_field` re-checks) with
  the note "Contractual duration typed on the cases list": on the case's
  history, revertible from the Activity log. Blank clears it.
- A PM and a viewer read the figure as text.

## Not changed

No database change, no permission change: a PM could not change the
contractual duration before and cannot now.
