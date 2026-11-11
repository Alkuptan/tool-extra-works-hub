# ROADMAP.md — features after version 1

Each item is one `/new-feature` request, in this order. Each is written so it
can be pasted as the request. Rules already agreed with the owner are stated;
do not re-ask them.

The template's limits still apply: no email sending, no external users, no
writes to company systems, one scheduled job at most. Items marked **dev team**
are not to be built here.

## 1. Calculated schedule fields

Add planned and contractual dates and the schedule indexes to each After
Delivery case, computed on read so they reflect today's date.

| Field                      | Rule                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Planned start              | Invoice paid date + 30 days as the base. Before Delivery: the later of that and 6 months before contractual delivery. After Delivery, unit handed over: the later of that and handover date + 30. After Delivery, not yet handed over: handover date + 30, or today + 30 if that date has passed                                                                                                                                                            |
| Planned finish             | After Delivery: planned start + duration. Before Delivery: contract finish − 30 days                                                                                                                                                                                                                                                                                                                                                                        |
| Contract finish            | After Delivery: planned start + contractual duration. Before Delivery: contractual delivery date                                                                                                                                                                                                                                                                                                                                                            |
| Max Planned                | Later of revised finish and planned finish                                                                                                                                                                                                                                                                                                                                                                                                                  |
| Max Contractual            | Later of contractual revised finish and contract finish                                                                                                                                                                                                                                                                                                                                                                                                     |
| Target as of today         | Straight line from start to Max Contractual, limited to 0–100%. Start = actual start if it is more than 30 days after planned start, otherwise planned start. Zero for Not Started and Cancelled                                                                                                                                                                                                                                                            |
| PM target as of today      | Same line, to Max Planned                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| Delayed days               | Zero for Completed and Hold. Otherwise days past the revised finish (or planned finish); if not yet past, (PM target − current POC) × duration                                                                                                                                                                                                                                                                                                              |
| Contractual schedule index | Cancelled, Hold, Completed pass through. Not Started: On Schedule until planned start, then Behind. Otherwise Delayed when target is 100%; Behind when target exceeds POC with more than 14 delayed days, or for short scopes (tent, SOG, shutters, electrical panel, pergola, tap, socket) within 15 days of Max Contractual and not ahead of target; Ahead when POC exceeds target by more than 15%; else On Schedule. Blank for Before Delivery and Fees |
| Project schedule index     | Same logic against PM target and Max Planned                                                                                                                                                                                                                                                                                                                                                                                                                |
| Open agreement days        | Working days since payment while no agreement exists (Friday and Saturday off, holidays excluded)                                                                                                                                                                                                                                                                                                                                                           |
| Project weight             | 1 to 4 by agreement value: under 100k, under 500k, under 1M, 1M and above                                                                                                                                                                                                                                                                                                                                                                                   |
| Updates and photos by      | No need for Hold, Cancelled, Completed, VOID and design fees; PC Team when the unit's invoices total over 1M EGP; otherwise the assigned PM                                                                                                                                                                                                                                                                                                                 |

Test: for 50 sampled cases the results equal the AD workbook on the same date.

## 2. Date change requests

A PM requests a new finish date with a reason. The admin approves or rejects
with a note; an admin can also change a date directly with a note. On approval
the date becomes the revised finish (planned, contractual, or both), forward or
backward, and every field in feature 1 recalculates. The case keeps the full
list of changes.

## 3. Before Delivery status

- Window per product: built form and modifications from 15 months before the
  contractual delivery date; swimming pool, landscape and outdoor room from 6
  months before. A stated start or an existing POC replaces the default start.
  Every window ends 30 days before contractual delivery.
- Target POC today: position in the window on the product's weight curve
  (Percentage Template); straight line where a product has no curve.
- Status: Not due / On track (within 15% of target) / Ahead (more than 15%
  above) / Behind (below target by more than 14 days of progress) / At risk for
  handover (unit readiness date earlier than the case's expected finish) /
  Completed.

## 4. Finance deferred and comparison

Monthly uploads after finance closes the month:

- "AD Deferred as of …" workbook, tab "GS Deferred": invoice ID, invoice
  amount, amount remaining. Gouna Services.
- "Extra Work Deferred revenue analysis as of …" workbook, tab "E.WORK": by
  quotation ID, finance POC per month, revenue per month, balance. OD Real
  Estate. Balance = (1 − finance POC) × quotation value after discount.

Both are real Excel files (needs the SheetJS reader; record the dependency in
`docs/DECISIONS.md`). Both are **VAT-inclusive**; compare on VAT-inclusive
amounts.

Comparison per case: finance deferred, PM deferred = (1 − current POC) ×
invoice amount, difference. Ready views: completed by the PM but still deferred
at finance; finance ahead of the PM; in the finance file but not in the
register; VOID in the register but still deferred.

Test, 1 November 2026 GS file: 602 invoices, EGP 755.6M remaining; 568 in the
current AD sheet with finance EGP 751.3M against PM EGP 507.0M.
Test, 31 October 2026 RE file: 1,635 quotations, 294 open, EGP 986.2M.

## 5. Monthly PM targets

Generated each month for AD and BD, in this priority:

1. Deadlines first. After Delivery: straight line from actual start (planned
   start if not started) to Max Planned; a case past that date owes its whole
   remainder. Before Delivery: remaining scope spread from today to the
   contractual delivery date.
2. Finance requirement second and mandatory. Admin enters required revenue per
   month, year and stream. If the deadline total is below it, raise targets on
   cases that can take more (started, not on hold, with remaining scope),
   nearest deadline first.
3. If still short with every eligible case at 100%, show the gap in EGP.
4. Admin override per case before issue. Store proposal, override and final.

The target is always the monthly increment (target POC − previous POC), as a
percentage and as EGP before VAT. Hold, VOID, Cancelled and Fees are excluded.
No cap on one month. Actual revenue for a closed month comes from the finance
file, not PM entries.

## 6. Management dashboard

Two pages (After Delivery, Before Delivery) for admins and viewers, replacing
the two extra-works pages of `EW Dashboard.pbix`: counts by status and schedule
index; invoice value, agreement value, active work volume; breakdown by zone,
product, contractor, PM; sales against target and revenue against target
(before VAT); deferred revenue; gross profit; updates sent; appreciations and
escalations; filters by year, month, zone, product, contractor, PM.

Admin monthly entry screen: revenue and target, sales and target (AD and BD),
deferred revenue, revenue and COGS, studied and paid counts per product.

## 7. Welcome and handover emails

The tool composes; the PM sends. Templates maintained by the admin.

- Welcome mail: offered when a PM is assigned and the case is not started.
  Common body plus an optional paragraph and key points per scope.
- Work handover confirmation: offered at 100% POC. Completion date, DLP end =
  completion + 12 months, survey link. Several quotations on one unit can be
  combined. Marking it sent sets status Completed, actual finish and DLP end.

## 8. Unit source imports

Uploads of the three workbooks behind the "RE Status" table: All Sales (tabs
"2020 and Below", "2021 and above", "Reserved"), Client Relations handovers
(`2025 HOs.xlsx`, tabs by year), Ready Units (table `Readiness6`). Manual
overrides are never replaced.

## 9. Newsletter module

Bring Unit Newsletter Studio (repository `Alkuptan/Newsletters`) into the hub:
remove its sheet upload, read cases, units, assignments and POC from the hub,
migrate its data by unit code and quotation ID, extend to Before Delivery.
Storage rules: photos resized in the browser and stored as files; an edition
stores references, not image copies; lists load a page at a time; exports run
one unit at a time; an admin screen shows storage used.

## Dev team

- Company Supabase, Cloudflare and GitHub accounts, with backups.
- Company email for sign-in invitations.
- A direct iGouna feed.
- Automatic refresh from SharePoint (needs an app registration).
