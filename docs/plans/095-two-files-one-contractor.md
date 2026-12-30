# Plan 095: two files of one contractor in a saved month

Asked 2026-12-30: the owner reviewed two files of the same contractor and
system for December (different cases in each) and Save refused them.

## What changes

- `filesToKeep` joins the files of one system and contractor into one kept
  invoice: names joined with " + ", lines after each other, totals added.
- `sameLineTwice` replaces `sameInvoiceTwice`: Save is refused only when a
  line worth listing (same serial) is in two files of the same contractor and
  system, naming it.
- No migration: `contractor_invoices` keeps one row per month + system +
  contractor.

## Tests

Unit: two files kept as one, approved totals found again on Open; a line in
both files is refused.

## Not now

Adding a second file to an invoice already saved without the first file on
screen: both files are reviewed together.
