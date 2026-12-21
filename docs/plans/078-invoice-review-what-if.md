# 078 — Invoice review: try a figure and see the invoice and the revenue move

**Asked (owner, 2026-12-21):** "i want after the review to make like an export
excel to further analys, or amke the invoice live in the system so that if i
cahnged a % in the invoice to see how will it affect the revenue ... iam live
on what the invoice will do to revenue and the invoice amount changing".

## What is built (both; no database change)

- **On the screen**: an Approved total box per line (starts as the
  contractor's total). Approved value = value in the file x (approved -
  before); revenue = case invoice x share x (approved - before). Totals above
  the list for the lines in view: invoice as claimed / as approved, revenue on
  the approved progress, revenue on the PM progress. "Approve at the PM
  progress" (lines where the contractor is ahead, never under "before") and
  "Back to the invoice".
- **In the download**: each file tab ends with APPROVED TOTAL (a value, what
  was typed on the screen) and three formula columns with a total row, so the
  same what-if works in Excel.
- The typed figures are screen state only (`Approved` in `match.ts`): nothing
  is stored, a new review clears them.

## Not now

Saving an approved invoice per month and feeding the contractor's progress
(`agreement_progress`) from it.

## Checks

`tests/unit/contractor-invoices.test.ts` (10); on the test copy in a browser:
a typed figure, "Approve at the PM progress", "Back to the invoice", and the
formulas read back from the downloaded workbook.
