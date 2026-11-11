# 002 — Calculated schedule fields, holidays, sortable case list

Roadmap item 1, plus the owner's request to sort and filter All cases by
invoice date and status. Spec: `docs/SPEC.md` → Case → Schedule fields.

## Source of the rules

`brief/data/Planning Extra Worls (AD).xlsm`, sheet `Main`, columns V, Y,
AE, AF, AH, AJ, AK, AN, AO, T, U, Q, BC, BJ. Copied as the sheet computes
them, with these deliberate differences (owner to confirm):

- **Open agreement days**: the sheet's `NETWORKDAYS.INTL(..., "0011000",
Holidays!A1:A6)` takes Wednesday + Thursday as the weekend and reads only 6
  of the 19 holidays. The tool uses Friday + Saturday and every listed holiday.
- **Duration** is computed as column Y does (agreement period for the
  quotation, else a default per scope, never above the contractual duration);
  the stored `duration_days` is used only when that cannot be computed.
- Where the sheet would show an error (no POC yet, no handover date on a unit
  that is not handed over), the tool treats POC as 0 and uses today + 30.
- Unassigned is treated as Not Started.
- **Duration** follows the workbook's saved values, not its formula text: the
  text reads MAX(agreement period, cd − 30) but 765 of 825 values are "longest
  agreement period, else scope default, else max(cd − 30, 30)", capped at cd.
- **PC Team** sums invoices VAT included within one finance system (285 of 289
  rows agree; the sheet sums its own rows, which are all GS).
- **Typed dates**: 80 planned starts and 5 planned finishes typed in the sheet
  are carried over as dates set by hand (`brief/data/schedule_overrides.csv`).

## Result against the workbook (today = 2026-11-11, 1,070 GS cases)

Schedule index 98%, planned start 97%, target 97%, duration 93%, delayed days
93%. Every remaining difference on open cases traced to: the sheet's Wed/Thu
weekend in open agreement days (129 of 129 reproduced), POC entered in the sheet
after the data snapshot, agreements added after the snapshot, and stale array
values in the sheet's Duration column.

## Database (`0009_schedule_fields.sql`)

- `holidays` (date, name) with RLS: everyone signed in reads; admin inserts,
  updates, deletes. Pre-filled with the 19 dates of the sheet's Holidays tab.
- `working_days(from, to)`: Friday/Saturday and holidays off.
- `unit_invoices_over_1m(unit_code)`: security definer, returns only a
  boolean, so a PM's "updates by" does not depend on cases they cannot see.
- `case_schedule` view (security_invoker), one row per case, `today` in
  Cairo time. `case_overview` re-created with its columns appended.

## Screens

- Case page: Schedule block.
- All cases: columns invoice date, status, schedule index, delayed days, Max
  Planned, Max Contractual; sort by clicking a heading (server-side); filters
  for invoice date from/to and schedule index.
- Holidays screen (admin edits, others read) under Settings-level nav.

## Tests

- Unit: filter/sort schema accepts known values only.
- SQL: worked examples per rule in `supabase/tests/schedule.test.sql`; PM
  cannot write holidays.
- Comparison script: 50 sampled AD cases vs the workbook's cached values, on
  the workbook's save date.

## Not now

Date change requests (revised finish dates stay as loaded), BD status
measure, the Lookups screen beyond holidays.
