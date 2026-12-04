# 025 — Targets as an Excel workbook

Spec: `docs/SPEC.md` (Targets as Excel). Asked by the owner 2026-12-03: PMs
want to work their figures in Excel; the owner wants everyone's in one file,
by PM and case.

- `features/targets/export.ts` (pure: the sheets as rows) and
  `components/targets-export.tsx` (the button; SheetJS loaded in the browser
  only, as on Contractor targets).
- A PM: one sheet. Admin / viewer: "By PM", "All cases", then a sheet per PM.
- It exports what the list shows, so the month and the PM / contractor filters
  apply. No database change, no new permission: the rows are the ones the
  person already sees.

Checked: unit tests for the layout and tab names; the file downloaded and
read back in a browser on the local copy.
