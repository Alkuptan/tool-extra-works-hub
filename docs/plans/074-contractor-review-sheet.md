# 074 — A sheet to review the contractors' invoices

**Asked (owner, 2026-12-21):** "i want to be able to export and download a
file that have the following data, the quotation number the contractor and
the contractor serial gs or od, and the poc of the pm currently, so that i
make a vlookup and review the contractor invoices, i want them both before
and after stream".

## What is built

- `contractor_review_sheet()` (0079): one read, a line per agreement of a
  works case that is not historic, with the quotation, the subcontractor, the
  subcontract serial, the system (RE reads OD), the agreement ID, the unit,
  the stream, the PMs and the latest progress recorded. Security invoker: the
  caller's own read rules apply. One JSON value, so the API's 1,000-row limit
  does not cut it (about 5,800 lines on the live register).
- `contractorReviewRows` (a read, like `exportCases`), `review-sheet.ts` (the
  layout, pure) and the button `ReviewExport` in the header of Contractor
  targets. The workbook is built in the browser.
- No amounts in the sheet. No new table, no permission change.

## Checks

`supabase/tests/contractor_review_sheet.test.sql`,
`tests/unit/contractor-review-sheet.test.ts`, the file downloaded on the test
copy.
