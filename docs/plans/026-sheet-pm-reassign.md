# 026 — Bring open cases' PMs in line with the planning sheet

Asked by the owner 2026-12-04, after a comparison showed 89 open cases whose
PM in the sheets differs from the tool (69 of them Tuban units held by the
team leader in the tool and by Clara Ayman in the sheets).

- `0034_sheet_pm_reassign.sql`: `reassign_from_sheet(system, rows, note,
apply)`, service key only. Same effect as the Assign dialog: hand-over or
  shared, earlier holders kept as previous, one change-history line per case.
- `load-sheet-update --reassign-pms` and `sheetPmNames` (reads "A / B", fixes
  the "Moahmed" spelling).

Checked: `supabase/tests/sheet_pm_reassign.test.sql` (9 checks), a unit test,
and a report-only run on live before applying.
