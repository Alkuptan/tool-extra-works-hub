# Plan 052 — Targets names a case by its quotation

The owner, 2026-12-10: "I want the target list to show the quotation number
instead of the invoice, like GS-invoice to be GS-quotation."

## Built

- The Targets list and its Excel show `<finance system>-<quotation number>`
  for each case. A case with no quotation number keeps its invoice reference.
- `listTargetQuotations(month)` reads the quotations of the month's targets
  beside the page's other reads; the few cases with progress and no target
  are read by id (`listQuotationsOfCases`).

## Not changed

No database change. The cases list, the case page and every other screen
keep the case reference as it is. Sorting the Case column sorts what is shown.
