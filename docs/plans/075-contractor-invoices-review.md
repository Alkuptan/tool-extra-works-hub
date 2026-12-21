# 075 — Review the contractors' invoices in the tool

**Asked (owner, 2026-12-21):** "what if i gave you the invoices sheets and
review the poc for the agreements and calcultae the revenue, note that the
revenue calculator is based on agreement to dry cost like if invoice is 200
egp, dry cost is 100 and the agreemnt is 50 egp, this means that if i do 25%
of the 50egp the revenue equals to 25 egp ... these are the main invoices for
the main contractors"; then "yes build it into the tool, use the pm progress".

## Step 1 (this pull request)

- Screen `/contractor-targets/invoices`, admin only, opened from Contractor
  targets ("Review contractor invoices"). Slice `src/features/contractor-invoices/`.
- `parse.ts`: the Red Sea workbooks read in the browser, three layouts found
  by their headings (Golf statement; Marina for Gouna Services; Marina for OD
  Real Estate). Hidden tabs and tabs of another kind are left out and named.
  The contractor and the system are guessed from the file and can be changed.
- `0080 contractor_invoice_lines(month, keys)`: admin only, a read. For each
  system + serial: the agreements with the case, the agreement in EGP, the
  case invoice before VAT, the dry cost (on record, else the sum of the
  case's agreements), the PM progress at the month's start, its end and now.
- `match.ts`: system + contractor + serial; revenue = invoice x agreement /
  dry cost x progress, on the PM's progress; the contractor's beside it; a
  check per line; a summary per file. `sheet.ts`: the Excel download.
- No new table, nothing stored, no permission of an existing screen changed.

## Not now

- Storing the lines per month and feeding the contractor's progress
  (`agreement_progress`) from them, in place of the template upload.
- Other contractors' files (each needs its layout in `parse.ts`).

## Checks

`supabase/tests/contractor_invoice_lines.test.sql` (10),
`tests/unit/contractor-invoices.test.ts` (8), the owner's four November files
read on the test copy as admin (3,461 / 982 / 317 / 162 lines, the same lines
as the earlier analysis); a PM and a viewer cannot open the screen.
