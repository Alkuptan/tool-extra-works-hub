# CLAUDE.md

**Tool:** Extra Works Hub — the register of every extra-works case in El Gouna (one case = one paid invoice for extra works on a unit), across the two finance systems (Gouna Services and OD Real Estate). Admins import iGouna reports and assign cases; each project manager sees only their own cases and records cumulative progress (POC); viewers read everything except margin and dry cost. Version 1 is the core register — later features are listed in `brief/ROADMAP.md`.

This project was scaffolded from `internal-tool-template` (see
`TEMPLATE_VERSION`). It is an Orascom internal tool, driven day-to-day by a
non-developer through Claude Code, on the org-standard stack.

@AGENTS.md
@docs/template/RULES.md
@docs/PROJECT.md

## Current focus

<!-- Maintained across sessions. At session start, read docs/SPEC.md and
docs/PROGRESS.md. After completing work, update this section and append to
docs/PROGRESS.md. -->

Version 1 (core register) is live at
https://tool-extra-works-hub.pmoteam.workers.dev — cloud Supabase project
`wcfdnnkavbdtyklpadcm` (Town Team's Org), Cloudflare account pmoteam.
**Deploys run from GitHub Actions only** (`gh workflow run deploy`), and the
deploy applies any new database migrations first (DECISIONS 0035): a
Windows-built bundle fails at runtime (DECISIONS 0010). Never `pnpm run deploy`
from this PC. Roadmap items 1–9 are live (plans 002–010). Monthly: the owner uploads the
finance files, enters the monthly figures and issues targets; the unit source
workbooks are uploaded whenever they change (Units → Update from source files).
The newsletter module is live; the old tool's data was moved once
(`pnpm migrate-newsletters`). Sent targets for a month load with
`pnpm load-sent-targets`. The Worker bundle is 2,541 of 3,072 KiB gzipped (DECISIONS 0029).
Contractor targets (plan 011) are live; November was loaded from the RSC files.
Monthly: upload the contractor progress template, generate after the PM targets.
Other teams read the data through links made on Data feeds (plan 013); a daily
workbook for a shared folder comes from `pnpm export-feeds` (scheduled task).
Colleagues sign in through links the admin copies from the Users screen
(invite, or "New sign-in link"); Supabase email reaches only the owner (DECISIONS 0034).
The dashboard is being brought in line with the management Power BI pages,
one change at a time (plan 014; awarded = agreements ≥ 10% of the invoice).
All cases has one standard column set, each person's own columns (a cookie),
and lists works cases only, historic left out (plan 015).
The case page is glance cards + tabs; admins add cases by hand and click a
box to change it; a newsletter marked sent logs an update (plan 016).
All cases has an admin "Edit in bulk" sheet; My cases shows the same columns;
the planning sheet's figures come in with `pnpm load-sheet-update` (plan 017).
PMs are assigned / unassigned on All cases, the case page and the bulk sheet
(no Assignments page); newsletters: the cycle is the day, two patches, a PM
can hold their own cases from the unit page (plan 018, DECISIONS 0036–0037).
Emails copy the PM's team leader + one list (Project managers page); a unit's
client set on Units wins everywhere; monthly figures are entered on Finance
(plan 019, DECISIONS 0038–0040).
Needs attention and Help are in everyone's menu; the admin's "Download a full
copy" is the only backup; CI runs the database checks and screen tests
(plan 020). When a screen changes, update `src/features/help/guides.ts` too.
The admin's Activity log lists everything recorded; Revert puts one field
change back if nothing changed it since; settings keep their old values
(plan 021, DECISIONS 0041; `audit_row` trigger — add it to a new settings table).
Due actions (was Needs attention) is the hub, grouped by whose move it is;
a newsletter hold marks the newsletter only; My cases, Targets and Contractor
targets show achieved / difference with totals (plan 022, DECISIONS 0042–0043).
Planning sheets: `pnpm load-sheet-update` reads the AD and the BD workbook;
old workbooks fill gaps only, dated in the past, with `pnpm load-old-sheets`
(plan 023, DECISIONS 0044); `pnpm load-sheet-notes` keeps every sheet's notes.
Old closed cases carry a Legacy tag (`cases.is_legacy`), set by two dates the
admin moves on All cases; only an admin changes them (DECISIONS 0045).
Newsletter time schedules are filled from timeline templates the admin keeps
on the Templates tab (plan 030, DECISIONS 0047; `schedule_templates`).
An admin links two cases of a unit as a sequence of works (`case_links`): the
second one's dates follow the first, no mobilization; Before Delivery targets
are measured to Max Planned (plan 032, DECISIONS 0048).
Units → Unit dates sheet: the admin's own sheet of delivery / readiness /
handover dates; a unit with cases left out becomes a legacy unit
(`units.is_legacy_unit`); a case with no stream takes it from the dates
(plan 033, DECISIONS 0049).
Newsletters are bi-weekly: due 14 days after the last one sent
(`src/lib/newsletter/due.ts`); Emails (Due / Sent) lists them too, with
search and sortable headings (plan 034).
PMs open All cases too (their own, same filters); the list grows on scroll;
Due actions rows open where the action is; no welcome email and no planned
duration / paid date asked on Before Delivery cases; a sign-in link's Continue
is a posted button (plan 035). Read rules use `my_case_ids()` (DECISIONS 0050).

Speed (plan 036, DECISIONS 0051): the Worker runs near the database (Smart
Placement), screens show a skeleton at once (`PageFrame`, shown by the link:
plan 058, never a `loading.tsx`), menu counts arrive after the page. Pages ask for their data together, not in a chain
(plan 037): add a new read to the page's one `Promise.all`, not after it.
Read one case / a page of cases with `case_overview_one` / `_many` (0050, they
keep their plan); a screen seen in the last 3 minutes is kept in the browser
(`staleTimes`, plans 042 and 059, DECISIONS 0058 and 0072). The cases list shows 25 rows first;
a PM's totals arrive after them in `Suspense` (plan 043): keep a slow read
that the rows do not need out of the page's `Promise.all`, as a promise.

A PM holds / resumes their own case themselves (`pm_set_hold`, both dates
move); a team leader reads AND acts on their team's cases: `holds_case` /
`pm_holds_unit` ask `my_pm_ids()` (plans 038–039, DECISIONS 0052–0053).
Reading a unit's newsletter rows is ruled by `my_nl_unit_ids()` (0059,
DECISIONS 0067): keep it the same rule as `pm_reads_unit`.
A PM has one cases page: `/cases` is "My cases" (opens on open cases, adds the
progress box / targets / totals); `/my-cases` only redirects (plan 039).

Targets (plan 040, DECISIONS 0054): worked out from the progress before the
1st (`poc_before`); Before Delivery by scope (`bd_target_group`); the admin
holds a case's target (`case_target_holds`) and resets / recalculates for all
or chosen PMs, also after issue until the month ends; the Targets cards follow
the filters and count progress on cases with no target (`month_extra_progress`).
A stream's targets add up to its requirement (raised or brought down, both in
proportion, 0047–0048); no PM = no target; the RE team has its own Before Delivery rule,
tied to the team name "RE" (0047, DECISIONS 0055).

Saving 100% completes a case, finished that day; its handover email stays due
(`cases.completed_by_progress_on`); the case page opens on Status and
schedule, the figures on Details and money (plan 041, DECISIONS 0057).

The status follows the progress (plan 044, DECISIONS 0059): 0% Not started,
above 0% In progress, 100% Completed, kept by a trigger on `cases`
(`status_for_progress`); nobody chooses the three, the admin included. People
choose Hold on / off (the Status card on the case page) and the admin
Cancelled / VOID. Script loads are not touched by the rule.

The cases list is the meeting list (plan 045, DECISIONS 0060): Schedule
buttons (`sched=late` = behind + delayed), a contractor filter, a Latest note
column (`add_case_note` puts a dated line on top of `cases.notes`), the
progress box for the admin too, and Export (`exportCases`,
`export-columns.ts`: add a new exportable column there). A schedule filter reads
the running cases only (`RUNNING_SCHEDULES`, plan 046): a new schedule value
that a closed case can carry must stay out of that list.

Many people at once (plan 047, DECISIONS 0061): import `@/components/link`,
never `next/link` (no fetching pages in advance: the free hosting plan's
request limits); a read that fails shows `busy-screen.tsx`, which tries once
more by itself; `currentUser` throws when the profile cannot be read. The
free database carries about five heavy screens loading in the same second.
The cases list grows in the browser (plan 048, DECISIONS 0062): `moreCases`
reads the next rows, `case-row.tsx` draws a row for the page and for the
added rows alike, so keep it free of server-only code.

The owner's batch of 2026-12-09 is built in five steps, one pull request
each (`docs/plans/049-batch-of-9-december.md`): 1 Enlarge / schedule buttons /
No PM (done), 2 sort by any column on every list (done: a new list uses
`SortBody` from `@/components/sort-body` in place of `TableBody`; a new cases
column gets a `sort` in `columns.ts`), 3 contractual durations in
bulk (done: `setDurationsByQuotation`, `duration-list.tsx`), 4 External furniture out of Targets (done: `target_excluded`, 0053,
DECISIONS 0063), 5 zones → team (done, 0054, DECISIONS 0064: `zone_teams`,
set on Project managers → Zones; a case's team is looked up by
`zone_team_id(zone, sector)`, never stored; `assign_refusal` is the one rule
for who may assign, a team leader inside their team; `import_finish` gives a
new case to the PMs of the unit's running case).

Plan 050: a case page lists the unit's cases to step between (`UnitCases`);
a list is opened as it was left through `src/components/list-memory.tsx`
(`RememberList` on the list's page, `RememberedLink` back to it; the browser
tab only); Targets has `Enlarge`.
Plan 051: the cases list has a choosable Contractual days column; the admin
types it in the row (`DaysInput`, through `adminUpdateCaseField`). A new
cases column goes in `columns.ts` AND `COLUMN_KEYS` in `schema.ts`.
Plan 053 (0055): the Dashboard's functions name the columns they read. A
function over `case_overview` never uses `select *`: it costs the whole
schedule for every row (the Dashboard passed the 8 s limit that way).
Plan 052: Targets names a case by its quotation (`refOf` on the page,
`listTargetQuotations`); no quotation = the invoice reference.
Plan 054 (DECISIONS 0065): `case_figures` is a saved copy of what
`case_overview` works out, kept by marking triggers and one `pg_cron` job
(`case_figures_run`). A list asks `caseSource()` once (it settles the
caller's waiting cases) and reads `case_saved` or, when told, `case_overview`
(0057, DECISIONS 0066); never read `case_saved` without it. The cases list,
Due actions, Requests, a unit's cases and the newsletter lists (0058:
`newsletter_quotations_saved` / `newsletter_unit_index_saved`, chosen by
`newsletterViews()`), the Dashboard (0060) and the case page (`getCase(id,
source)`) and Targets (0061: `month_targets_saved`, `month_extra_progress_saved`: change each with its original) do; writes read `case_overview`; the Cases feed (`feed_cases_part`, 0063) reads `case_saved` case by case when the figures are current. After changing `dashboard` or `dashboard_cases`
in a migration, end it with `select public.dashboard_make_saved();` (their
`_saved` twins are made from their text; `dashboard.test.sql` checks).
A new column of `newsletter_quotations` goes in its `_saved` twin too. A new column of
`case_overview`, or a new table it reads, must be added to 0056's functions
/ get a marking trigger (`case_figures.test.sql` catches a miss).

Plan 055 (DECISIONS 0068): the free hosting plan allows 10 ms of processing
per request, and the time follows the size of the page drawn. A long list
hands its lines over as plain values (each with an `id`) and draws 50 at a
time with `useGrowingRows` (`@/components/grow-rows`: the lines to draw, the
sortable headings, the footer; `SortBody` reads only what is drawn). Targets
(`targetRow`, `TargetsTable`) and Due actions (`due-tables.tsx`) do. Do not
draw hundreds of rows on the server. Sort text with `naturalCompare` /
`sortRows` (`@/lib/sort`), never `localeCompare` with options in a loop.

Plan 056 (DECISIONS 0069): a progress figure saved from the cases list
(`recordPoc` with `fromList`) marks no screen: a `revalidatePath` in an action
makes Next draw the open screen again in the same answer. The row shows its
own saved figure (`useProgressFigure` in `list-refresh.tsx`), and one
`refreshAfterListSaves` follows 8 s after the last save or on a move to
another screen. A save with no answer is tried again by itself (`again`: the
action then checks it was not already recorded). Do not make what a person
just saved depend on the screen being drawn again.

Plan 057 (DECISIONS 0070): a screen the host refuses (503) is asked for again
by the browser in turns (`WaitTurn` in the layout, `src/lib/wait-turn.ts`):
GET with the `rsc` header only, never a save. Re-check after a Next upgrade.

Plan 058 (DECISIONS 0071): a Suspense boundary already on screen made Next
often not show a screen drawn again after a save. No `loading.tsx` under
`(app)` and no Suspense around a whole page; the menu's numbers come through
`MenuWithCounts` (an effect, no boundary); a late part inside a page keeps its
Suspense only with a `key` that changes each drawing (`drawn` on the cases
list). Check "drawn again after a save" on `next build` + `next start`.

## The five commands

| Skill          | When                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `/kickoff`     | START HERE — describe your idea; interview → spec → first working version |
| `/go-live`     | put it on the internet (sign-ins, cloud project, deploy) — and re-deploys |
| `/new-feature` | add a capability after kickoff                                            |
| `/fix-it`      | anything is broken, or a fresh machine where nothing runs yet             |
| `/handover`    | audit + package the project for the dev team                              |

Plan 060 (owner's batch of 2026-12-12, one pull request per step, list in
`docs/plans/060-lighter-list-and-small-items.md`): step 1 done, a PM's totals
on the cases list come from `my_open_totals` (0062, `getMyOpenTotals`): add a
new total there, not as another read of every open case.
Step 2: the header's "As of 2 minutes ago · Refresh" (`ScreenAge`,
`src/lib/screen-age.ts`) notes when a screen's data arrived through `fetch`
(GET with `rsc`, or a server action): re-check after a Next upgrade.
Its noting is silent: do not redraw anything at the moment a request is
answered (a first version did, and saved screens again kept old figures in
the screen tests).

Plan 061 (owner's batch of 2026-12-13, `docs/plans/061-finish-and-lighten.md`):
step 1, `pnpm e2e` builds the tool and starts it with `.env.local` forced
(DECISIONS 0073): it takes a build first, and never runs on `pnpm dev`.
Step 2 (0064, DECISIONS 0074): Due actions is sorted and counted in the
database (`due_actions`, `getDueActions`); a rule changes there AND in
`checks.ts` AND in `due_actions.test.sql`. Its newsletters come after the
screen (`dueNewsletters`, `late-newsletters.tsx`): do not read
`listNewsletterStatus` in that page again.
Step 3 (0065): "Download a full copy" notes its day in the setting
`full_copy_last` (`noteFullCopy`); Data feeds shows it and the admin's Due
actions reminds after 7 days (`full-copy.ts`). A reminder only: no scheduled
backup is to be added (template rule).
Step 4 (0066, DECISIONS 0075): the case page reads `case_page` once
(`getCasePage`, `src/features/cases/case-page.ts`): a new read that needs only
the case's id goes into that function, not beside it; a filter or order
changed in a separate read (`listAssignments`, `listCaseRequests`, …) changes
there too (`case_page.test.sql`).
Step 5 (0067): the cases list's frame (scope, zones' teams, PM and contractor
filters, assignable PMs, legacy dates) is one read: `cases_list_frame`,
`getCasesListFrame` in `src/features/cases/list-frame.ts`. A new choice list
for the cases list goes into it, not into the page's `Promise.all`.

Plan 062 (owner's batch of 2026-12-13, `docs/plans/062-owner-batch-of-13-december.md`,
one pull request per step). Step 1 (0068, DECISIONS 0076): a case with no paid
date takes its invoice date and a case with no zone its sector, by the trigger
`cases_fill_from_invoice` (runs before `cases_stream_default`: triggers run in
name order; it fires only on the columns in its `update of` list).
`pnpm load-sheet-update` fills the client's name / email where a case has none.
Step 2 (0069, DECISIONS 0077): the Client emails tab shows the email's text
(`preview` in `email-panel.tsx`, from the same `renderBody` as the draft) and
the greeting's title / name; `setClientEmail` → `set_case_client_email` (admin
or `holds_case`; on the unit when it is in Units, never emptied by a PM).
Step 3 (0070, DECISIONS 0078): `my_team_ids()`; `my_case_ids()` and
`holds_case()` include the running cases nobody holds in my team's zones, for
every PM of the team. `holds_case` is no longer "is assigned": ask
`assignments` when that is meant. Assigning: leader and admin, as before.
Step 4 (0071): a new `cases.hold_reason` written by a signed-in person also
puts a dated line on top of `cases.notes` (trigger `cases_hold_reason_to_notes`).
Step 5 (0072): the same trigger gives a case with no client name the one name
the unit's other cases carry (not historic; a client set on Units still wins).
Plan 063 (0073): the same trigger gives a case with no sector and no other
case of its unit the zone its neighbours carry (same leading letters of the
unit code, 10+ cases, 95% agree). The Invoice Summary has no Sector column.
Plan 064 (`docs/plans/064-before-delivery-page-and-handover-page.md`, one pull
request per step). Step 1 (0074, DECISIONS 0079): a Before Delivery newsletter
is the After Delivery page with its own items, all in
`src/lib/newsletter/before-delivery.ts`; `left-column.tsx` and `pptx.ts` both
branch on `isMonthlyPage(view)`: change the two together. A frozen newsletter
without `beforeDelivery.monthly` keeps the earlier page. Its Planned Finish card is the unit's delivery date
(`monthlyFinishDate`), and the progress figure sits under the clock (`monthlyLeftBoxes`: `figureTop`).
Step 2: `newsletterDue(lastSent, today, monthly)`; `isMonthlyNewsletter(delivery)`
is the one place that says which units are monthly (Before Delivery).
Step 3 (DECISIONS 0080): the handover page (`handover-page.ts`, `handover-page.tsx`
in client-emails) is drawn in the browser only after the PM ticks it, and is
not stored; `buildEml` in `render.ts` takes `picture` and `attachments`.
Step 4: the page starts with the unit's chosen newsletter photos
(`listUnitNewsletterPhotos`, read only while a handover email is due).
Plan 065: a third click on a cases-list heading is `dir=blank` (blanks on top,
then A to Z): `listCases` orders with nulls first; `SortHead` shows "empty first".
Plan 066 (0075): the cases list is filtered by project = the zone (`zone=`,
capitals not minded, `none` = no zone); the choices come in `cases_list_frame`.
Plan 067 (0076, DECISIONS 0081): `stream_by_dates` gives After Delivery for a
handed-over unit with no dates; `month_extra_progress` (+ `_saved`) lists a
case with no stream too: never filter Targets progress on `stream is not null`.
Plan 068 step 1 (0077, DECISIONS 0082): `month_poc_start` keeps each case's
progress on the 1st (taken by `case_figures_run`); read a month's start with
`month_start_poc`, never `poc_before` alone; `record_poc` lets a PM lower a
figure with a reason down to it; the Targets gap = requirement − achieved.
Step 2 (0078, DECISIONS 0083): below the month's start, `record_poc` refuses
with `detail = below_month_start` and the box offers `requestLowerPoc` →
`request_lower_poc` (`case_requests.kind = lower_progress`, `new_poc`);
`decide_case_request` records it on approval. A new request kind goes in the
kind check, `KIND_LABELS`, `describe` (case-requests-card) and the Requests page.
Plan 070: the progress box of the cases list is the column `entry`
(`placeEntry`, `splitForWork` in `columns.ts`): only for those who record
progress, last unless moved, never first or hidden. The headings, the totals
row and `CaseRow` must split the columns the same way.
Plan 071: the Columns menu keeps ticks and arrows as a draft and saves once
when it closes (`closed` in `column-chooser.tsx`); Standard view saves at once.
Plan 072: `PocInput` saves on Enter and on leaving the box (`onLeave`: quiet
when the figure is not ready). A new reason not to save goes there too.
Plan 073: a cases-list heading whose first click sorts largest / latest first
is named in `LARGEST_FIRST` (cases page): Delayed days, Invoice paid on.
Plan 074 (0079): Contractor targets → "Contractor review sheet": `contractor_review_sheet()`
hands every agreement line as one JSON value (`review-sheet.ts` names the
columns in the same order: change the two together).
Plan 075 (0080, DECISIONS 0084): Contractor targets → "Review contractor invoices"
(admin only, `/contractor-targets/invoices`, slice `contractor-invoices`): the
Red Sea files are read in the browser (`parse.ts`, layouts by headings), one
read `contractor_invoice_lines(month, keys)` hands the agreements as arrays
(`ToolLine` in `match.ts` names them in the same order: change the two
together); revenue = invoice x agreement / dry cost x PM progress. No table.
Plan 076: the handover page's width in the email is the newsletter's own setting
(`mail_settings.image_width_px`, read on the case page only while a handover is due).
Plan 077: the review lists a row per agreement (`extra` = a later agreement of the
same serial: counted once in `summarize`); `sheet.ts` names its percent / money
columns by position: a new column there moves them.
Plan 078: what-if on the review: `Approved` (line → total) lives in the screen's
state only; `approvedFigures` / `whatIfTotals` in `match.ts`; the download writes
formulas (`fileGrid`: column letters are fixed to the headings' order).
Plan 079 (0081, DECISIONS 0085): Save for the month keeps the approved invoices in
`contractor_invoices` (admin only; one row per month + system + contractor, the
lines worth listing with `approved`); saved a file per request (`filesToKeep`);
Open reads the tool again (`approvedOfKept` re-keys the lines). In the full copy since 0083
(`admin_backup_csv_raw`: sheets Saved invoices / Saved invoice lines; a new table for the copy goes there, in the
route's `FULL_COPY` and in `FULL_COPY_TABLES`).
Plan 080: the header's bell (`NewCasesBell`, `listNewCases`, `new-cases.ts`): the works
cases added in 14 days, handed from the layout as a promise like the menu's numbers
(no Suspense, no server action: an action would reset "As of"); seen = localStorage.
Plan 081 step 1 (phone frame): `MobileNav` = first 4 menu entries + More (sheet); a row
of choices / page actions carries `slide-row` (globals.css: one sliding line under md);
`src/app/manifest.ts` + `viewport` (home-screen app; the manifest is in `PUBLIC_PATHS`).
Step 2: `<ScrollTable cards>` draws its rows as cards under md (`.phone-cards`, CSS only):
a new cell of `CaseRow` needs a `data-label` (its heading on the card; `data-wide` = full width).
Step 3: every other list is cards too: a plain table goes inside `PhoneCards` (`@/components/phone-cards`), a
`ScrollTable` takes `cards`; a cell with no `data-label` takes its column's heading in the browser (`useCardLabels`).
A new list gets one of the two; its first column is the card's title.
The case page's tabs are `SlideNav` (`@/components/slide-nav`): one sliding line under md, the open tab slid into view.
Plan 082: one handover email for several quotations of a unit was already there
(`listHandoverCompanions`: handover due on the same unit); the panel now names it and
lists the unit's running quotations (`notYet`, from `unitCases`) that can follow at 100%.
Plan 083 (0082, DECISIONS 0086): trigger `cases_fee_from_scope` (before update of
`scope_of_work`, signed-in only, no progress recorded): a scope that is a fee by name
(`fee_type_of_scope`: a new fee scope goes there) sets category / fee type / status to fees.
Plan 084: the bell's number is also put on the installed app's icon (`showOnIcon` in
`new-cases-bell.tsx`: `navigator.setAppBadge`); no service worker, no push: it moves while the tool is open.
Plan 085 (0084, DECISIONS 0087): the admin's weekly update on Due actions (`WeeklyUpdate`, `weekly.ts` in imports,
`weekly_update_status()`): a new weekly file goes in `WEEKLY_FILES` and in that function. The Inventory sheet is a
fourth unit source (`parseInventory`): it adds units and fills empty values only (`unit_import_diff`).
0085 (DECISIONS 0088): `bd_status` answers Behind for a running Before Delivery case past its window's end.
0086 (DECISIONS 0089): `cases.contract_finish_set` (admin, the case page's Contract finish box) replaces the worked-out
contract finish in `case_overview`; a Before Delivery window is measured to it. A new hand-typed case field goes in
`admin_update_case_field`, `change_is_revertable`, `ADMIN_FIELDS` and the activity labels.

Plan 086 step 1 (DECISIONS 0090): on a first load `PageFrame` draws only the skeleton on the server and the page in the
browser; "/" is redirected in the middleware. A screen under `(app)` answers 200 even when its page redirects or is not found.
Step 2: `listMonthTargets` reads `TARGET_COLUMNS`, not `*`: a new value shown on Targets goes there. Compare two built
copies side by side when measuring a few ms (plan 086): one copy measured twice differs by 10 ms.
Plan 087: a Marina statement's line value is the one with its tax where the file has that column (`withTax` in
`parse.ts`): the review's invoice total must equal the total at the bottom of the contractor's file.
Plan 088: the cases list's Status / Schedule / Project / Contractor / PM filters are tick lists (`PickFilter` in
`@/components/pick-filter`); the address carries `a|b` or `!a|b` (`@/lib/picks`, `none` = empty). A new filter of that kind: `pickOf` in `schema.ts`, a
condition in `listCases` (`pickCondition`), a `PickFilter` in `case-filters.tsx`.
Plan 089: `CasesGrowth`'s `key` is the filters and the sort only; a list drawn again longer drops its added rows in
place. A `key` that changes with the rows puts the person back at the top of the list after every refresh.
Plan 090 (0087): the same tick lists on Targets / Contractor targets (`TargetFilters`, lines filtered with
`pickAllows`) and on Due actions, where the database takes the pick (`pick_allows` in `due_actions`).
Plan 091 (DECISIONS 0091): a PM's / team leader's Targets leaves out the lines of cases with no PM (`hasPm`, on the
page, not in the read rules); the admin keeps them.
Plan 092: Targets has an Overall card (`overall`, `data-overall`) = the totals row (`sums`); hidden when a stream is chosen.
Plan 093: the cases Export has no ceiling: the browser asks `exportCases` part after part (`EXPORT_PART`, `offset`).
Do not read a whole long list in one request.
Plan 094: `actual_finish` is a choosable cases column / Export column / case page card (set by `record_poc` at 100%).
Plan 095: two files of one contractor and system are kept as one invoice (`filesToKeep` joins them; `sameLineTwice`
refuses a serial listed in both). The table stays one row per month + system + contractor.
