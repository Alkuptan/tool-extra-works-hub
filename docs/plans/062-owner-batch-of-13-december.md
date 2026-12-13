# Plan 062 — Paid date, zone and client; client emails; a team's unassigned cases; hold reason

Asked by the owner, 2026-12-13 (two messages). One pull request per step.

1. Paid date = invoice date, zone = sector, the stream follows; the client's
   name from the planning sheet where the register has none (this step).
2. Client emails on the case page: the email's text shown (and hidden again),
   the greeting before the client's name editable as on the newsletter, and a
   project manager adds / changes the client's email on their own cases.
3. A team's members see their team's unassigned cases and work on them;
   giving a case to someone stays with the team leader and the admin.
4. A hold reason that is changed is saved, and written on the case's notes.

## Step 1 — paid date, zone, stream, client name

**What was wrong** (live, read-only counts, 2026-12-13):

- The iGouna invoice files carry no "paid on" column, so the import never
  filled it: 32 cases that are not historic had an invoice date and no paid
  date (30 of them open). The owner: "the invoice date is the invoice paid on".
- After / Before Delivery is worked out from the paid date, so those cases
  had none either: all 26 open cases with no stream had no paid date.
- 28 open cases had no zone; "the sector is the zone".
- 16 open cases had no client name: they came from the planning sheet on
  2026-11-11 and were never in an invoice file; the sheet loader did not read
  the sheet's "Client Name" column.

**Changed** (migration 0068):

- A case with no paid date takes its invoice date (when it comes in, and when
  an invoice date arrives later). A paid date already there is never moved.
- A case with no zone takes its sector; with no sector either, the zone of the
  unit's other cases.
- Both run before the stream rule, so After / Before Delivery follows in the
  same save (it still needs the unit's dates: no dates, no stream).
- Historic records are left as they are (5,350 have no paid date).
- The cases already in the register are filled once when the change goes
  live; each filled value is in the Activity log with the note "Filled by
  rule: paid date = invoice date, zone = sector (plan 062)".
- `pnpm load-sheet-update` also takes the sheet's "Client Name" and "Client
  E-Mail", only where the case has none (`fill_client_from_sheet`).

**Expected on live:** 32 paid dates; 20 of the 28 zones (4 from the sector, 16
from the unit's other cases; 8 have no source); streams for those of the 26
whose unit has a delivery or handover date. From the sheets of 2026-12-06: 11
client names (2 on open cases), no emails (the sheet's are already in). 14 of
the 16 open cases with no name are not named in those sheets either.

**To know:** a paid date that an admin empties is filled again from the
invoice date at the next change of the case's invoice date, zone, sector or
unit; type the right date instead of emptying it.

**Checked:** `supabase/tests/paid_date_zone.test.sql` (14 checks).

**Not now:** a unit that has no delivery / handover date gives no stream
(3,398 units): the dates come from Units → Unit dates sheet.
