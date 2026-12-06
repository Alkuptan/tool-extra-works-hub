# 033 — One sheet for unit dates, legacy units, After / Before from the dates

Asked by the owner 2026-12-06: a sheet to upload and download with each
unit's handover, readiness and contractual delivery date, so After / Before
Delivery can be told; a unit not in the sheet is a legacy unit, already
delivered. Their choices: only units with cases become legacy by being left
out; a case paid from 6 months before the delivery date is After Delivery,
earlier is Before Delivery; current cases are left as they are.

Live figures before building: 5,919 units, 3,392 with none of the three
dates; 1,463 units carry works cases, 59 of those codes are not in the list
(174 cases); 3 works cases have no After / Before.

- **Sheet** (`src/features/units/dates.ts`, pure and unit-tested; page
  `/units/dates`, admin): download as Excel date cells, upload read by
  heading, compared in the browser, preview, one note. Follows the client
  template of plan 019.
- **`set_unit_dates(rows, note)`** (0039): per changed unit, the three dates
  through `admin_update_unit_field` (history, kept as typed), the legacy tag,
  new units added; then cases with no stream are filled.
  `unit_dates_sheet()` gives the units with case counts and the unit codes
  cases carry that the list lacks.
- **`units.is_legacy_unit`**: `case_overview` treats it as a unit not in the
  list (`unit_found`), so its cases keep payment + 30 days instead of
  "waiting for handover".
- **`stream_by_dates(paid, unit)`** and the `cases_stream_default` trigger:
  only when a works case has nothing set.

Not done: changing After / Before on cases that have it (about 320 would
differ from the rule); the owner chose to leave them.

Migration 0039. Admin only, in the function, the page guard and the spec
role table, with tests.
