# 023 — Fill the older cases from the 2024 and 2025 workbooks

Spec: `docs/SPEC.md` (Legacy cases, Old planning sheets; the role table).
DECISIONS 0044, 0045. Asked by the
owner 2026-12-02, with three workbooks: AD 2025, AD 2024, and the follow-up
sheet as of 24 March 2024.

## What the workbooks hold

All three list Gouna Services invoices. Against the live register (after the
final AD sheet was applied the same day):

| Workbook                                        | Invoices | Already in a newer workbook | Taken |
| ----------------------------------------------- | -------- | --------------------------- | ----- |
| AD 2025 ("Main")                                | 951      | 0                           | 951   |
| AD 2024 ("Main", headings on row 2)             | 1,607    | 397                         | 1,210 |
| 24 March 2024 ("Progress Sheet For All (Post)") | 2,149    | 380                         | 1,769 |

The cases they cover were nearly empty in the tool: no progress, start date
or duration; the 1,765 from March 2024 ("historic") had no stream, scope,
zone, paid date or PM either.

## Built

- `0033_old_sheet_fill.sql`: `apply_old_sheet(system, rows, note, apply)`,
  service key only.
- `scripts/old-sheet-rows.ts` (the three layouts, older spellings of zones
  and PMs, the date each row carries) and `scripts/load-old-sheets.ts`
  (`pnpm load-old-sheets -- --newer <final AD> --book 2025=… --book 2024=…
--book 2024-03=… [--apply]`).

## Legacy (the owner's direction, same day)

Old cases are history: keep everything the sheets hold, tag them "Legacy",
and let only the admin change them. `cases.is_legacy`, the guard trigger,
`set_case_legacy`, the tag and filter on All cases, the tag and the admin's
switch on the case page, and the PM's controls hidden on a legacy case.
Tagged on the live data (counted before applying): 7,114 historic invoices,
605 closed BD works nobody holds, and about 2,150 closed cases from the 2025
and 2024 workbooks. The 13 open BD cases without a PM are left as they are.

The loader also brings notes (with the hold reason), client emails, and the
contractor into the notes where the register has no agreement.

## Not taken

Money, unit codes, client names, weekly progress history (the "Progress
Update sheet" weeks carry no dates), agreements, and the BD side (no old BD
workbook was given).

## Checked

- `supabase/tests/old_sheet_fill.test.sql` (31 checks), 8 unit tests, one
  screen test (tag a case, filter by it, remove the tag).
- A report-only preview against a copy of the live list before applying.
