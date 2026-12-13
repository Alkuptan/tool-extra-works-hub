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

## Step 2 — the Client emails tab

**Asked:** "the handover screen attached have no details for the email make it
availabe but also be able to hide it"; "be able to edit the prefix before the
name … like what is done in the newsletter tab"; "allow pms to modify and
access the client email not admin only".

**Changed:**

- Under each email still to send, the tab shows the email as it will be
  written (To, Cc, subject, text), with Hide / Show the email text. It follows
  what is typed above it (key points, completion date, the greeting).
- "The email greets": a title to pick and the name after "Dear". A title
  already written in front of the client's name is lifted out and picked.
  Not stored: it serves the email being prepared.
- "Save for this client" beside the Client email box, for the admin and for
  whoever holds the case (0069 `set_case_client_email`): on the unit when it
  is in Units (all its cases and its newsletter follow), else on the case.
  Not on a legacy case, never emptied, each change in the history.

**Checked:** `supabase/tests/client_email.test.sql` (16 checks: viewer and
another PM refused, legacy refused, not emptied, bad address refused, kept on
the unit, history under the PM's name); in a browser as a PM and as a viewer.

**Not now:** remembering the chosen title per client (the newsletter's titles
are kept per unit for the newsletter page; the emails do not read them yet).

## Step 3 — a team's unassigned cases

**Asked:** "the team to see all the unassigned cases for them and work on it
but only the pm to assign" (earlier the same day: "only the leader to asign").
Built as: the team leader and the admin assign.

**Was:** only the team's leader read the running cases nobody holds in the
team's zones, and could only give them out; the PMs of the team did not see
them at all.

**Changed** (0070): `my_team_ids()` (the team my PM record names, and the ones
I lead; an inactive PM has none). `my_case_ids()` reads the unassigned cases
of those teams' zones; `holds_case()` is also true on such a case, so every
rule that asks it (progress, notes, hold, updates, emails, requests, client
email) lets the team's PMs work on it. `assign_refusal` / `unassign_case` are
not touched. Once the case is given to someone, the others no longer read it.

**On screen:** the cases appear on each team member's list with "No PM" and
the team's name, as they did for the leader; the "No PM (open cases)" filter
finds them; the list's description says so. A member's count of open cases
and "weekly update missing" include them. No target (no PM = no target).

**To know:** a zone with no team (Siba on live) shows its unassigned cases to
nobody but the admin: set the team on Project managers → Zones. Newsletters
are not part of this: a unit's newsletter still belongs to the PMs who hold
its cases.

**Checked:** `supabase/tests/team_unassigned.test.sql` (14 checks);
`zones_teams.test.sql` updated (one check said the old rule). Timed as a PM
holding 601 cases with 103 unassigned in the team's zone: the list's read
rule 30 ms.

## Step 4 — the hold reason in the notes

**Asked:** "i want the hold reson to update and be added to the notes".

**Changed** (0071): a trigger on `cases.hold_reason`. A new or changed reason,
from the Hold button (`pm_set_hold` / a decided request → `apply_hold`) or
from the case's form (`pm_update_case`), puts "[date · name] Hold reason: …"
on top of the notes, with a line in the history. The same reason saved again
adds nothing; a load by script adds nothing; notes that are full (5,000
characters) are left alone and the reason still saves in its box.

**Checked:** `supabase/tests/hold_reason_notes.test.sql` (8 checks).

## Step 5 — the client's name from the unit's other cases

**Asked** (after the fills on live): "yes make it a standing rule".

On live, 2026-12-13: 11 names filled from the After Delivery sheet of
2026-12-06 (the client fill alone; nothing else of the sheet was applied),
then 9 open cases took the name of their unit's other case by hand. 5 open
cases remain without a name: no other case of the unit has one.

**Changed** (0072): the rule of step 1 (`case_fill_from_invoice`) also gives a
case with no client name the name the unit's other cases carry, when they
agree on one (compared without case and spacing). It runs on a new case and
when the case's unit is written. Not on historic records; a client set on
Units still wins; different names on the unit's cases give none.

**Checked:** six more checks in `paid_date_zone.test.sql` (20 in all).
