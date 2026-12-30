# SPEC.md — the business contract

> The contract for **Extra Works Hub**, version 1. Agreed with the tool owner
> (pmoteam@elgouna.com) on 2026-11-11. Nothing gets built that isn't in this
> file. Version 1 is sized to the template's caps (7 things, 10 screens, 3
> roles). Everything else is in `brief/ROADMAP.md` and arrives through
> `/new-feature`, one feature at a time.
>
> **Built on 2026-11-11.** Differences from this contract as first written are
> listed under "As built" at the end.

## Purpose

Keep one register of every **extra-works case** in El Gouna (one case = one paid
invoice for extra works on a unit), assign each case to a project manager, and
let each project manager record progress on their own cases only.

Today this lives in two Excel workbooks that the owner updates by hand:
`Planning Extra Worls (AD).xlsm` (table `AD_Main`) and
`Planning Extra Works (BD).xlsx` (table `Table1`). New invoices are copied in
from reports downloaded from **iGouna**, the system that links Sales, Finance
and the projects team. Progress (POC, percentage of completion) is collected
from each PM every week and typed into a Week 1–52 grid.

### The pains v1 must remove

1. Copying new invoices and agreements from iGouna downloads by hand.
2. Two workbooks with two invoice serials that can collide.
3. PMs cannot see or update their own cases; everything goes through the owner.
4. Weekly POC is typed by the owner into a grid, and "previous" and "current"
   are found by column position.
5. PM turnover: cases typed as "A / B" with no record of who handed over to whom.
6. Fees (admin, design, land utilization, storage, violation) mixed in with
   construction works.

## Two fields that must never be merged

- **Finance system**: `GS` (Gouna Services) or `RE` (OD Real Estate). Each has
  its own invoice, quotation and agreement serials.
- **Stream**: `After Delivery` or `Before Delivery`. Set per case. It does
  **not** follow the finance system: 203 GS cases are Before Delivery and 7 RE
  cases are After Delivery.

A case is unique by **finance system + invoice ID**. It is shown everywhere as
a reference with a prefix: `GS-11396`, `RE-1839`. Searching a bare number lists
matches from both systems.

## Users & roles

Employees only. Three roles.

| Capability                                                                  |           Admin           |                        Project manager                        |              Viewer              |
| --------------------------------------------------------------------------- | :-----------------------: | :-----------------------------------------------------------: | :------------------------------: |
| Upload iGouna reports                                                       |            yes            |                              no                               |                no                |
| Upload the unit source workbooks (All Sales, handovers, Ready Units)        |            yes            |                              no                               |                no                |
| See cases                                                                   |            all            |                        own cases only¹                        |               all                |
| See invoice value and agreement value                                       |            yes            |                           own cases                           |               yes                |
| See margin and dry cost                                                     |            yes            |                            **no**                             |                no                |
| Assign, share, reassign or unassign a case's PM                             |            yes            |                    team leaders, own team²                    |                no                |
| Set the team of each zone                                                   |            yes            |                              no                               |                no                |
| Enter current cumulative POC                                                |            all            |                           own cases                           |                no                |
| Enter a POC lower than the last one, with a reason                          |            yes            | own cases, down to the month's start figure; lower by request |                no                |
| Edit notes, hold reason, action required                                    |            all            |                           own cases                           |                no                |
| Choose Not started / In progress / Completed by hand                        |            no             |                              no                               |                no                |
| Put a case on hold / take it off hold                                       |            all            |                    own (and team's) cases                     |                no                |
| Set Cancelled / VOID, or reopen such a case                                 |            yes            |                              no                               |                no                |
| Change an imported figure (invoice value and similar)                       |    yes, note required     |                              no                               |                no                |
| Add a case by hand (not from an iGouna report)                              |    yes, note required     |                              no                               |                no                |
| Edit cases in bulk (fields, assign, add) in one save                        |    yes, note required     |                              no                               |                no                |
| Set contractual durations for ticked rows or a pasted list of quotations    |    yes, note required     |                              no                               |                no                |
| Choose own columns on All cases / My cases                                  |            yes            |                              yes                              |               yes                |
| Add a note to a case from the cases list                                    |            all            |                    own (and team's) cases                     |                no                |
| Type a case's progress on the cases list                                    |            all            |                           own cases                           |                no                |
| Export the filtered cases to Excel, choosing the columns                    |            yes            |                     yes (their own cases)                     |               yes                |
| Change a case's durations (contractual and planned)                         |    yes, note required     |                              no                               |                no                |
| Change a unit's dates by hand                                               |    yes, note required     |                              no                               |                no                |
| Manage users, the PM list and lookup lists                                  |            yes            |                              no                               |                no                |
| See schedule fields (planned dates, targets, delays)                        |            all            |                           own cases                           |               all                |
| Manage the holiday list                                                     |            yes            |                              no                               |                no                |
| Ask for a new finish date (date change request)                             |             —             |                           own cases                           |                no                |
| Withdraw a request still waiting                                            |             —             |                         own requests                          |                no                |
| Approve / reject a request; change a finish directly                        |    yes, note required     |                              no                               |                no                |
| Put on hold / resume directly                                               |    yes, note required     |                  own cases, reason required                   |                no                |
| Mark a unit's newsletter as on hold (the newsletter only), or take it off   |            yes            |                  own units, reason required                   |                no                |
| Upload the monthly finance deferred files                                   |            yes            |                              no                               |                no                |
| See finance deferred and the comparison                                     |            yes            |                            **no**                             | only if the admin switches it on |
| Switch finance figures on / off for viewers                                 |            yes            |                              no                               |                no                |
| Enter the monthly revenue requirement; generate, override and issue targets |            yes            |                              no                               |                no                |
| Reset / recalculate targets (all or chosen PMs); hold a case's target       |            yes            |                              no                               |                no                |
| See monthly targets                                                         |            all            |                    own cases, once issued                     |               all                |
| See the requirement, the gap and actual revenue                             |            yes            |                              no                               |  only if finance is switched on  |
| See the management dashboard (counts, values, sales)                        |            yes            |                              no                               |               yes                |
| See dashboard finance tiles (revenue, deferred, COGS, gross profit)         |            yes            |                              no                               |  only if finance is switched on  |
| Enter the monthly figures (on the Finance page)                             |            yes            |                              no                               |                no                |
| Record an update sent, appreciation or escalation                           |            all            |                           own cases                           |                no                |
| Prepare a welcome / handover email; mark it sent                            |            all            |                           own cases                           |                no                |
| Edit the email templates, survey link                                       |            yes            |                              no                               |                no                |
| Read and act on the cases, newsletters and emails of one's team's PMs       |             —             |                       team leaders only                       |                —                 |
| Set teams, team leaders and the list copied on every email                  |            yes            |                              no                               |                no                |
| Set a unit's client name and emails (by hand or from the template)          |    yes, note required     |                              no                               |                no                |
| Add or change the client's email from a case's Client emails tab            |            yes            |                    own cases (not legacy)                     |                no                |
| Remove old newsletter photos (Storage → reset)                              |    yes, typed confirm     |                              no                               |                no                |
| See which emails are due, overdue and sent                                  |            all            |                           own cases                           |               all                |
| See date change requests and their outcome                                  |            all            |                           own cases                           |               all                |
| Edit a unit's newsletter (ticks, timeline, photos, texts, overrides)        |            all            |                           own units                           |                no                |
| Export newsletters (JPG, PDF, PowerPoint) and prepare the covering email    |            all            |                           own units                           |     export only (all units)      |
| See newsletters                                                             |            all            |                           own units                           |               all                |
| Edit newsletter designs, email wording and Cc rules                         |            yes            |                              no                               |                no                |
| See the timeline templates (use them on a unit one may edit)                |            all            |                              all                              |               all                |
| Add, change or remove a timeline template                                   |            yes            |                              no                               |                no                |
| Put a unit in Patch 1 or Patch 2; mark its newsletter sent                  |            all            |                           own units                           |                no                |
| See the storage used                                                        |            yes            |                              no                               |                no                |
| See Due actions (what open cases still need, by whose move)                 |            all            |                           own cases                           |               all                |
| Download a full copy of the data (every table and the history)              |            yes            |                              no                               |                no                |
| Read the Help guide                                                         | own, and the other roles' |                              own                              |               own                |
| Read the Activity log (who did what, when and why, across the tool)         |            yes            |                              no                               |                no                |
| Revert one recorded field change (with a note)                              |            yes            |                              no                               |                no                |
| See the state of the saved case figures; ask for all to be worked out again |            yes            |                              no                               |                no                |
| See a legacy case                                                           |            all            |                           own cases                           |               all                |
| Change a legacy case (progress, fields, requests, updates, client emails)   |            yes            |                              no                               |                no                |
| Tag a case as legacy, or remove the tag (with a note)                       |            yes            |                              no                               |                no                |
| Link two cases of a unit as a sequence of works, or remove the link         |            yes            |                              no                               |                no                |
| Download and upload the unit dates sheet; mark a unit as legacy             |            yes            |                              no                               |                no                |
| Upload contractor progress; generate, edit and issue contractor targets     |            yes            |                              no                               |                no                |
| See contractor targets and progress                                         |            all            |                           own cases                           |               all                |
| Create and revoke data feed links for other teams                           |            yes            |                              no                               |                no                |

¹ "Own cases" = cases where the signed-in person has a **current** assignment.
For a team leader also their team's PMs' cases. And, for every project manager
of a team (plan 062, migration 0070): the running cases **nobody holds** in
one of the team's zones. Each of the team's PMs reads them and works on them
(progress, notes, hold, updates, client emails) until the team leader or the
admin gives the case to someone; from then on it is that person's. Only the
leader and the admin give a case to someone².

² A team leader gives a case only to the active PMs of their own team (themselves
included): a case their team holds, or a running case nobody holds in one of
their team's zones (they see those on their list too). A case another team
holds, or shares, is the admin's to move (plan 049, migration 0054).
Enforced by RLS, not only on screen. Margin and dry cost must be unreadable to
a PM at the database level (separate table or column-safe view), not merely
hidden.

Admins: the owner and whoever replaces them. Viewers: the management team. The
viewer role is built and tested now and may stay unused.

## Things (entities)

### 1. Case

One paid extra-works invoice.

**Added by hand** (2026-11-15, plan 016): an admin can add a case that is not
in an iGouna report — finance system, unit, works (with its stream) or fees,
amount before VAT and a note are required; quotation, scope, zone, client,
dates and both durations are optional. With no invoice number the case gets a
placeholder (from 900,000,001, marked "Placeholder number"); it is marked "Not
in iGouna report". If an import later brings the same invoice number, it fills
the imported figures as for any case. An invoice number already in the
register is refused.

**Durations**: iGouna gives none. The admin sets the contractual duration (the
period agreed with the client) and the planned duration on the case page, each
with a note.

Imported from iGouna (never typed, except by an admin with a note):

- Finance system, invoice ID, quotation ID, invoice date
- Client ID, client name; unit ID, unit code, sector, unit type
- Service (the iGouna description)
- Amount before VAT in EGP; VAT; total including VAT in EGP; currency amounts
  and rate; discount
- Dry cost (EGP). If iGouna has none, dry cost = total agreement value.

Typed in the tool:

- **Stream**: After Delivery / Before Delivery (must-fill before a PM is assigned)
- **Category**: Works / Fees. **Fee type** when Fees: Admin, Design, Land
  utilization, Storage, Violation, Other. Proposed automatically from the
  service text; admin can correct.
  **A scope that is a fee makes the case a fees case** (plan 083, owner
  2026-12-21): when a signed-in person sets the scope of a works case to
  Land Utilization, Storage fees, Violation, Admin fees or Design fees
  (written whole; "Storage Room" stays works) and no progress is recorded on
  it, the case becomes Fees with that fee type and the status Fees: it leaves
  the works lists and waits for no PM. The change is in the case history. The
  admin puts it back with the Category box.
- **Record class**: Active, Historic, Backlog. Historic = closed, read-only,
  no PM, excluded from PM statistics.
- Scope of work (choice from an admin-editable list), zone (from the unit's
  project)
- Status: Unassigned → Not Started → In Progress → Completed, with Hold,
  Cancelled, VOID as side states. Fees cases use status "Fees".
- **Status follows progress** (the owner, 2026-12-08, plan 044): on a works
  case Not Started / In Progress / Completed are never chosen by hand, by a
  PM or an admin: 0% = Not Started, above 0% = In Progress, 100% =
  Completed. People choose only Hold on / off (the PM on their own cases,
  the team leader, the admin) and the admin Cancelled / VOID. A case taken
  off hold, or reopened from Cancelled / VOID, takes the status its progress
  gives (Completed with that day as its finish when it is at 100%). The
  planning-sheet and iGouna loads keep the status they carry.
- Invoice paid date, actual start, contractual duration (days), actual finish
  - **The paid date is the invoice date** (owner, 2026-12-13): a case that is
    not historic and has no paid date takes its invoice date, when it comes in
    and when an invoice date arrives later. A paid date already there is kept.
  - **The zone is the sector** where no zone is set; with no sector either,
    the zone of the unit's other cases; a unit with no other case takes the
    zone that the units with the same letters in front of their code carry,
    when at least 10 of their cases have a zone and 95% agree on one.
  - **A case with no client name takes the unit's**: the name the unit's
    other cases carry, when they agree on one (plan 062 step 5).
  - **The client's name and email** come from the invoice file; the planning
    sheet's are taken only where the case has none; a unit's client set on
    Units wins everywhere.
- Notes, hold reason, action required, client email
  - **A hold reason is also a note** (plan 062): a new or changed hold reason
    puts a dated line with the person's name on top of the case's notes
    ("Hold reason: …"), so it shows as the latest note and stays after the
    case is resumed. The same reason saved again adds nothing.

Rules:

- **All money used for sales and progress is before VAT.** The VAT-inclusive
  total is stored for reference and for the finance comparison (later feature).
- Every admin change to an imported figure requires a note and is written to
  the change history (who, when, old, new, note). A changed figure is marked
  "overridden"; later imports report a difference instead of replacing it.

```
Unassigned ──assign PM──▶ Not Started ──POC > 0──▶ In Progress ──POC = 100%──▶ Completed
                              │  ▲                      │  ▲
                              ▼  │                      ▼  │
                             Hold                      Hold
any state ──admin──▶ Cancelled / VOID      (Fees cases: status "Fees", no POC)
```

#### Schedule fields (computed, roadmap item 1)

Worked out every time a case is read, so they always reflect today's date.
Nobody types them. "Today" is Cairo time.

| Field                      | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planned start              | A date set by hand (admin, with a note) wins. Then a sequence of works (below). Otherwise: base = invoice paid date + 30 days. Unit not in the unit list: base. Before Delivery: the later of base and 6 months before the unit's contractual delivery date. After Delivery, unit handed over: the later of base and handover date + 30. After Delivery, not yet handed over: handover date + 30, or today + 30 if that has passed                                                                                                                      |
| Duration                   | The longest agreement period for the quotation; else the scope's default (Outdoor Room 60, Unit Extension / Roof Room / Landscape Works 70, Swimming Pool / Arch. Modifications 80, SOG 15, Shutters / Jetty 25); else contractual duration − 30, at least 30. Never above the contractual duration                                                                                                                                                                                                                                                     |
| Planned finish             | A date set by hand wins. Then a sequence of works (below). After Delivery: planned start + duration. Before Delivery: contract finish − 30 days                                                                                                                                                                                                                                                                                                                                                                                                         |
| Contract finish            | A date the admin sets by hand wins (0086; cleared = the rule again). After Delivery: planned start + contractual duration. Before Delivery: contractual delivery date, and the Before Delivery window is measured to the date set by hand                                                                                                                                                                                                                                                                                                               |
| Max Planned                | Later of revised finish and planned finish                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| Max Contractual            | Later of contractual revised finish and contract finish                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| Target as of today         | Straight line from start to Max Contractual, 0–100%. Start = actual start if more than 30 days after planned start, else planned start. 0 for Not Started and Cancelled                                                                                                                                                                                                                                                                                                                                                                                 |
| PM target as of today      | Same line, to Max Planned                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| Delayed days               | 0 for Completed and Hold. Otherwise days past revised finish (else planned finish); if not yet past, (PM target − current POC) × duration                                                                                                                                                                                                                                                                                                                                                                                                               |
| Contractual schedule index | Cancelled, Hold, Completed pass through. Not Started: On Schedule until planned start, then Behind. Otherwise Delayed when target is 100%; Behind when target exceeds POC with more than 14 delayed days, or for short scopes (tent, SOG, shutters, electrical panel, pergola, tap, socket) within 15 days of Max Contractual and not ahead of target; Ahead when target is 0 and POC above 0, or POC is more than 1.15 × target; cases built by the Extra-Work Department are always On Schedule; else On Schedule. Blank for Before Delivery and Fees |
| Project schedule index     | Same logic against PM target and Max Planned, and more than 14 delayed days is always Behind                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Open agreement days        | Working days since payment while the case has no agreement (Friday, Saturday and listed holidays off)                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Project weight             | 1–4 by agreement value: under 100k, under 500k, under 1M, 1M and above                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Updates and photos by      | "No need" for Hold, Cancelled, Completed, VOID and design fees; "PC Team" when the unit's invoices in the same finance system, VAT included, total over 1M EGP; otherwise the assigned PM                                                                                                                                                                                                                                                                                                                                                               |

Acceptance: for 50 sampled cases the results equal the AD workbook on the same
date (the owner provides the workbook in `brief/data`). Where they differ, the
workbook's formula is checked and the rule above corrected with the owner.

#### Sequence of works (plan 032)

Two cases of the same unit can be linked so that one **follows** the other.
An admin sets it on the following case's page: the case it follows, the kind
of link, a gap in days (0 for none, minus for an overlap) and a note. A case
follows one case at a time; two cases cannot follow each other in a circle.
When a planned date of the following case was set by hand, it wins over the
link: the Sequence of works line says so in amber, naming the date, for
everyone who reads the case, and the dialog says it before a link is saved
(plan 060 step 5).

| Kind             | The following case                                    |
| ---------------- | ----------------------------------------------------- |
| Finish to start  | starts the day after the other finishes, plus the gap |
| Start to start   | starts when the other starts, plus the gap            |
| Finish to finish | finishes when the other finishes, plus the gap        |
| Start to finish  | finishes when the other starts, plus the gap          |

The other case's dates are its current ones: its actual start or finish when
it has one, otherwise its planned start and its planned finish as revised
(Max Planned: a hold or a revised date moves it), never the contractual
finish. The following case's other date is its own duration away. **No
mobilization is added**: the 30 days after payment, the handover + 30 and the
Before Delivery rules do not apply to a linked date. The dates are worked out
on read, so the following case moves by itself whenever the first one moves.
A date set by hand on the following case still wins. Setting, changing and
removing a link are kept in the case's history. Everyone who sees the case
sees what it follows and what follows it.

#### Before Delivery status (roadmap item 3)

For Before Delivery works cases only. Worked out on read, like the schedule.

- **Product group** decides the window. _Built form and modifications_ (Unit
  Extension, Interiors, Roof Room, Arch. Modifications, and any scope not
  listed): from **15 months** before the unit's contractual delivery date.
  _Pools, landscape and outdoor_ (Swimming Pool and its heater or jacuzzi,
  Landscape, Softscape, Pergola, Outdoor Room / Garden Room, Jetty, SOG,
  Shutters): from **6 months** before. A mixed scope ("Swimming Pool + Unit
  Extension") takes the longer window. An admin can set a case's group by hand
  (with a note), which replaces the one from the scope.
- **Window start**: the actual start if one is recorded; otherwise, if progress
  has been entered, the week of the first progress above 0; otherwise the
  default from the group. **Window end**: 30 days before contractual delivery.
- **Target today**: straight line from start to end, 0–100%. (Weight curves
  per product are a later feature.)
- **Status**, first match wins: **Completed** (status Completed or progress
  100%); **Hold** / **Cancelled** pass through; **Not due** (today before the
  window starts and no progress); **At risk for handover** (the unit's
  readiness date is earlier than the case's expected finish — the later of its
  revised finish and the window end); **Ahead** (progress more than 15 points
  above target); **Behind** (progress below target by more than 14 days of the
  window); otherwise **On track**. Once the window has ended (30 days before
  delivery has passed), a case that is not finished is **Behind** whatever its
  progress (0085); At risk for handover still comes first.
- Unit without a contractual delivery date: no window, status blank.

### 2. Agreement

A subcontract agreement against a case. Imported only.

- Finance system, agreement ID (unique per system), invoice ID, quotation ID
- Subcontract serial, subcontractor, engineer, period (days), date, currency,
  rate, total

Rules:

- Linked to its case by **invoice ID** in both finance systems.
- Case shows: value of agreement = sum of its agreements; contractor = the
  subcontractor with the highest total agreement value on the case; contractor
  serials = all of that subcontractor's subcontract serials, including zero and
  credit-note lines.
- Margin = (amount before VAT − agreement value) ÷ amount before VAT.
  Target margin uses dry cost. Admin only.

### 3. Unit

- Unit code (unique), project, built-up area
- Contract date, contractual delivery date, grace period
- Readiness date, snag start date, handover notice date, handover date
- Sales status, PM status, client-relations status

Loaded first from the "RE Status" table (see `data/units.csv`), then kept up
to date by uploading its three source workbooks (thing 16). An admin can
type or correct any date with a note; legacy units with no dates are handled
this way.

### 4. Project manager

- Name (unique), active yes/no, team, work email, known name variants
- Linked login when the person has an account

The PM list is separate from logins. Former PMs stay as inactive records so
history keeps their name. One built-in entry "Legacy (no record)" holds old
completed cases with no PM history.

### 5. Assignment

Links a case to a PM.

- Case, PM, type: **current** / **previous (handed over)** / **shared**
- From date, to date, note

Rules:

- Reassigning closes the old assignment and opens a new one. Nothing is deleted.
- Cases typed in the sheet as "A / B" are handovers: the first name is the
  current holder and the second handed the case over. They are loaded with a
  note "inferred from the sheet; date unknown" and show a "Handed over from …"
  label. Cases typed as "A & B" are loaded as shared, for the admin to confirm.
- **Locked PM** warning before reassigning a case that is Completed, Cancelled
  or above 50% POC.
- **Where the PM is changed** (2026-11-16, plan 018): on All cases (click the
  PM of a row), on the case page (click the PM card), and in the bulk sheet.
  Each can assign, share, or **unassign** (note required). Unassigning closes
  the assignment; the former PM stays on the history; a case not yet started
  goes back to Unassigned, one in progress keeps its status with no PM. All
  cases has a "No PM (open cases)" filter: the running cases nobody holds
  (since plan 049; it listed the old finished ones too and timed out). The separate Assignments page and its bulk
  handover are removed: the bulk sheet, filtered to a PM, does the same.
- **A team per zone** (plan 049 step 5, 2026-12-09). On Project managers →
  Zones the admin chooses a team for each zone (the list is every zone and
  iGouna sector name the works cases carry, with its number of cases). A
  running works case with no PM then belongs to the team of its zone (matched
  by zone, then by sector): the PM column says "Unassigned · Team 1", the
  team's leader sees it on their own list and gives it to one of their PMs. A
  zone with no team stays "Unassigned" for the admin. The team is never stored
  on the case: it follows the Zones list. Cases that have a PM are not touched.
- **Team leaders assign** (same step): a team leader has the same clickable PM
  on the cases list and the case page, offering their own team's PMs. They
  assign, share, reassign and unassign (note required) inside their team, and
  take the unassigned cases of their team's zones. Everything else is refused
  with the reason (footnote ² of the role table).
- **The import assigns by itself** when a new works invoice is on a unit that
  already has a running case with PMs: the new case goes to those PMs (the
  most recently invoiced running case if several), marked "Given by the
  import: same unit as …" on its history, status Not started. The stream is
  not asked for here. The import's result and its history say how many.

### 6. POC update

One entry each time progress is recorded. **Append-only** (enforce with a
database trigger).

- Case, week start (Saturday), cumulative POC (0–100%), entered by, entered at,
  reason (only when lower than the last entry)

Rules:

- The PM types **one number: the current cumulative POC**. The tool works out
  the week's increment, its value before VAT, and the previous figure.
- **Lowering a figure (plan 068).** A PM may enter a figure lower than the
  last one, with a reason, down to the figure the case started the month with
  and no further. An admin lowers to any figure, with a reason.
- **Below the start of the month: a request.** When a PM saves a figure below
  the month's start, nothing is saved and the box offers "Send for approval".
  The request ("Lower progress", with the figure and the reason) waits on
  Requests like a new finish date: one waiting request per case, the PM can
  withdraw it, the admin approves or rejects with a note. On approval the
  figure is recorded with the PM's reason. A request the case has already
  passed (its progress is at or below the figure asked for) cannot be
  approved, only rejected.
- **The start of the month.** On the first of each month the tool keeps every
  works case's progress as it then stands (the last figure dated before the
  1st). Targets, "achieved this month" and the PM's floor all start from that
  kept figure; a sheet loaded later with an earlier date does not move it. A
  case that comes into the register during the month starts from its last
  figure dated before the 1st, normally 0%.
- No entry this week = last figure carries forward; the case is listed as "not
  updated" for the admin.
- Corrections are new entries, never edits.
- Backlog = (1 − current POC) × amount before VAT.

### 7. Import batch

One row per uploaded file.

- File name, report type, finance system, uploaded by, uploaded at
- Rows added, rows changed, rows rejected (with reasons)

### 8. Date change request (roadmap item 2)

A request to move a case's finish date, or an admin's direct change of it.

- Case, which finish (**planned**, **contractual** or **both**), new date
  (earlier or later — no limit), reason, who asked and when.
- Status: **Waiting** → **Approved** or **Rejected** (admin, with a note), or
  **Withdrawn** by the PM who asked while it still waits. An admin's direct
  change is recorded as **Changed by admin**, already applied.
- The PM proposes which finish; the admin may switch it before approving. What
  was approved is stored next to what was asked.
- One waiting request per case at a time.
- On approval (or a direct change) the date becomes the case's **revised
  finish** (planned), **contractual revised finish** (contractual), or both, and
  every schedule field recalculates. The old and new dates also go into the
  case's change history with the note.
- Nothing is deleted: the case page lists every request and change, newest
  first.

### 9. Hold (roadmap item 2, owner's addition)

**Since 2026-12-07 (plan 038)** a hold is the PM's own responsibility: the PM
who holds a case puts it on hold, and takes it off, from the case page, with a
reason and no approval. Such a hold always moves **both** finish dates by the
days held. It is recorded under the PM's name in the case's history. The admin
keeps their direct form (and the choice of which dates move). A hold request
still waiting from before is dropped when the PM acts. Since plan 044 the
Status card on the case page opens the same hold form for the PM and the
admin, and a hold that ends returns the case to the status its progress gives,
not the one it had before. What follows describes
the dates and the counter, which are unchanged; "asking" below is how it worked
before and how the admin's form still reads.

A case goes on Hold, and comes back from it, through the PM's own action or the
admin's direct action.

- **Asking for a hold**: the PM, on an open case (Not started / In progress),
  gives a reason. On approval the admin chooses which finish dates this hold
  will move when it ends: **planned**, **contractual**, **both** or **none**
  (e.g. a client hold extends the contract, an internal one does not). The case
  becomes Hold from the approval date; the reason becomes its hold reason.
- **Asking to resume**: the PM, on a case on Hold, gives a note. On approval the
  hold ends that day, the case returns to the status it had before, and the
  chosen finish dates move forward by the days held: the revised finish becomes
  Max Planned + days (planned), the contractual revised finish becomes Max
  Contractual + days (contractual).
- **Counter**: the case shows the days on the current hold and the total days
  held over all its holds, with each hold's dates and what it moved.
- Cases already on Hold before this feature have no start date: they show
  "on hold since before the tool", and resuming them moves no dates.

### 10. Finance deferred (roadmap item 4)

What finance still defers on each invoice, uploaded monthly after finance
closes the month, compared with what the PM's progress implies.

- **Gouna Services**: workbook "AD Deferred as of …", tab "GS Deferred" — per
  invoice: invoice amount, amount remaining.
- **OD Real Estate**: workbook "Extra Work Deferred revenue analysis as of …",
  the tab whose name starts with "E.WORK" — per quotation: deferred value after
  discount, finance POC per month (the latest month is used), balance =
  (1 − finance POC) × deferred value.
- Both are **VAT-inclusive**; the comparison is on VAT-inclusive amounts.
- Each upload is kept (file, month, who, when, row count, total). The
  comparison uses the latest upload of each system; older months stay for
  reference.
- **Per case** (GS by invoice, RE by quotation): finance deferred; **PM
  deferred = (1 − the PM's current POC) × finance's amount**; difference =
  finance − PM. Fees and Completed cases count as 100% done even when no
  progress was typed. (Checked: on the 1 Nov 2026 GS file, the 568 invoices in
  the AD sheet give finance EGP 751.3M and PM EGP 507.0M by the formula alone,
  EGP 493.9M with fees and Completed counted as done.) An RE quotation with
  several invoices is matched to its largest invoice.
- **Ready lists**:
  1. Completed by the PM (status Completed or 100%) but still deferred at
     finance.
  2. Finance ahead of the PM: finance's implied POC is more than 5 points above
     the PM's.
  3. In the finance file but not in the register.
  4. VOID or Cancelled in the register but still deferred at finance.
- **Who sees it**: admins. Viewers only when an admin switches it on (a setting
  on the Finance screen); PMs never. Enforced in the database.

### 11. Monthly PM targets (roadmap item 5)

For each month the admin generates a proposal, adjusts it, and issues it. The
target is always the **increment** for the month (target POC − current POC),
as a percentage and as EGP before VAT (× the case's amount before VAT).
Excluded: Hold, VOID, Cancelled, Completed, Fees, historic cases.

1. **Dates first.** Since plan 040 (2026-12-07) every figure starts from the
   progress the case **started the month with** (the last figure dated before
   the 1st), not what a PM typed during the month.
   - After Delivery: straight line from the actual start (planned start if not
     started) to Max Planned; the target POC is where that line is at the end of
     the month. A case at or past Max Planned owes its whole remainder.
   - Before Delivery, the unit's own built area (unit extension, outdoor room,
     interiors, architectural modifications, BUA): nothing until a first
     progress is in; then what is left in equal monthly parts from this month
     to the month of the case's planned finish as revised (Max Planned; the
     unit's delivery date when it has none).
   - Before Delivery, everything else (swimming pool, landscape, SOG, jetty,
     heaters…): measured to the unit's **delivery date**. In the six months
     before delivery the case gets what is left in equal monthly parts, started
     or not; earlier than that only once it has progress, spread over the months
     left to delivery.
   - A Before Delivery case whose end has passed owes its whole remainder
     (a built-area case still at 0% gets nothing, late or not).
   - **The RE team's Before Delivery cases** follow one rule whatever the
     scope: nothing until the case has progress, then what is left in equal
     monthly parts from this month to the unit's delivery date.
   - **A case with no PM gets no target** (either stream), and is not on a
     project manager's or team leader's Targets: its progress counts toward
     no PM's achieved figure (plan 091, DECISIONS 0091). The admin's Targets
     lists it (PM filter: "(No PM)").
   - **External furniture is out of Targets** (the owner, 2026-12-09, plan
     049 step 4, migration 0053): a case whose scope is External furniture
     (the scope as the tool shows it: the scope of work, or the iGouna
     service when none is set) gets no target and is not counted in what
     the stream adds up to, the achieved figures or the totals, and progress
     recorded on it is not listed as "progress with no target". A case with
     several scopes that names furniture among other works keeps its target.
     The case itself stays in the register and on the cases list as it is.
     From the next time a month is generated or reset; a month already
     issued keeps its lines until then.
   - **Held target**: the admin can hold one case's target with a note (either
     stream); it gets nothing, in the open months at once, until released.
     Cases whose status is Hold get no target, as before.
2. **Finance requirement second: it is what the stream adds up to.** The
   admin enters the revenue required for the month, per stream (After / Before
   Delivery), **before VAT**.
   - Dates total **below** it: the extra is spread over every started case
     (progress above 0 or In progress, held by a PM, target not held, not
     overridden, scope remaining) in proportion to what its dates already ask
     this month, none past 100%; what a case at 100% cannot take goes round
     again to the others. Started cases whose dates ask nothing share only
     once the others are full. (Until 2026-12-07 the late and nearest cases
     were filled to 100% first.)
   - Dates total **above** it (since 2026-12-07): every case in the stream is
     brought down in the same proportion, so the stream adds up to the
     requirement exactly. The figure from the dates is kept beside it.
   - No requirement entered: the dates stand as they are.
3. If every eligible case is at 100% and the total is still short, the **gap**
   is shown in EGP.
4. **Override** per case (with a note). The tool keeps the proposal (date
   part and raised part), the override and the final target.
   **Reset and recalculate** (plan 040): until the month **ends**, the admin
   can work the targets out again, for every PM (a fresh set; overrides are
   dropped) or only for chosen PMs (their cases are worked out again and their
   overrides cleared; the other PMs keep theirs). This also works after the
   month is issued: it stays issued and the PMs see the new figures at once.
   Once an issued month has ended it is fixed.
5. **Actual revenue** for a closed month comes from finance's files, not PM
   entries: per case, deferred at the previous month-end file minus deferred at
   this month-end file, converted to before VAT with the case's own VAT ratio.
   Shown per case and per stream once two consecutive months are uploaded.

PMs see their own cases' issued targets (% and EGP) on My cases, with their
month total; never other PMs' targets, the requirement or the gap.

**Review (plan 040).** The Targets page has the filters on top (delivery, PM,
contractor); an Overall card (After + Before Delivery together: the list's
totals row, plan 092) and the two cards under it follow the filters and show, per stream,
the target, what was achieved so far and the difference. A case that gained
progress in the month and has no target in it (added or assigned mid-month)
is listed with "no target" and what it gained counts in the achieved figures,
so a PM can make up on one case what another fell short by. A case with no
stream counts too (plan 067): it is listed with "Stream not set" and counted
in the list's totals; a line above the list says how many there are, since
neither stream card can hold them.

**The download (plan 069).** "Download Excel" gives the list in view; each
sheet ends with a sub-total per stream above its total, so the sheet reads
like the two cards.

**The gap (plan 068).** Each stream card's "Gap to the requirement" is the
requirement minus what was achieved so far in the month, counting every case
with progress in it, with a target or not (it was: the requirement minus the
total of the targets). No target is given to a case by itself after the
month's run: a case added later counts as achieved progress only, unless the
admin presses "Reset and recalculate".

**The stream of a new case (plans 033, 067).** A works case with no stream
takes it from its unit's dates; when the unit has no delivery and no handover
date but its status says it is handed over, the case is After Delivery. Only a
unit with no dates that is not handed over, or a unit not in Units, leaves the
stream for the admin.

### 12. Monthly figures (roadmap item 6)

Since 2026-11-16 (plan 019) the entry form is a card on the **Finance** page
("The month's figures from finance"); the separate Monthly figures page is
removed. The figures and who may enter them are unchanged.

Typed by the admin once a month, per year and month:

- **Revenue** and **revenue target**, per stream (After / Before Delivery),
  before VAT.
- **Sales target** per stream. Actual **sales** are not typed: they are the
  register's invoices dated that month, before VAT, per stream.
- **Deferred revenue** (one figure for the month).
- **Revenue** and **COGS** for gross profit (gross profit = revenue − COGS).
- **Studied** and **paid** counts per product (studied-to-paid ratio).

### 13. Case log: updates and feedback (roadmap item 6)

Entries kept against a unit (and the case they were recorded from), each with
a type, a date, the PM, and an optional note:

- **Baseline** and **Update sent** — the schedule baseline and the updates
  sent to the client ("updates sent" on the dashboard).
- **Appreciation** and **Escalation** — client feedback about the PM.
- Recorded from the case page by an admin, or by the PM on their own case.
  Never edited; an admin may remove a wrong entry (it stays in the change
  history).
- The history from the Planning Dashboard workbook is loaded once.
- **Newsletters** (2026-11-15, plan 016): marking a unit's newsletter sent on
  the Newsletters screen records one "Update sent" for that unit by itself, on
  the day it was sent, filed on a works case of the unit (the sender's own
  first, then an open one, then the newest). Un-marking it removes that entry.

### 14. Management dashboard (roadmap item 6)

Two pages, **After Delivery** and **Before Delivery**, for admins and
viewers, replacing the two extra-works pages of `EW Dashboard.pbix`.

- **Filters**: year and month (of the invoice date), zone, product (the scope
  of work), contractor, PM. Every tile and breakdown follows them.
- **Counts** by status and by schedule (the contractual schedule index for
  After Delivery, the Before Delivery status for Before Delivery).
- **Values**: invoice value, agreement value, active work volume (backlog of
  open cases), all before VAT except agreement value (incl. tax, as in the
  agreement report).
- **Breakdowns** by zone, product, contractor and PM: cases, invoice value,
  active work volume.
- **By month for the chosen year**: sales against target, revenue against
  target, deferred revenue, gross profit, updates sent, appreciations and
  escalations, studied against paid by product.
- Finance tiles (revenue, deferred, COGS, gross profit) follow the finance
  switch; everything else is visible to viewers.
- Charts are drawn by the tool itself (no chart library).

Added 2026-11-15 from the management Power BI pages (plan 014; no
Destinations page and no baselines tile — owner):

- **Two more filters**: status, and a unit search (part of a unit code, any
  letter case). They narrow every tile, chart and the case table.
- **Tiles**: number of units; average quotation value (invoice value ÷
  cases); newsletters sent (updates sent, without baselines) with
  appreciations and escalations — for the chosen year or month, or all years
  when none is chosen. (An overall success rate tile was removed the same
  day — owner.)
- **The year's money tiles** (the chosen year, or this year; one month of it
  when a month is chosen): sales with % of target, revenue with % of target,
  gross profit margin, unrecognised revenue — each with the same period a
  year earlier. Revenue, margin and unrecognised revenue follow the finance
  switch.
- **Contractor status**: Awarded / Not awarded, over works cases that are not
  VOID or Cancelled. Awarded = the case has its bulk agreement: agreements
  worth at least 10% of the invoice value before VAT. A case with only small
  agreements, or none, is Not awarded.
- **Completed cases against schedule** (After Delivery): actual finish
  against the contractual finish (Max Contractual) — Ahead (more than 14 days
  early), On schedule (within 14 days either way), Behind (more than 14 days
  late); "No finish date" when a date is missing.
- **Case table** ("Extra works status and key dates"): quote number, unit,
  product, assigned PM, invoice value, contractor, invoice paid on, status,
  POC, planned % (target as of today), contract finish (After Delivery) or
  delivery date (Before Delivery); 25 per page, largest invoice first; the
  quote number opens the case.
- The look of the page is unchanged for now (owner).

### 15. Client emails (roadmap item 7, with the owner's additions)

The tool **prepares** each email; the PM **sends it from their own Outlook**.
Sending automatically from the PM's mailbox needs a Microsoft 365 app
registration — a dev-team item (PROJECT.md → graduation triggers).

- **Prepare**: "Open in Outlook" downloads a ready draft (.eml) that opens as
  a new message in the PM's Outlook: To = the client's email, CC = the
  template's CC list, subject, the formatted body, and for a handover the
  attached file. The PM's own Outlook signature (with the logo) is added by the
  PM (Insert → Signature); the tool adds no signature. "Copy" gives the text
  too.
- **Mark as sent**: a separate button, for the PM (own cases) or an admin,
  whether the email went from the draft or another way. It records who and
  when. Never edited afterwards; an admin can undo a mistaken "sent" with a
  note.
- **The email's text is on the tab** (plan 062): under each email that is
  still to send, To, Cc, subject and the text as it will be written, with
  "Hide the email text" / "Show the email text".
- **Who it greets**: a title (Mr., Mrs., Ms., Dr., Eng., Arch., or none) and
  the name after "Dear", both editable; a title already in front of the
  client's name is picked by itself. Used for the email being prepared; not
  stored.
- **The client's email is saved from here** by the admin or whoever holds the
  case (the PM, their team leader): "Save for this client". It is kept on the
  unit when the unit is in Units, so every case of the unit and its newsletter
  use it (legacy cases take it at the admin's next change); otherwise on the
  case. It can be added or changed, not emptied; the change is in the Activity
  log under the person's name.
- **No welcome email on a Before Delivery case** (the owner, 2026-12-06,
  plan 035): those works belong to the unit's delivery. Handover emails are
  unchanged.
- **Welcome email** — due once a PM is assigned and the case is Not started,
  for assignments made from the day this feature goes live (the 253 cases
  already waiting with a PM were welcomed outside the tool). Not due on a case
  handed over from one PM to another (it has an earlier PM on its history):
  the welcome is for a case's first PM.
  Body as the current welcome mail; the **key points** start from the
  template's defaults for the case's scope and the PM edits them for this
  quotation before preparing.
- **Work handover confirmation** — due when a case reaches 100%. Completion
  date (default: the day it reached 100%), DLP end = completion + 12 months,
  the survey link. Several cases on the same unit with the same client can be
  combined in one email: a box "Hand over several quotations of this unit in
  one email" lists the unit's other quotations at 100% to tick (Tick all when
  there are several); a quotation of the unit still running is named under it
  with its progress, to be brought to 100% first (plan 082). The PM uploads the handover file (PDF or ZIP of the
  final photos, up to 25 MB), which is attached to the draft.
  **Handover page** (plan 064, owner 2026-12-13): the PM can add a one-page
  picture in the After Delivery newsletter's photo design: unit and client,
  PM, quotations, amount, start and completion dates, Completed, 100%, the
  Hand Over stage, optional notes, and up to six photos: the ones chosen on
  the unit's newsletter to start with, which the PM can replace with photos
  from their computer (and go back). It goes into the draft's body and as a PDF attachment. Nothing of
  it is stored: the photos stay in the browser, and the page is made again
  for another draft.
- **Marking the handover sent** completes the case(s): status Completed,
  actual finish = the completion date, DLP end stored.
- **Reaching 100% completes the case** (the owner, 2026-12-07, plan 041;
  replaces "waits as Awaiting handover"): the day a PM or admin saves 100%
  the status becomes Completed and that day is the actual finish. The handover
  email stays due on it until marked sent; marking it sent stores the
  completion date the PM confirms and the DLP end. An admin who lowers the
  progress reopens the case (In progress, no finish date). Undoing a handover
  marked by mistake leaves a case still at 100% Completed, the email due
  again. Cases on hold are not completed by this rule until the hold ends
  (plan 044). Nobody sets Completed by hand.
- **Tracking and notices (in the tool, no outgoing email)**: My cases shows
  each PM the emails due on their cases; an Emails screen shows admins and
  viewers every email due, how many days overdue, and sent, with filters; the
  menu shows the admin how many are due.
- **Templates** (admin): subject and body for each email with fields (client
  name, unit, quotation, scope, PM, dates, survey link), default key points
  per scope, CC list per email, the survey link (starts as
  https://api.whatsapp.com/send/?phone=20216650&text=PM).

### 16. Unit source imports (roadmap item 8)

The admin refreshes the unit list by uploading the three workbooks behind the
"RE Status" table, each on its own, whenever one has changed. It works the
way the planning workbook's query does:

| File                                                            | Read from                                                                                             | Fills                                                                                                       |
| --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| **All Sales** (`00 All Sales - Update Rev 00.xlsx`)             | tabs "2020 and Below", "2021 and above", "Reserved"                                                   | project, built-up area, grace period, contract date, contractual delivery date, sales status ("Sub Status") |
| **Client Relations handovers** (`2025 HOs.xlsx`)                | every year tab (2024, 2025, 2026, and new years as they are added), matched on "Unit Code (adjusted)" | handover notice date, handover date, CR status                                                              |
| **Ready Units** (`Ready Units Actual Notification Rev 01.xlsx`) | table `Readiness6`                                                                                    | readiness date, QC snag list start date, PM status                                                          |

A fourth file, the **Inventory** sheet (`Inventory Compiled Sheet Rev 01.xlsx`,
tab "Inventory Compiled Sheet"; 0084), lists every unit being built, sold or
not. It adds the units the list does not have yet (with project and built-up
area) and fills a project or area that is still empty. It never replaces a
value: All Sales stays the source for a sold unit.

**The weekly update** (0084): at the top of the admin's Due actions, a box
lists the files to upload each week with the day each was last uploaded: All
Sales, Inventory, Ready Units, and from iGouna the quotations (Invoice
Summary or Invoice Detail) and the agreements of each system, Gouna Services
(After Delivery) and OD Real Estate (Before Delivery). A file not uploaded
since the week began (Sunday, El Gouna's calendar) is marked, with a link to
where it is uploaded; the box is amber until all seven are in. It is read
from the upload histories; nothing is sent and nothing is stored.

- **Preview, then confirm**: units added, units changed (with each change
  shown), unchanged, values kept because an admin typed them, and units the
  file names that are not in the unit list.
- **New units** come only from All Sales. A unit that appears in the
  handover or readiness file but not in All Sales is listed, not added (as
  in the workbook).
- **A value typed by an admin is never replaced** by an import.
- **A blank cell never wipes a stored date or status** (as with iGouna
  imports); an admin clears a value by hand on the unit page.
- **A unit in several handover tabs**: the row with the latest handover
  date wins, then the latest notice date, then the latest year tab.
- **Status** is worked out again after each import, as in the workbook: CR
  status, else PM status, else "Handover" when the sales status is
  Contracted, else "No Status" (unless an admin typed it).
- Unit codes are matched ignoring spaces at either end and letter case.
- Every changed value is written to the change history as "Unit import".
  Each upload is kept in Import history with its counts.
- The schedule fields (planned start, "at risk for handover") use the new
  dates at once.

#### The unit dates sheet (plan 033)

Besides the three source workbooks, the admin has **one sheet** of the unit
list (Units → Unit dates sheet): Unit, Project, Contractual delivery date,
Readiness date, Handover date, Legacy unit, Cases. It is downloaded filled
with what the tool has, changed in Excel, and uploaded back.

- **Preview, then one note**: units that would change (each date with what
  it was), units that would be added, and units that would become legacy.
  Units equal to what the tool has are left alone. All of it is applied, or
  none.
- A date from the sheet counts as typed by the admin: the source workbooks
  do not replace it. **An empty date cell clears the date.** Project and
  Cases are shown only, not read back.
- A unit in the sheet that the list does not have is **added**.
- **Legacy units.** A unit that has cases and is **not in the uploaded
  sheet** becomes a legacy unit: already delivered, kept with no dates (this
  covers unit codes that cases carry and the list never had). The preview
  names them and the admin can untick it. "Yes" in the Legacy unit column
  does the same; clearing it removes the tag. A legacy unit's cases are
  planned as for a unit that is not in the list (payment date + 30 days).
- **After or Before Delivery from the dates.** A works case with nothing set
  takes it when it comes in, and after an upload: a legacy unit, or paid on
  or after the handover → After Delivery; paid from 6 months before the
  delivery date onwards → After Delivery; paid earlier → Before Delivery.
  The delivery date is the contractual one, the handover date when there is
  none. Unknown (unit not in the list, no dates, not paid) stays empty for
  the admin. **A case that already has it set is never changed.**
- Every change is in the history with the upload's note.

### 17. Unit newsletters (roadmap item 9)

Unit Newsletter Studio (the separate newsletter tool) moves into the hub. Every
unit's one-page progress newsletter is built from the hub's own cases, units,
assignments and POC, so the follow-up sheet upload goes away. Exports stay as
before (JPG, PDF, editable PowerPoint, a whole cycle at once); the covering
email is still prepared, not sent.

**Which units have a newsletter**: every unit with at least one Works case
that is Active and not VOID or Cancelled, and not yet Completed (or Completed
within the last 30 days, so the final newsletter can go). Fees and Historic
cases never appear.

**Where each figure comes from now** (the rules themselves do not change):

| On the newsletter           | Before (follow-up sheet)          | Now (the hub)                                                                                                                              |
| --------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| Quotation references        | Quote #                           | the ticked cases' quotation IDs                                                                                                            |
| Quotation amount            | Value Of Invoice                  | the same invoice figure, summed over the ticked cases¹                                                                                     |
| Project summary             | Scope of work                     | the ticked cases' scopes                                                                                                                   |
| Project manager             | Assigned PM                       | the current PM (the one covering most money, if several)                                                                                   |
| Client name / email         | Client Name / Client Email column | the cases' client name and client email; per-unit edits kept                                                                               |
| Start / finish (After Del.) | Planned Start, Max Contractual    | the hub's planned start (earliest) and Max Contractual (latest)                                                                            |
| Actual progress             | Progress % Current                | the PMs' current POC, money-weighted; the owner's override stays                                                                           |
| Status (After Delivery)     | 5 points ahead / behind elapsed   | unchanged                                                                                                                                  |
| Area of Concern seed        | Notes                             | the cases' notes; the owner's text still carries forward                                                                                   |
| Stage lit up                | Project Status                    | the cases' status (Not Started → Quotation, In Progress / Hold → Construction, Completed or awaiting handover → Hand Over); override stays |

¹ Checked against the old tool's figures during the move, so the amount a
client sees does not change basis.

Which cases a newsletter includes is still ticked per unit; a new case on the
unit starts ticked unless it is Completed.

**The date**: a live newsletter is always dated today (El Gouna time), and
elapsed time is measured to today; an export, once made, keeps its date.
**Who is copied on an email** (2026-11-16, plan 019, DECISIONS 0038) — one
rule for every email the tool prepares (welcome, handover, newsletter): the
leader of the PM's team, plus one list copied on everything. Team mates are not
copied on each other's emails; a leader is not copied on their own. Teams
(name, leader, leader's email) and the list are set on the Project managers
page; a PM's team is chosen there too. The newsletter's Email tab keeps the
wording only; the email templates no longer have a CC box.
The case's PM is copied too when someone else (the admin) prepares the email;
a PM preparing their own is the sender and is not copied (plan 028).

**A unit's client** (plan 019, DECISIONS 0039): client name and emails can be
set on the unit (Units → the unit, or Units → Client names and emails: download
the template, fill it in Excel, upload, preview, apply). Once set, every case
of the unit carries them — so do the client emails and the newsletter — and an
import never replaces them or reports a difference. A unit with none follows
iGouna as before; clearing the unit's client hands it back.

**Targets on the case page** (plan 019, owner 2026-11-16): a card shows the
month's PM target for the case (the increment asked for and its value; "not
issued yet" for an admin while the month is a draft), and the schedule's target
as of today sits beside the progress — green at or above it, red below.

**Studied and paid quotes** are no longer entered or shown (owner,
2026-11-16): the dashboard's "Studied against paid" block and the fields on the
month's figures form are removed. What was entered stays in the database.

**A Due actions list is drawn a part at a time** (plan 055): it opens on its
first 50 cases (or units, for newsletters) and adds 50 as it is scrolled, with
"Show more" and "Show all" under it; every case of the list can be reached (it
used to stop at the first 200). The boxes' counts and sorting by a heading
cover the whole list.

**Due actions is counted in the database** (plan 061): the boxes' numbers and
the open box's cases come in one read, by the same rules. The "Newsletter to
send" number, and its list, arrive a moment after the screen (the box shows
"…" until then).

**Due actions** (plans 020 and 022; the menu entry was "Needs attention"): the
one hub of what is due on the open works cases, each as a count and a list,
grouped by whose move it is.

- A row opens where its action is done (plan 035): an email due opens the
  case's Client emails, old progress opens the PM's own My cases on that case.
  A Before Delivery case is never listed for a missing planned duration or
  paid date: it follows the unit's delivery, not a planned start of its own.
- The PM's: progress older than 30 days, past the contractual finish, at 100%
  but not completed, welcome email to send, handover email to send, and
  **newsletter to send** (the owner, 2026-12-08): a list of units, not cases,
  whose newsletter is due (as on Emails: 14 days after the last one sent, or
  never sent), with client, PM, last sent, due since and days waiting. A row
  opens the unit's newsletter page.
- The admin's: no PM, no stream or scope, no contractual duration, no planned
  duration, request to decide, no client email, no invoice paid date,
  placeholder invoice number.

Each says why it matters and where to fix it. A PM sees their own cases: "My
actions", then "Waiting on the admin". An admin sees every case: "My actions",
then "The PMs' actions", and can narrow to one PM. A viewer sees both groups.
The Emails page (admin, viewer) stays for the sent history.

**Achieved this month** (plan 022): My cases shows, per case, the progress
gained since the 1st of the month in % and EGP before VAT (green at or above
the month's target, red below), and a totals row under the headings for every
case in the list (cases, invoice amount, weighted progress, target, achieved).
The month starts from the figure its issued target was worked out from, or
else the last progress dated before the 1st.

**My targets** (plan 024): a PM opens the Targets list too, as "My targets":
the same columns and totals for their own cases only, once the month is
issued, without the admin's controls or the finance figures. For everyone,
the list also shows the contractor's target and invoiced progress on the same
case (weighted by agreement value when a case has several agreements).

**A case is named by its quotation on Targets** (plan 052): the list and its
Excel show "GS-quotation number" (the finance system, then the quotation), as
the planning sheets do. A case with no quotation number keeps its invoice
reference. The link still opens the case; the unit and scope stay under it.

**The Targets list is drawn a part at a time** (plan 055): it opens on its
first 50 cases and adds 50 as it is scrolled, with "Show more" and "Show all"
under it. The cards, the totals row, the filters, sorting by a heading and the
download cover every case, drawn or not.

**Targets as Excel** (plan 025): "Download Excel" on the Targets list gives
the cases listed (it follows the month and the filters) as a workbook made in
the browser. A PM gets their own list with a total row. An admin or viewer
gets a summary by PM, every case on one sheet sorted by PM, and one sheet per
PM. Same columns as the screen; progress as percentages, amounts in EGP.

**Targets and Contractor targets lists** (plan 022): both can be narrowed to
one PM and / or one contractor, and both show, per row and as totals under the
headings: progress at the start of the month, the target, progress now, the
difference (now − target), target EGP, achieved EGP (value gained since the
start) and difference EGP. On Contractor targets the progress is the
contractor's own, from their invoices; the PM's figure on the case is shown
beside it to compare. Its two tables (by contractor, and the opened site
engineer's agreements) have Enlarge, as Targets has (plan 060 step 6).

**Help** (plan 020): a short guide per role (PM, admin, viewer) in the menu,
kept in `src/features/help/guides.ts`; when a screen changes, its lines there
change in the same commit. An admin can read all three.

**A full copy** (plan 020): Data feeds → "Download a full copy" gives the
admin one workbook with the feed tables plus the history (case details,
progress entries, assignments, changes by hand, updates and feedback,
requests, holds, agreements, PMs and teams, unit clients). It is made when the
admin asks; the tool has no automatic backup (PROJECT.md → graduation
triggers).

**A full copy every week** (plan 061): the download notes its day and who made
it. Data feeds shows "Last full copy: day (how long ago), by whom"; from the
seventh day, or when none was ever made, it says a new one is due and the
admin's Due actions carries a reminder with a link. Only the admin sees the
reminder. The copy is still made by a person: nothing is scheduled.

**Activity log** (plan 021): an admin screen listing everything the tool
records, newest first: fields changed by hand, settings, progress entries,
assignments, requests and their decisions, files brought in, client emails,
updates and newsletters marked sent. Filters: case / unit / field, kind,
person, dates. Nobody else can read it.

**Saved case figures** (plan 054): the tool keeps a worked-out copy of what it
calculates for each case (progress, agreements, contractor, PM names, planned
and contractual dates, today's target, delayed days, the schedule statuses) so
that lists can read it instead of calculating on every visit. The calculation
stays the single rule; the copy is taken from it. A change to a case, its
progress, agreements, PMs, sequence of works, unit dates or the holidays marks
the cases concerned as waiting; a job inside the database works the waiting
cases out again every 10 minutes and every case after midnight. A screen may
use a saved row only when it is not waiting and was worked out today, and
otherwise calculates, so a saved figure never shows an old value. The saved
figures of a case are read by whoever reads the case. On the Activity log the
admin sees when every case was last worked out, how many wait and what the
hourly check of 300 cases against the calculation found, and can ask for
every case again. The cases list (All cases / My cases: rows, counts, filters,
sorting, a PM's totals, the export), Due actions, the admin's Requests queue,
a unit's list of cases, the Newsletters lists and the Dashboard read the saved figures: before reading,
the tool works out at once the few cases of that person that wait, so the
list shows what the calculation would. When too many wait (after an import,
just after midnight) the list calculates as it used to. A single case's page and the Targets
list read them the same way. The Data feeds and every save still calculate.

**Revert** (plan 021): on a field change (in the Activity log and on a case's
History tab) the admin can put the old value back, with a note. The tool does
it only if the field still holds the value that change gave it; if it was
changed again since, it refuses and says what the value is now (revert the
later change first, or correct by hand). A revert is itself an entry, linked
to the one it undid, and a change is reverted once. Not reverted here, because
their own screens undo them or they move other fields too: assignments, holds,
requests, a case added by hand, category / fee type, anything added or
removed, users and roles, targets set by hand. There is no "put the whole
tool back to a date": that is the full copy, restored by the dev team.

**Settings keep their old values** (plan 021): a change to teams and leaders,
the CC list and the other settings, the monthly figures, sales targets and
gross profit, the newsletter email wording, the email templates, project
managers, users (role, active), holidays, and a PM or contractor target set by
hand is written to the change history field by field, with who and when.

**Legacy cases** (plan 023): a tag on old, closed cases kept for the record.
Which cases are legacy follows two dates the admin sets on All cases
("Legacy" button) and moves on each year:

- a closed case (completed, cancelled, void) or a fees invoice is legacy when
  it **finished before** the first date (its actual finish, else iGouna's
  completion date);
- if it has no finish date at all, it is legacy when it was **paid before**
  the second date (invoice paid date, else invoice date). The second date
  cannot be later than the first.

Starting dates: finished before 1 January 2026; no finish date, paid before
1 January 2025. Applying the rule re-tags every case and says how many
changed. An open case is never legacy by the rule, so a Before Delivery case
without a PM that is still running stays current. An admin can also tag or
untag one case by hand on its page, with a note; the rule then leaves that
case alone. Whoever could see a case still can. Only an admin can change a
legacy case: a PM who holds one cannot record progress, change it, ask for a
date or a hold, log an update or mark a client email. All cases shows the tag
and filters by it (shown, without, only; "only" also lists the historic
invoices, which the list otherwise leaves out). Dashboards and targets are
not changed by the tag.

**Old planning sheets** (plan 023): the After Delivery workbooks of 2025, 2024
and March 2024 fill the older Gouna Services cases, by a script the owner
runs (`pnpm load-old-sheets`), newest workbook first: an invoice is taken from
the newest workbook that lists it. Old data never competes with the tool: a
field is filled only where the tool's is empty; a status is taken only when
the sheet closes a case the tool still has open (never from Hold, never on
fees); progress is recorded only on a case with none, dated the day the case
finished (or the workbook's own date) so it never counts as this month's
work; a PM is set only on a case that never had one, dated the same way.
Client emails and the handover email status fill the same way; the sheet's
contractor is kept in the notes when the register has no agreement for the
case. After loading, the legacy rule is applied again. Money and unit codes
are not taken.

**PMs as in the sheet** (plan 026): the sheet update never replaces a PM who
holds a case. When the owner asks, `pnpm load-sheet-update -- --file …
--reassign-pms` brings the PMs of open works cases in line with the sheet:
the case is handed over to the PM the sheet names (the earlier PM stays on
its history). Where a cell names two people ("A / B"), A is the PM and B the
former PM, so only A holds the case. Closed, legacy and fees cases are not touched; a name not in the PM
list changes nothing and is reported. Report-only without `--apply`.

**Notes from every sheet** (plan 023): the notes columns (notes, hold reason,
action required, contractor's note) of every planning workbook, old or
current, AD or BD, are kept on the case (`pnpm load-sheet-notes`), oldest
workbook first. A note is added under what the case already has, labelled
with its workbook, unless the case already holds those words. Nothing is
removed.

**Client email from where it is missed** (plan 027): on a case page and on a
unit's newsletter page the admin has an "Add client email" button ("Client
email" once there is one). It opens the unit's client name and emails and
saves them on the unit, exactly as the Units screen does, so every case of the
unit, the emails and the newsletter take them. A note is optional there.

**Storage reset** (plan 019): the admin can remove old newsletter photos. Per
unit it keeps the photos ticked for its newsletter now and those on its last
newsletter recorded as sent; the rest are deleted for good, after a count and
typing REMOVE.

**Every newsletter is bi-weekly** (2026-12-06, plan 034): a unit's next
newsletter is due 14 days after the latest one recorded as sent, counted by
the day in Cairo; a unit that never had one sent is due now. Only units that
can produce a newsletter are asked for one (work started, not finished, a
quotation ticked, not on hold). The Units list shows "due now" or "next
<date>" under Last sent, and counts the newsletters due. The **Emails**
screen lists them with the welcome and handover emails: Due (how long past
the due day, and the last one sent) and Sent (every newsletter recorded as
sent), with an All / Welcome / Work handover / Newsletter choice. The Emails
list is **searched** by typing (case, unit, client, PM) and **sorted** by
clicking a heading. The number beside Emails in the admin's menu is the
welcome and handover emails due plus the newsletters due; the newsletter part
is added a moment after the page shows, so no page waits for it.

**The cycle is the day** (2026-11-16, plan 018): nobody opens or changes
cycles. The tool keeps one record per day by itself; the "Sent" tick means
sent that day, and "Last sent" shows the date.

**Changed 2026-11-16 (plan 018, owner)**:

- Tabs: Units, Email, and for the admin Design and Storage. Overview, What
  changed, Export (batch) and Cycles are removed; a unit's own page still
  downloads its JPG, PDF and PowerPoint.
- Units list: no readiness or timeline filter, no Timeline or Photos column.
- **Patches**: exactly two, Patch 1 and Patch 2, chosen on the unit's row by
  its PM or an admin. Nobody adds patches. Pausing is removed.
- Unit page: the controls on the left scroll on their own; the newsletter on
  the right stays where it is. The "Patch and pausing" block is gone.
- **Photos**: one **Add photos** button (opens Windows Explorer) and the
  **Site photos folder** box (Connect once to the shared folder as OneDrive
  keeps it on the computer; a unit then shows its own folder's photos). The
  per-unit OneDrive link field is removed. Signing in to OneDrive with the
  PM's Microsoft account is a dev-team item (PROJECT.md → graduation triggers).
- The Units list has a **Progress** filter: any, above 0% (work has started),
  or at 0%.
- **Newsletter hold**, under the progress figure (plans 022 and 028,
  replacing the case hold of plan 018): the PM (own units) or an admin puts
  the unit's newsletter on hold with a reason, or takes it off. It changes the
  newsletter only: the Status on the page the client gets reads ON HOLD
  (unless the work is finished, which reads COMPLETED), the Units list shows
  "On hold" and stops asking for a send, though it can still be sent and
  ticked. The reason is for the team and is not printed. The cases keep their
  status, dates and targets; a case is put on hold on its own page, through
  Requests.
- **The controls pane** (plan 029): sections that fold (Layout, Details and
  concerns, Clients named, Quotations, Progress, Hold, Time schedules,
  Photos), each with a short status beside its title, and a row of quick
  jumps kept in sight. It is a little wider than before and never scrolls
  sideways.
- **Removing photos** (plans 028 and 029): one at a time with the bin on the
  photo's corner, or several together: "Remove several", click the photos (or
  "Mark the N not in use" / "Mark all"), then "Remove N marked" and confirm.
- **Client name** (plan 028): the box shows the cases' client name in grey;
  Tab in the empty box takes it for editing.
- **Preview** (plan 028): the newsletter on the unit page is sized to the
  width of its side, so it never scrolls sideways; − / Fit / + zoom it (a
  zoomed preview scrolls inside its own frame). Exports are always full size.
- **Cases on hold** (plan 028): a quotation whose case is on hold is marked in
  the quotation list; the Hold box warns when cases are on hold and the
  newsletter is not; the Units list notes "N cases on hold".
- **A hold in the time schedule** (plan 028): "Add a hold" inserts a bar from
  one day to another and moves what comes after it by its length (both days
  counted): later activities start later with the same length; one under way
  is split in two, the part before the hold staying and the rest ("… (cont.)")
  starting the day after the hold ends; mobilization caught by a hold is not
  split but starts again after it, and what follows moves as far; earlier
  activities are untouched. Nothing is kept until saved.
- **Timeline templates** (plan 030): the Templates tab lists one template per
  kind of work: the products (scopes of work) it is offered first for, the
  contractual durations it offers, the days of mobilization (30 in the first
  set), the activities in order, each with a share of the days, and the days
  of handing over (plan 031: 7, or 14 when the duration is 150 days or more;
  the three figures are the template's own). The contractual duration does
  not include mobilization: mobilization is the days before the start date. In a quotation's schedule editor, "Use a template" asks for
  the template (the quotation's own product first), the start date (the
  planned start) and the total duration (the quotation's own when it has both
  dates, one of the template's, or any number of days), and fills the bars:
  mobilization ending the day before the start, then each activity for its
  share, one after another, then Handing Over for the last days, finishing
  exactly the contractual duration after the start. It replaces the bars in the
  editor; nothing is kept until saved and every bar stays editable. The
  building products (BUA, Unit Extension, Outdoor Room, Roof Room) have two
  versions: **full build**, and **core and shell only** (scaffolding and
  demolishing, earth works, concrete, block, plaster, external painting; no
  insulation and no MEP). Everyone signed in sees the templates; only an admin
  adds, changes or removes one, and that is in the Activity log. Changing a
  template never changes a schedule already built. Copying a schedule from
  another unit stays.
- **Photos only with a timeline built** (plan 030): once a quotation has a
  timeline, Layout offers "With the timeline" or "Photos only". Photos only
  sends the photo layout (up to six photos); the timeline is kept, not shown,
  and comes back on switching. Such a unit counts as photos only on the Units
  list and is not chased for an out-of-date timeline.
- **Two photos on the photo layout** (plan 031): the Photos section offers
  "One above the other" (as before) or "Side by side"; kept per unit, used by
  the page, the exports and the email picture.
- **Taking a newsletter off hold from the Units list** (plan 031): beside the
  On hold mark, for whoever may edit the unit; it asks first and shows the
  reason. The Hold box on the unit's page still does the same.
- **One photo** (plan 030): a single photo fills the whole photo area, in the
  photo layout and, across the full width, under a time schedule.
- **Area of Concern** (plan 028): each point is printed with a capital first
  letter.
- **Site photos folder** (plan 028): the section folds away, and its pictures
  scroll inside a short window of their own.

**Before Delivery units** (plan 064, owner 2026-12-13) use the After Delivery
page with these items changed: a time schedule like After Delivery's, with a
dashed "Unit Handing Over" line at the unit's contractual delivery date; a
"Unit Delivery Date" line in the info box; the amount in US dollars (the
invoice total in its own currency; LE when a ticked case was not invoiced in
a foreign currency); "EW Status" with the hub's Before Delivery status (On
track / Ahead / Behind / At risk for handover / Completed / Not due); one
"Planned Finish date" card (the unit's delivery date, the same day as the info box); "EW Actual Progress" and no
Elapsed Time; the footer reads "Monthly Newsletter". Its newsletter is **monthly**: due on the same day of the month after
the last one sent (After Delivery stays 14 days), on the Newsletters list,
Emails (Due) and Due actions. A unit with no time
schedule built keeps the photo area (up to six photos). It has its own master
design ("Before Delivery"). A Before Delivery newsletter frozen before plan
064 re-exports as it was sent.

**Kept from the old tool, unchanged**: per-case Gantt timelines (built once,
recalled every cycle, flagged when the case dates have moved under them);
"photos only" units; photos picked, ordered and shrunk in the browser; bulk
photo import from a parent folder; display names, client titles and who is
named; Area of Concern; stage and progress overrides; the three master designs
and per-unit design changes; editions with frozen snapshots and re-export;
the sent tick (on the Units list); the covering email
(templates, Cc rules per PM, thread continuation, signature).

**Removed**: the follow-up sheet upload, its upload history, the PM name
mapping (the hub's PM list does it) and "missing from sheet" marks.

**Storage rules**: photos are shrunk in the browser before upload (longest
edge 2000 px) and stored once as files; an edition keeps references to them,
never copies; lists load a page at a time; batch exports render one unit at a
time; an admin screen shows the storage used (photos, handover files) against
the free allowance.

**Moving the old tool's data (one-off, at go-live)**: everything — units'
names, clients, folder links, overrides, designs, timelines, ticks, photos,
patches, email settings and past editions — matched by **unit code** and
**quotation ID**. Anything that cannot be matched is listed, not dropped
silently. People are matched by email. The old tool is left running as it is;
after the move, newsletter work happens in the hub only.

Who does what: see the role table (newsletter rows). "Own units" = units where
the PM has a current assignment on at least one of the unit's cases.

Screens:

18. **Newsletters** — this cycle's units as cards (progress, status, photos
    and timeline ready, what is missing), filters by zone, PM, stream and
    readiness, a page at a time.
19. **Newsletter unit page** — the live preview, case ticks, Gantt editor,
    photos, Area of Concern, names and clients, overrides, the covering
    email, exports. Reached also from the Units list and the case page.
20. **Design**, **Email** (covering email settings) — as in the old tool. The
    old Quick screen (patch, sent tick) is part of the Units list.
21. **Storage** (admin) — space used by photos and handover files.

### 18. Contractor targets (owner's request, 2026-11-12)

Monthly targets for the contractors (RSC Golf, RSC Marina and others), per
**contractor agreement**, as the "RSC … Targets" workbooks do today.

- **Contractor progress comes from the contractor's invoices.** Each month the
  admin downloads a **progress template** (Excel) from the tool: one row per
  open agreement — contractor, site engineer, unit, quotation, agreement
  serial, agreement value, the last progress recorded — and fills in
  "Invoiced % to date" (cumulative, from the contractor's latest invoice),
  with the invoice number and date if known. Uploading it shows a preview
  (agreements changed, unknown serials, a lower % than before) and applies on
  confirm. Every change is kept in the agreement's history.
- **Targets each month**: for every open agreement, a target % for month end.
  Proposed from the PM's target on the same case (the case's progress by
  month end), and editable per agreement before issuing. Target amount =
  (target % − contractor progress) × agreement value.
- **Site engineer** (the contractor's PM: Emad Farouk, Eng. Amgad Anwer…) is
  stored per agreement, set from the files and editable in the template.
- **Screens**: Contractor targets — by contractor and by site engineer, with
  totals, target against invoiced after the month's upload, and an Excel
  export per site engineer to send. The agreement shows its progress history.
- **November** is loaded from the four RSC files as issued, and their
  "Progress % Current" becomes each agreement's starting progress.
- **Who**: admins do everything; viewers read; a PM reads the contractor
  targets on their own cases. Contractors do not log in (dev-team item).

**Contractor review sheet** (plan 074, owner 2026-12-21): a button on
Contractor targets downloads an Excel list to check the contractors'
invoices against: a line per contractor agreement of a works case (historic
left out), After and Before Delivery together, whatever month or filter the
screen shows. Columns: key (system-serial), quotation, contractor, contractor
serial, system (GS / OD), agreement ID, unit, stream, PM, the progress the PM
has recorded now, case status. An admin and a viewer get every case, a PM
their own. A read only; no amounts.

**Contractor invoices review** (plan 075, owner 2026-12-21, admin only): from
Contractor targets the admin opens "Review contractor invoices", chooses the
Excel files the Red Sea contractors sent for a month (Golf and Marina, for
Gouna Services and for OD Real Estate) and the month. The files are read in
the browser and are not stored. Each line of an invoice (lines at 100% that
did not move are left out) is found in the tool by system + contractor +
serial and shown with: the contractor's progress before / this month / total,
the PM's progress at the start and the end of the month, a check (same,
contractor ahead of PM, PM ahead of contractor), and the revenue. Revenue =
the case invoice before VAT x (agreement / dry cost of the case) x progress,
on the PM's progress (the owner's rule; invoice 200, dry cost 100, agreement
50, 25% done = 25); the same on the contractor's own progress is beside it.
A summary per file, a list of lines the tool does not hold, and an Excel
download. Admin only because it shows the dry cost; a PM and a viewer cannot
open it. A read only: nothing is saved.
Plan 077 (owner 2026-12-21): a row is an agreement (a contractor serial); a
serial held by two agreements gives two rows. Each line also shows the
month's invoice worked out from the contractor's own figures (the value in
the file x (total - before)) beside what the file claims, and the difference
between the contractor's total and the PM's progress as a percentage and in
agreement money, with the PM's progress now beside it.
Plan 078 (owner 2026-12-21): what-if. Each line has an Approved total the
admin can type over (it starts as the contractor's total); the approved
invoice value and the revenue on the approved progress follow at once, with
totals above the list for the lines in view against the invoice as claimed.
"Approve at the PM progress" brings every line where the contractor is ahead
down to the PM's figure; "Back to the invoice" clears it. The typed figures
live on the screen only and go into the Excel download, where the same column
can be changed and the figures recalculate. They are kept when the admin
saves the month (plan 079).
The value of a line is the one with its tax where the contractor's statement
has that column, so the review's invoice total is the file's own total.

Plan 079 (owner 2026-12-21, "save the approved invoice per month in the
system"): after a review, **Save for <month>** keeps the approved invoice:
per file, the lines that moved or are not at 100% as the contractor wrote
them, the total the admin approved on each, and the totals of that day
(invoice claimed / approved, revenue on the approved and on the PM progress),
with who saved and when. A month keeps one invoice per contractor (Golf,
Marina) and system (GS, OD); saving again replaces it after a confirmation.
Two files of the same contractor and system reviewed together (two invoices
sent in a month, with different cases) are kept as one invoice, their lines
after each other; a line worth listing that is in both files is refused by
name, as it would be counted twice.
**Saved months** on the same screen lists them; **Open** brings the lines and
approved totals back without the files and sets them against the tool as it is
now; the bin removes a month after a confirmation. Admin only (screen, action
and RLS), like the review. The contractor's Excel files themselves are not
kept. Saved invoices do not change any case, progress or target. They are
in "Download a full copy" (0083): the sheets Saved invoices and Saved invoice
lines.

### 18b. New cases bell (plan 080, owner 2026-12-21)

A bell at the top right of every screen, for every role. It opens a small
window under the button (the screen behind stays usable) that lists the works
cases added to the register in the last two weeks, newest first, in two
groups: the last 7 days and the 7 days before (unit, reference, client, zone,
stream, the day added; a click opens the case). Whose cases: the same read
rule as everywhere (a PM their own, a team leader their team's, admin and
viewer all); historic invoices are left out. The red number counts the cases
added since the person last opened the bell (for someone who never did: the
last 7 days); closing the bell marks them seen, kept in that browser only.
"Added" is the day the case entered the register (import or by hand), not the
day it was assigned. A read only; nothing is stored in the database.
Where the tool is installed as an app (Chrome or Edge on a computer, the home
screen on a phone), the same number shows on the app's icon and goes when the
bell is closed (plan 084). It moves only while the tool is open: nothing runs
in the background and no notification is sent. An iPhone asks once, on a
press of the bell in the installed app, to allow notifications: its icon
shows no number without that.

### 18b. New cases bell (plan 080, owner 2026-12-21)

A bell at the top right of every screen, for every role. It opens a small
window under the button (the screen behind stays usable) that lists the works
cases added to the register in the last two weeks, newest first, in two
groups: the last 7 days and the 7 days before (unit, reference, client, zone,
stream, the day added; a click opens the case). Whose cases: the same read
rule as everywhere (a PM their own, a team leader their team's, admin and
viewer all); historic invoices are left out. The red number counts the cases
added since the person last opened the bell (for someone who never did: the
last 7 days); closing the bell marks them seen, kept in that browser only.
"Added" is the day the case entered the register (import or by hand), not the
day it was assigned. A read only; nothing is stored in the database.

### 18c. On a phone (plan 081, owner 2026-12-21)

Step 1, the frame. Below tablet width the bottom bar holds the first four
entries of the person's menu and "More", which slides the whole menu up as
large buttons (with the same numbers). The bar and the header keep clear of
the iPhone's notch and home indicator. Rows of choices and a screen's action
buttons are one line each that slides sideways. Typing in a box does not zoom
the page. The tool can be added to the phone's home screen and then opens
full screen like an app (name "Extra Works", its own icon); it is the same
site and sign-in and nothing works offline. No screen's content, rule or
permission changes; the computer view is unchanged.

Step 2, the cases list as cards. On a phone each case of All cases / My cases
is a card: the unit on top (it opens the case), then every chosen column as
"heading, value" two to a line, the note and the progress box across the
card. The same boxes work as on a computer (progress saves on Enter or on
leaving the box, notes, assigning a PM). The headings that sort are a sliding
"Sort by" line above the cards; a PM's totals are small boxes under it. The
page itself scrolls and more cards arrive as before.

Step 3, every other list as cards. On a phone the lists of Targets, Due
actions, Emails, Requests, Newsletters, Units, Project managers, the Activity
log, the Dashboard and Finance, and the lists inside a case page (agreements,
requests, updates, progress history, assignments) are cards drawn the same
way: the first column on top, the others as "heading, value". Nothing changes
on a computer.

### 19. Data feeds for other teams (owner's request, 2026-11-12)

Teams that read the old planning sheet into Excel (Power Query) or Power BI
get the tool's data instead, two ways:

- **Live data link** — the admin creates a link per team (Data feeds
  screen) and can revoke it. In Excel: Data → Get Data → From Web; in Power
  BI: Get Data → Web. Each table is its own link and returns CSV, always
  current. A link is a key: anyone holding it can read the tables, so it is
  shown once, stored only as a fingerprint, and revoked when a team no longer
  needs it. Every use is dated.
- **Download workbook now** (admin, Data feeds screen) — every table as of
  that moment in one Excel workbook, finance figures included.
- **Daily file** — every morning an Excel workbook with the same tables is
  written to a shared folder (OneDrive / SharePoint, synced on the PC that
  runs the task). It updates only when that PC is on.

Tables (no client names or emails; never margin or dry cost):

| Table              | One row per                                                                                                                                                                                                                          |
| ------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Cases              | case (AD and BD): references, unit, zone, stream, category, status, scope, PM, contractor, values before VAT and incl. VAT, agreement value, POC, backlog, schedule dates, targets, delays, schedule indexes, Before Delivery status |
| PM targets         | case and issued month: current POC, target points, target EGP                                                                                                                                                                        |
| Contractor targets | agreement and issued month: contractor, site engineer, value, progress at start, target, progress now, target and achieved EGP                                                                                                       |
| Units              | unit: dates (contract, delivery, readiness, snag, handover notice, handover), statuses                                                                                                                                               |
| Monthly figures    | month and stream: sales target, revenue, revenue target, deferred; revenue and COGS; studied / paid per product                                                                                                                      |

Only issued months appear in the target tables. Monthly figures are finance
figures: a link shows them only if the admin ticks "include finance figures"
when creating it.

## Imports (v1)

The admin drops a downloaded iGouna file on the Import screen, sees a preview
of what will change, and confirms.

| Report           | File name starts  | Updates              | Finance system                                                                               |
| ---------------- | ----------------- | -------------------- | -------------------------------------------------------------------------------------------- |
| Invoice Detail   | `MnInvDtlXrkRptN` | Cases                | Not stated in the file: admin chooses; refuse if invoice IDs do not fit that system's series |
| Agreement Report | `MnAgrXrkRpt`     | Agreements           | Detected from the header ("El Gouna Services" / "Orascom Development Egypt")                 |
| Invoice Summary  | `MnInvSmXrkRpt`   | Cases (fewer fields) | Detected from the header                                                                     |

The files are **HTML tables saved with an `.xls` extension**. The data is the
last table in the file. Parse them as HTML in the browser; no Excel library is
needed for these three.

Matching rules:

1. New key → row added. A new case arrives as **Unassigned** (All cases,
   status Unassigned), unless its unit already has a running case: then it
   goes to that case's PMs (section 5). An unassigned one shows the team of its
   zone, whose leader assigns it.
2. Existing key → only imported fields are updated. Fields typed in the tool
   are never touched. Overridden fields are reported, not replaced.
3. A blank cell never wipes a stored value.
4. A case missing from a later file is kept. Reports are downloaded for a date
   range, so absence means nothing.
5. A changed invoice value is flagged on the case for the admin.
6. Uploading the same file twice changes nothing.

## Screens (v1)

1. **My cases** (PM's first screen) — since plan 039 (2026-12-07) this is
   the All cases list itself, shown to a PM over their own cases: it opens on
   the open ones ("Every status" adds the finished), has the admin's filters,
   sorting, own columns and grows on scroll, and adds the PM's working
   columns: Last progress, Target this month, Achieved this month and the box
   to type the current cumulative POC (open, non-legacy cases only), the
   totals row over all their open cases, the "not updated this week" count
   and the emails-to-send box. The old `/my-cases` address lands on it.
   The box to type the progress (heading "Current progress") is one of the
   columns for a PM and for the admin (plan 070): the Columns menu moves it
   anywhere but the first place, it cannot be hidden, and until someone moves
   it it stays last as before. A figure typed in the box (here and on the
   case page) is saved by the Save button, by Enter, or by leaving the box
   with a changed figure; leaving says nothing when the figure cannot be
   saved as it is (no number, out of 0–100, lower with no reason, already
   refused as below the month's start) (plan 072). A viewer has no such column. Ticks and arrows
   in the Columns menu change the menu only; the list is drawn again once,
   when the menu closes (plan 071). Standard view applies at once.
   A figure saved in the box shows in its row at once; the rest of the list
   (schedule, achieved this month, totals) is drawn again once, a few seconds
   after the last figure saved. A save that gets no answer because the tool
   is busy is tried again by itself (three times) with the figure kept in the
   box, and is never recorded twice (plan 056, 2026-12-11).
   Everywhere in the tool, a screen the hosting plan refuses in a busy minute
   waits for its turn and opens by itself (up to five tries, about a minute),
   under a notice, in place of an error page (plan 057, 2026-12-12).
   A screen always shows what was just saved on it (plan 058, 2026-12-12:
   before, it often kept the old figures until reopened), and the loading
   skeleton shows at the press on a link.
   A screen opened in the last three minutes comes back from the person's
   browser without being asked for again; one's own save always shows at
   once, another person's change within three minutes or on a reload of the
   page (plan 059, 2026-12-12).
   A screen more than a minute old (kept in the browser, or a tab left
   open) says so at the top, "As of 2 minutes ago", with a Refresh that asks
   for it again; a current screen says nothing (plan 060 step 2).
2. **All cases** (admin/viewer): the same list with no working columns; a PM
   gets no editing, bulk sheet or adding. The list grows as it is scrolled
   (25 rows first, then 50 at a time, up to 500) in place of numbered pages.
   (admin/viewer first screen; changed 2026-11-15, plan 015):
   the working list of **works cases** — fees and the historic invoices are
   left out here and stay in the data, the case page, the dashboard and the
   feeds. No finance system, category or record class filter.
   - **Standard columns, the same under every filter, in this order**: Unit,
     Stream (After / Before Delivery), Quotation, Invoice paid on, Invoice
     amount, Scope, Status, PM, Contractor, Progress, Max contractual,
     Latest note. The first column opens the case.
   - **The meeting list** (the owner, 2026-12-09, plan 045), for everyone who
     opens the list:
     - **Schedule buttons**: Behind schedule, Delayed, On schedule, Ahead,
       and the Before Delivery ones, each on its own (the combined "Behind or
       delayed" button was removed 2026-12-09, plan 049). A list of late
       cases opens with the most delayed days first.
     - **Contractual durations in bulk** (admin, plan 049 step 3; iGouna's
       report carries none). On Edit in bulk: tick rows, type the days once,
       "Set days on ticked rows" (saved with the sheet's Save and note). Or
       "Durations for a list": paste quotation numbers, one a line, with
       their days after them (two columns from Excel) or one number of days
       for all; Check shows each case found, its days now and the new days,
       and the numbers not in the register; Apply saves under one note.
       Works cases only, historic left out; each change is in the case's
       history and can be reverted from the Activity log. 1 to 3,650 days,
       at most 500 quotations at a time.
     - **Sort by any column** (plan 049, step 2): every column of the list
       sorts (in the database, so the whole list is sorted, not only the
       rows on screen). On every other list of the tool a click on a heading
       sorts the rows shown by that column, a second click turns it round;
       blanks stay at the bottom; amounts, percentages and dates sort as such.
       A list cut at a number of rows sorts the rows it shows.
       On the cases list a **third click** on the same heading puts the cases
       with nothing in that column on top ("empty first" on the heading), the
       rest A to Z under them; a fourth click starts again (plan 065).
       The first click on **Invoice paid on** lists the latest paid date
       first (today, then yesterday and back), as Delayed days starts with
       the most; the next clicks are empty first, then oldest first (plan 073).
     - **Enlarge** (plan 049): a button lays the list over the whole screen
       with the same boxes to type in (progress, note, PM); Close large view
       or Esc brings the page back.
       The Targets list has the same button (plan 050).
     - **Actual finish** (plan 094): the day the works were finished, as a
       column each person can show (Columns), sortable (latest first on the
       first click), in the Export, and as a card on top of the case page
       (the admin clicks it to change it). Set by itself when 100% is saved.
     - **Contractual days** (plan 051): a column each person can show or
       hide from Columns (not in the standard view), sorted like the others
       and offered in the export. The admin types the days in the row and
       presses Save days: saved as any change the admin makes to a case (on
       its history, revertible), under the note "Contractual duration typed
       on the cases list". A PM and a viewer read the figure and cannot
       change it (the action and the database refuse them, as before).
     - **The list as it was left** (plan 050): the filters, sort and length
       are remembered in the browser tab. "Back to the list" on a case page
       and the menu open the list that way; from the list itself the menu
       opens the plain list, and "Clear every filter" is under the filters.
     - **The unit's cases on a case page** (plan 050): under the title, one
       box per case of the unit the person may see (reference, quotation,
       scope, status, progress). A click opens it on the same tab.
     - **Contractor filter**: the case's main contractor, from the
       contractors on agreements the person may read.
     - **Project filter** (plan 066): the case's zone, chosen from the zones
       of the cases the person may read, one name each whatever the capitals
       ("Ancient Hill" and "Ancient hill" are one choice); "No project" lists
       the cases with no zone. Like every filter it also rules the cards, the
       totals, the bulk sheet and the **Export**: the Excel sheet holds the
       cases the filters give at the moment Export is pressed.
     - **Tick lists** (plan 088): Status, Schedule, Project, Contractor and PM
       are each a list of every value with a tick box, a search and Select
       all, as in a spreadsheet: several values at once, or all but some. The
       cases with nothing in the column are a value of their own. The address
       carries the choice (`a|b` only these, `!a|b` all but these); an address
       saved before, with one value, opens as before. The same lists stand on
       Targets and Contractor targets (PM, Contractor) and on Due actions (PM,
       counted in the database: `pick_allows`, 0087) (plan 090).
     - **Latest note**: the first line of the case's notes. Clicking it shows
       all the notes and, for the admin and for a PM on a case they hold
       (not legacy), a box to add one: it goes on top as
       "[date · name] text" and is written to the change history.
     - **Current progress** box at the end of the row for the admin too (the
       PM has it already); the admin may lower it, with a reason.
     - **Export**: every case the filters give, however many (read 500 at a
       time, plan 093), as an Excel
       sheet with the columns the person ticks, among them Latest note and
       All notes. Margin and dry cost are never offered.
   - **Own view**: each person can show, hide and reorder columns (also
     Case, Client, Zone, Schedule, Delayed days, Max planned, Backlog,
     Invoiced) and go back to the standard view. Kept in their browser.
   - **Buttons on top**: stream (both / After Delivery / Before Delivery) and
     status (every status and each one, without Fees).
   - Search; filter by schedule index, PM and invoice date range. The PM
     filter lists only PMs who hold an open case; the PM column still names
     whoever holds each case, active or not.
   - Click a heading to sort (invoice paid on, status, Max contractual, and
     the optional schedule columns). Paginate, filter and sort on the server.
   - **The list scrolls inside its own frame** (plan 017): the title, buttons
     and filters stay put, the heading row stays on top, and there is room
     under the last row.
   - **Edit in bulk** (admin, plan 017): the same list and filters as a sheet,
     100 cases a page. Cells to type in: stream, invoice paid on, invoice
     amount, scope, status (not Hold), PM, contractual and planned days. Tick
     rows and give them all to one PM. Add new works cases as rows. Changed
     cells are highlighted; nothing is saved until Save, which needs one note
     and applies everything or nothing — a refused change names its case.
     Each change follows the same rules and lands in the same history as a
     single edit.
3. **Case page** (rearranged 2026-11-15, plan 016):
   - **At a glance**, on top: the same figures as the All cases columns, as
     cards, plus the durations. An admin clicks a card to change it (one
     field, note required); calculated ones are read only.
   - The PM who holds the case clicks the **Status** card to change it
     (Not started / In progress, the same choices and rule as the status
     box; no new permission).
   - **Record progress**: one line under the cards (PM on own case, admin);
     not shown on a case completed at 100% except to an admin.
   - Then five tabs (plan 041, so a PM does not scroll through the figures
     that seldom change): **Status and schedule**, which opens first (status
     and notes beside finish date and hold; then the schedule and Before
     Delivery boxes), **Details and money** (case, money and finance as boxes
     an admin can click to change; agreements), **Client emails**,
     **Updates and newsletter**, **History** (progress history, assignments,
     and for an admin every change made by hand).
   - Margin and dry cost only for admin.
   - **Status colour** (also on All cases): Completed green; Hold, Cancelled
     and VOID black; a running case takes its schedule's colour and names it
     — Ahead blue, On schedule cyan, Behind orange, Delayed red.
4. **Import**: drop file → preview → confirm.
5. **Import history**: batches with counts and rejected rows.
6. ~~Assignment queue~~ — removed 2026-11-16: assigning is done on All cases,
   the case page and the bulk sheet.
7. **Project managers**: list, active/inactive, team, linked login, case counts.
8. **Units**: list and unit page with manual date override and note; the
   admin uploads the three unit source workbooks here (thing 16).
9. **Lookups**: scopes of work, fee types, zones, holidays. (Built so far:
   **Holidays** — admin adds and removes dates, everyone can read them.)
10. **Users** (the template's built-in screen).
11. **Finance** (admin; viewers when switched on): upload the two files with
    a preview of rows and totals; totals per system for the latest month
    (finance vs PM); the four ready lists; the viewer switch. The case page
    shows a Finance block with the same three figures.
12. **Requests** (admin): every finish-date, hold and resume request waiting
    for a decision, oldest first, with case, PM, which finish, current and
    asked date, reason; approve (choosing or switching which finish) or reject,
    each with a note. The menu
    shows how many are waiting. The case page shows the request form (PM, own
    case), the hold / resume request buttons (PM), the waiting request with
    approve/reject (admin), direct change / hold / resume (admin), the hold
    counter and the full list.

## Initial data

Clean files go in `brief/data/` (see `brief/DATA-DICTIONARY.md`). They contain
client names and money: **never commit them to git** (the folder is in
`.gitignore`). Load them once with `pnpm load-data` (cloud) or
`pnpm load-data:local`.

| File                   | Rows                                                                          |
| ---------------------- | ----------------------------------------------------------------------------- |
| `cases.csv`            | 12,160 cases (10,346 GS, 1,814 RE)                                            |
| `agreements.csv`       | 15,785 agreements                                                             |
| `units.csv`            | 5,928 rows, 5,919 distinct units                                              |
| `project_managers.csv` | 28 PMs                                                                        |
| `assignments.csv`      | 3,522 assignments (117 cases with an inferred handover, 219 loaded as shared) |
| `poc_history_2026.csv` | 6,049 POC change points for 2,396 cases, weeks 1–45 of 2026                   |

## Acceptance checks for v1

1. Loading `data/` gives the row counts above; the latest POC of every case in
   `poc_history_2026.csv` equals `poc_current` in `cases.csv`.
2. `GS-1800` and `RE-1800` exist side by side.
3. A PM login sees only cases with a current assignment, including when
   requesting another case by its address, and cannot read margin or dry cost.
   One positive and one negative test per row of the role table.
4. Uploading `MnInvDtlXrkRptN` for GS a second time changes nothing.
5. An admin cannot save a changed invoice value without a note; the change
   appears in the change history.
6. A PM cannot save a POC below the last figure; an admin can, with a reason.
7. Reassigning a PM keeps the former PM on the case with dates.

## Explicitly OUT of scope for v1

Each of these is a later feature in `brief/ROADMAP.md` or a dev-team item.

- Imports of the Sales, Client Relations and Readiness workbooks
- Any connection to iGouna, SharePoint or other company systems
- Sending email from the tool; notifications
- Contractor, QC or client logins
- O West extra works

## Decisions already made (record in docs/DECISIONS.md)

- The tool holds invoice values, margins, client names and client emails. The
  owner confirmed on 2026-11-11 that this is agreed with the digital
  transformation team.
- Agreements link by invoice ID in both systems (the BD sheet used quotation ID).
- Sales, targets and POC values are before VAT; finance deferred files are
  VAT-inclusive.
- Fees are a category with a fee type, not a status only.
- GS invoices from 2018–2023 that the sheets never tracked load as Historic.
- The iGouna "Completion Ratio" is stored but used in no rule (it is not the
  finance figure).

## Open questions

1. Which PMs are active today, and what are their work emails and teams?
   (`project_managers.csv` has blank `active`, `work_email`, `team` columns.)
2. 14 quotations in Siba and on NB-073 have no PM on record: who takes them?
3. 58 BD sheet cases are not in the RE iGouna report (36 VOID, 8 with
   placeholder invoice numbers, 14 to check). Keep, or drop the VOID ones?

## As built (2026-11-11)

- **Viewer is the template's `member` role.** A newly invited user starts as
  Viewer until an admin changes the role on the Users screen.
- **Lookups screen not built.** Scope of work and zone are free text that an
  admin edits on the case; fee types are a fixed list. A managed list is the
  first candidate for `/new-feature`.
- **Change history** is a shared table, shown on the case page and the unit
  page to admins. It is not counted as a separate "thing".
- **Agreement value** is shown including tax, as the Agreement Report gives
  it. Margin uses iGouna's agreement subtotal (before tax) against the amount
  before VAT, and falls back to the tax-inclusive total only when iGouna gave
  no subtotal.
- **"Not updated this week"** is shown to the PM on My cases. An admin view of
  it across all PMs is not built.
- **The assignment queue** lists open works cases with no current PM, whatever
  their status, because many cases from the sheets are In Progress with no PM.
- **Status mapping from the sheets**: "On Track" and "Grace" become In Progress
  when progress is above zero and Not Started otherwise; the sheet's own word
  is kept on the case as "Status in the old sheet".

### Team leaders work on their team's cases (plans 038–039, 2026-12-07)

A PM who leads a team — the team's leader email is their sign-in or work email,
or the leader name is their PM name, as the admin set them on the Project
managers page — reads everything their team's PMs read: cases, progress,
schedule, targets, contractor targets, requests, newsletters, client emails
and due actions. Since plan 039 they also act on a team mate's case exactly as
that PM can: record progress, hold and resume, ask for a new finish date,
prepare and mark client emails, write and hold the unit's newsletter. Every
such action is recorded under the leader's own name. A team mate cannot act on
the leader's cases, and nobody acts on another team's.

- **My cases** becomes "My team's cases", with the PM filter.
- **Targets** becomes "My team's targets", with the PM filter and per-PM totals.
- **Due actions** lists the team's, under "My team's actions", with the PM filter.
- **Newsletters** lists the team's units, all workable.

It is not a new role: a leader is a project manager. Margin and dry cost stay
hidden, as for every PM.
