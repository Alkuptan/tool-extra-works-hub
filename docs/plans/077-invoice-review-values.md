# 077 — Invoice review: invoice value, the difference, a row per agreement

**Asked (owner, 2026-12-21):** "review the previous and current for contractor
to make the invoice value, also review the pm poc vs the contractor current
poc and show me the diff, also make it case by case from the contractor side
like each serial not each quotation so if a quotation have more than one
agreement to see the agreements in seperate rows".

## What is built (no database change)

- **Invoice value**: the value in the file x (contractor total - before),
  beside what the file claims and their ratio (1.14 = with 14% tax). A note
  when "this month" in the file is not total minus before, and when the value
  in the file is not the agreement in the tool (with or without 14%).
- **Difference**: contractor total minus PM at the month's end, as a
  percentage and in agreement money; PM now and the difference against it
  (in the download). The summary adds the invoice value worked out, the claim
  and the money the contractor is ahead by.
- **A row per agreement**: a serial held by two agreements of the contractor
  gives two rows, each with its own agreement, share and revenue; the file's
  own figures stay on the first, and the line is counted once.

## Checks

`tests/unit/contractor-invoices.test.ts` (9); the owner's four November files
against the earlier live read: the value worked out equals the claim for Golf
(134 moved lines, ratio 1.00) and is the claim without 14% for Marina GS (85
lines, ratio 1.14); on the test copy in a browser with a serial held by two
test agreements.
