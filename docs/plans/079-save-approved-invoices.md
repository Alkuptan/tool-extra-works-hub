# 079 — Save the approved invoice per month

**Asked (owner, 2026-12-21):** "save the approved invoice per month in the system".

## What is built

- Migration 0081: table `contractor_invoices` (admin-only RLS in the same
  file): month, finance system (GS / OD), contractor (golf / marina), file
  name, lines read, the lines kept with `approved`, totals of the saving day,
  saved by / at. Unique on month + system + contractor.
- Actions (`contractor-invoices/actions.ts`, admin, Zod, `Result`):
  `saveInvoiceReview` (upsert), `savedInvoiceReview` (a month with its lines),
  `removeInvoiceReview`. Query `listSavedInvoices` (no lines).
- Screen: "Save for <month>" beside Download Excel; a "Saved months" card with
  Open and remove. Open rebuilds the review from the kept lines and the tool's
  figures of now, with the approved totals restored.
- `match.ts`: `filesToKeep`, `approvedOfKept`, `sameInvoiceTwice`;
  `InvoiceFile.linesRead` so the summary still counts the whole file.

## Not now

Freezing the revenue of a saved month; keeping the Excel files; feeding the
contractor's progress from a saved invoice. (The table joined "Download a
full copy" later: 0083.)

## Checks

`supabase/tests/contractor_invoices_saved.test.sql` (14: admin writes, PM /
viewer / signed-out read and write nothing, one per month + system +
contractor); unit tests (12); in a browser on the test copy with the four
November files: save, reopen (same summary, same approved totals), change and
save again (asked, replaced), remove.
