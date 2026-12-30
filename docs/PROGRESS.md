# PROGRESS.md — session log

> Append one short entry per working session: date, what changed (business
> terms), what's next. This is how a new session (or a new person) catches up.

## 2026-11-11 — scaffolded

Project created from internal-tool-template. Next: /kickoff (just describe
the tool — the interview comes first).

## 2026-11-11 — version 1 built (core register)

Built from the written brief (now `docs/SPEC.md`), without the interview.

**What exists**

- The register: 12,160 cases across the two finance systems, each with a
  prefixed reference; fees as their own category with a type; historic cases
  closed and read-only.
- Agreements, units, the project-manager list (separate from logins),
  assignments with handover history, weekly progress with full history,
  import batches, a change history for every manual change.
- Screens: My cases, All cases, case page, Import, Import history,
  Assignments (queue + bulk handover), Project managers, Units, unit page,
  Users.
- Import of the three iGouna reports by upload, with a preview and a check
  that the file belongs to the chosen finance system.
- One-time data load (`pnpm load-data`) from `brief/data`.

**How it was checked**

- `pnpm lint`, `pnpm typecheck`, `pnpm test` (45 unit tests) and `pnpm build`
  pass. `pnpm migration-lint` passes.
- All eight migrations applied to a plain PostgreSQL 16 with a small stand-in
  for Supabase's `auth` schema and roles. The six data files loaded with the
  expected counts. `supabase/tests/register_rules.test.sql` passes: 50 checks
  covering every row of the role table, as admin, PM and viewer.
- The real Gouna Services report (10,300 rows) was run through the import
  rules twice: 0 added, 0 rejected, and the second run changed nothing.

**NOT checked — do this first on a machine with Docker**

The build machine could not download the Supabase images, so the app has
never been run against a real Supabase: no sign-in, no screen has been opened
in a browser, and the PostgREST queries have only been type-checked.

1. `pnpm exec supabase start`, `pnpm db:reset`, `pnpm db:types:local`
   (confirm `git diff` on `database.types.ts` is empty or trivial).
2. `pnpm verify`, then
   `psql "$(pnpm exec supabase status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -v ON_ERROR_STOP=1 -f supabase/tests/register_rules.test.sql`
   — note it expects the real data to be loaded (two checks count > 12,000 cases).
3. `pnpm dev`, sign in as `admin@dev.local`, `pm@dev.local` and
   `member@dev.local` (password `devpassword123`) and walk every screen.
4. Fix what that finds before `/go-live`.

**Next:** the first-run check above; then `brief/ROADMAP.md` item 1.

## 2026-11-11 — first run on the home PC

The NOT-checked list above is now done, against a real local Supabase with
the real data loaded.

**What was checked**

- Database reset from the eight migrations; types regenerated (formatting
  only — the code compiled against them unchanged); `pnpm verify` green;
  `pnpm migration-lint` green; `pnpm e2e` 4/4.
- `register_rules.test.sql`: 50/50 against the loaded data.
- In the browser, as admin: every screen opens; set a new invoice's stream,
  assigned it, bulk-assigned two cases, bulk handover (former PM kept as
  "previous"); imported an Invoice Summary file (1 added, 1 changed), then the
  same file again (0 changed); import history shows both.
- As PM: sees only their own cases; recorded 30%; 20% afterwards was refused
  ("Progress cannot go down"); every admin screen redirects; another PM's case
  is "not found"; margin and dry cost are not in the page at all.
- As viewer: reads all cases and units; no edit forms; no margin or dry cost;
  admin screens redirect.

**What was fixed**

- Local ports moved to 5542x so this stack runs beside the newsletter tool's.
- The rules test reused the seed's ids and failed on a seeded database; it now
  has its own.
- Ticking several cases in the assignment queue quickly could drop a tick.
- Browser tab title said "Internal Tool".
- The e2e test expected a viewer to land on "/", but "/" sends them to /cases.

**Data to look at:** about 170 units have number-only codes ("0", "1",
"1002"…) under project "Others"; they come from the source files.

**Next:** START-HERE step 4 (fill the PM columns), then GitHub and /go-live.

## 2026-11-11 — live

- Code in the private repo Alkuptan/tool-extra-works-hub.
- Cloud Supabase project `tool-extra-works-hub` (Town Team's Org, eu-central-1):
  migrations pushed, the six data files loaded (12,160 cases, 15,785
  agreements, 5,919 units — exact), `register_rules.test.sql` 50/50 against it.
- Auth: site URL and redirect list point at the live address; public sign-up
  refused (`signup_disabled`) while password sign-in stays on.
- Admin: pmoteam@elgouna.com ("PMO Team").
- Deployed by GitHub Actions (DECISIONS 0010) to
  https://tool-extra-works-hub.pmoteam.workers.dev — `/login` answers 200.

**Next:** the owner sets their password and walks the live app; then invite the
PMs and link each login to their PM record.

## 2026-11-11 — schedule fields (roadmap item 1)

- Every case now shows its schedule, worked out each day: planned start and
  finish, contract finish, Max Planned / Max Contractual, today's targets,
  delayed days, the two schedule indexes, open agreement days, project weight
  and who owes updates and photos. Admins can set a planned start or finish by
  hand (with a note); the 85 dates typed in the AD workbook were carried over.
- Holidays screen (admin edits, viewers read), pre-filled with the workbook's
  19 dates for 2026.
- All cases: columns for schedule, delayed days, Max Planned, Max Contractual;
  sort by clicking those headings, status or invoice date; filter by invoice
  date range and schedule.
- Checked: `pnpm verify` (52 tests), migration-lint, `schedule.test.sql` 25/25,
  `register_rules.test.sql` 50/50; compared with the AD workbook on its save
  date (schedule index 98% equal, differences explained in plan 002); every
  new screen exercised in the browser as admin, PM and viewer.
- Found and fixed on the way: a PM's My cases timed out after the change; the
  view now computes per case and the access check runs once per query
  (DECISIONS 0011).

**Live** the same day: 0009 pushed, the 85 typed dates loaded (no other rows
added), both SQL test files pass against the cloud (75/75), deploy run green.

**Next:** roadmap item 2, date change requests.

## 2026-11-11 — finish-date requests and holds (roadmap item 2)

- PMs ask for a new finish date (planned / contractual / both), a hold, or to
  resume; the admin approves or rejects with a note, on a new Requests screen
  (waiting count in the menu) or on the case. Admins can also change a finish,
  hold or resume directly. Approved dates move the schedule at once.
- Holds: the admin chooses which finish dates a hold moves; on resume they move
  forward by the days held. The case shows days on the current hold and in
  total. The status box no longer moves cases into or out of Hold.
- All cases: fixed column widths, long text cut with the full text on hover,
  the case column pinned while scrolling sideways.
- Checked: `pnpm verify` (60 tests), migration-lint, `requests.test.sql` 30/30,
  `schedule.test.sql` 25/25, `register_rules.test.sql` 50/50, e2e 4/4; the
  full flow in the browser as PM and admin (ask, approve with a switched
  finish, hold, resume).

**Live** the same day: 0010 pushed, all three SQL test files pass against the
cloud (105/105), deploy run green.

**Next:** roadmap item 3, Before Delivery status.

## 2026-11-11 — Before Delivery status (roadmap item 3)

- Every Before Delivery works case shows a status (Not due / On track / Ahead
  / Behind / At risk for handover / Completed), its target for today, its
  product group and window. All cases shows it in the Schedule column, so
  filters and sorting cover both streams. Admins can change a case's group.
- Checked: `bd_status.test.sql` 21/21, the other SQL files 105/105,
  `pnpm verify` 60 tests, the browser as admin. Data notes in plan 004.

**Live** the same day: 0011 pushed, all four SQL test files pass against the
cloud (126/126), deploy run green.

**Next:** roadmap item 4, finance deferred and comparison.

## 2026-11-12 — finance deferred and comparison (roadmap item 4)

- Admins upload finance's two monthly workbooks on a new Finance screen; the
  tool compares what finance still defers with what the PMs' progress implies,
  per case and in total, with four ready lists. A switch lets viewers see it;
  PMs never do. Case pages show a Finance block to those allowed.
- Checked: the real 1 Nov GS and 31 Oct RE files reproduce finance's totals;
  `finance.test.sql` 17/17 and 126/126 earlier; 67 unit tests; e2e; build;
  browser as admin and viewer (switch on and off).

**Live** the same day: 0012 pushed, all five SQL test files pass against the
cloud (143/143), deploy run green. The owner uploads the two files live.

**Next:** roadmap item 5, monthly PM targets.

## 2026-11-12 — monthly PM targets (roadmap item 5)

- New Targets screen: the admin enters the month's requirement per stream
  (before VAT), generates targets (deadlines first, then raised nearest
  deadline first, gap shown), overrides cases with a note, and issues. PMs
  then see their own targets on My cases. Actual revenue from finance's files
  appears once two consecutive months are uploaded.
- Checked: `targets.test.sql` 21/21 and every other SQL file (164 in all),
  71 unit tests, e2e, build, the full flow in the browser as admin and PM.

**Live** the same day: 0013 pushed, all six SQL test files pass against the
cloud (164/164), deploy run green.

**Next:** roadmap item 6, management dashboard.

## 2026-11-12 — management dashboard (roadmap item 6)

- Dashboard with After / Before Delivery pages for admins and viewers: counts
  by status and schedule, invoice / agreement value, active work volume,
  breakdowns by zone, product, contractor and PM, and month-by-month sales,
  revenue, deferred, gross profit, updates sent, appreciations / escalations,
  studied vs paid. Filters by year, month, zone, product, contractor, PM.
- Monthly figures screen for the admin; Updates and feedback log on cases.
- History loaded from the current Planning Dashboard workbook (2023–2026).
- Checked: `dashboard.test.sql` 18/18 and 164 earlier; 78 unit tests; e2e;
  build; the browser as admin.

**Live** the same day: 0014 pushed, history loaded to the cloud (a second run
added nothing), all seven SQL test files pass against the cloud (182/182),
deploy run green.

**Next:** roadmap item 7, welcome and handover emails.

## 2026-11-12 — Welcome and handover emails (roadmap item 7, plan 008)

- A case completes when its handover email is marked sent (100% alone no
  longer does). The tool prepares each email as an Outlook draft from the PM's
  own mailbox, with the handover file attached; the PM sends it and marks it
  sent. Emails screen, templates screen, a count in the menu.
- Checked: `emails.test.sql` and the seven earlier SQL files (347 checks); 85
  unit tests; e2e; build; the browser as PM and admin.

**Live** the same day: 0015 pushed, all eight SQL test files pass against the
cloud (347/347), deploy run green. Welcome emails tracked from 2026-11-12;
nothing was due at go-live (every case at 100% was already Completed).

**Next:** roadmap item 8, unit source imports.

## 2026-11-12 — Unit source imports (roadmap item 8, plan 009)

- The admin updates the unit list by uploading All Sales, the Client
  Relations handovers file or Ready Units (Units → Update from source files):
  a preview of every change, then apply. Typed-by-hand values are kept,
  blanks never wipe, status is worked out as the planning workbook does.
- Checked: 9 SQL files (383 checks); 92 unit tests; e2e; build; the three
  real files in the browser against a local copy of the real data.
- **Live** 2026-11-12: migration 0016 pushed, all 9 SQL files pass against
  the cloud, deploy run 43172481895 succeeded, the upload page loads on the
  live site. The admin uploads the three files once to bring the live unit
  list up to date.

**Next:** roadmap item 9, newsletter module.

## 2026-11-12 — Unit newsletters (roadmap item 9, plan 010)

- Unit Newsletter Studio now lives in the hub (Newsletters): built from the
  hub's cases, units, PMs and POC, so the follow-up sheet upload is gone.
  Before Delivery units get the photos page with their Before Delivery dates
  and status. PMs work on their own units; viewers read and export. New
  Storage screen for admins.
- 324 units have a newsletter on the real data (146 After Delivery, 160
  Before Delivery, 18 both).
- Checked: 10 SQL files (247 checks); 440 unit tests; e2e; build; the flows
  in the browser as admin, PM and viewer.
- Not yet done: the trial and the real move of the old tool's data
  (`pnpm migrate-newsletters`), which needs read access to the old project.

## 2026-11-12 — Newsletters: data moved (trial), dated today; November targets

- The old newsletter tool's data moves with `pnpm migrate-newsletters`; trial
  on the local copy: 381 of 387 units, 789 of 806 quotations, 91 timelines,
  264 photos (94.8 MB), 13 cycles, designs, email settings, 10 PM Cc rules.
  Six units have codes that are in no unit list (JV-06 Joubal 1, Villa
  Mr.Nasef, MB19-A-101, FD09, JV 27(Joubal Lagoon), J2V-10A (Joubal Lagoon)).
- Cases now find their unit when the code differs only by punctuation
  (DECISIONS 0025): 11 more open cases on newsletters.
- Live newsletters are always dated today (DECISIONS 0024).
- November PM targets as sent loaded with `pnpm load-sent-targets` (local):
  286 cases, EGP 101.1M After Delivery and 98.0M Before Delivery before VAT.
- Contractor targets reviewed (four RSC files): 430 of 446 rows match an
  agreement by its serial and quotation. Proposal sent to the owner.
- **Live** 2026-11-12: migration 0017 pushed, all 10 SQL files pass against
  the cloud, deploy run 43184986768 succeeded. The old tool's data moved
  (381 units, 789 ticks, 91 timelines, 264 photos / 94.8 MB, 13 cycles); the
  six odd-code units stay as they are (owner's choice). November PM targets
  loaded as issued (286 cases). The old tool is left running.
- **Worker bundle is 3,024 KiB gzipped of the 3,072 KiB limit.** The next
  feature that adds server code may not fit; see PROJECT.md.

## 2026-11-12 — Contractor targets (plan 011)

- Contractor targets per agreement: progress from the contractors' invoices
  through a template (download, fill, upload), targets proposed from the PMs'
  targets, changed with a note, issued; views by contractor and site
  engineer with an Excel per engineer. November loaded as sent: 283 targets,
  EGP 88.9M (same as the four workbooks).
- Checked: 11 SQL files; unit tests; browser as admin.
- **Live** 2026-11-12: migration 0018 pushed, all 11 SQL files pass against
  the cloud, deploy run 43189162556 succeeded; November contractor targets
  loaded (283, EGP 88.9M). **Worker bundle now 3,058 of 3,072 KiB gzipped**:
  the next server-side addition will not fit without trimming.

## 2026-11-12 — Smaller Worker package (free plan kept)

- Browser-only libraries (spreadsheet, PDF, PowerPoint, page capture, zip)
  are no longer packed into the server: 3,058 → 2,399 KiB of 3,072 (Linux
  build). Nothing changes for users: newsletter JPG/PDF/PowerPoint exports,
  the contractor template and engineer Excel files checked in the browser.
- **Live** 2026-11-12: deploy run 43194129028, 2,399.5 KiB gzipped. Live PDF
  and PowerPoint export checked on Ancient Hill 73A.

## 2026-11-12 — Review fixes and speed (plan 012)

- Whole-tool review: one security fix (inactive or re-roled PM logins), nine
  business-rule fixes, and the cause of the slow and failing pages (the case
  view working out every case's schedule; big pages over the free plan's
  processing limit). Pages 3–10× faster locally; the two biggest pages 5–10×
  smaller.
- Checked: 12 SQL files after a rebuild from scratch; 446 unit tests; e2e.
- **Live** 2026-11-12: migration 0019 pushed, all 12 SQL files pass against
  the cloud, deploy run 43206858479 (2,400 KiB gzipped).

## 2026-11-12 — Data feeds for other teams (plan 013)

- Live links per team for Excel and Power BI (cases, PM and contractor
  targets, units, monthly figures), created and revoked on the Data feeds
  screen; a daily workbook for a shared folder (`pnpm export-feeds`).
- Checked: 12 rule checks; every row aligned; screen and export exercised.
- **Live** 2026-11-12: migrations 0020-0022 pushed, data_feeds.test.sql passes on the cloud, deploys 43209211779 / 43210235087 / 43211451624. Live check with a temporary link (removed): all tables 200, 5,046 cases aligned in 6-7 s, wrong key 404. No link exists yet; the daily file waits for its folder.

## 2026-11-12 — Download workbook now

- Data feeds screen: one button builds the workbook (every table, finance
  included) from the admin's own sign-in (`0023`, `/api/workbook/<table>`),
  the same file as the daily script (shared `workbook.ts`). Scheduling stays
  manual for now (owner).
- Checked: admin download (5,050 cases, 286 PM / 283 contractor targets,
  5,921 units), PM refused (403), signed out sent to login; feed tests.

## 2026-11-12 — Sign-in links for colleagues (fix)

- A colleague invited by email could not set a password, and Forgot password
  never reached them. The Users screen now gives the admin a one-time link to
  send (invite, and "New sign-in link" per user), with a Continue page so
  email scanners do not use it up; a used link explains itself on the login
  page.
- Checked: invite → Continue → set password → signed in → signed in again
  with the password; new link for an existing user; a link used twice is
  refused; a scanner fetch leaves the link usable. 446 unit tests, e2e.

## 2026-11-12 — Live: sign-in links and the workbook download

- Migration 0023 applied to the cloud; data feed checks (15) pass there.
- Deployed from GitHub Actions (bundle 2,442 of 3,072 KiB gzipped). Live
  site checked: the Continue page, the incomplete-link page, a bad link
  lands on the login page with its message, the workbook needs sign-in.

## 2026-11-15 — The deploy applies database changes

- The deploy workflow now pushes new migrations to the cloud database before
  replacing the live site, and stops if it cannot (DECISIONS 0035). Needs the
  `SUPABASE_DB_PASSWORD` repository secret.
- Checked: workflow file parses; the address-building lines run locally.
  First run on GitHub 2026-11-15 (run 43694555733): connected, "Remote
  database is up to date", deployed, login page 200.

## 2026-11-15 — Dashboard: what the management Power BI pages show (plan 014)

- Two more filters (status, unit search); tiles for units, average quotation
  value, overall success rate, newsletters sent; the year's sales, revenue,
  gross profit margin and unrecognised revenue against target and the year
  before; Contractor status (awarded = agreements worth at least 10% of the
  invoice value); Completed cases against schedule; the case table, 25 a
  page. No Destinations, no baselines, look unchanged (owner).
- Checked on a local copy of the live data: 15 new rule checks and the other
  298; 450 unit tests; browser as admin (both streams, both filters, paging,
  quote link), viewer (no finance tiles), PM (sent to My cases). Success rate
  40.14% and margin 51% equal the Power BI page.
- **Live** 2026-11-15 (deploy 43707052866, with plans 015 and 016).

## 2026-11-15 — All cases: standard view, own columns, buttons (plan 015)

- One column set under every filter (Unit, Stream, Quotation, Invoice paid
  on, Invoice amount, Scope, Status, PM, Contractor, Progress, Max
  contractual); each person can change their own columns; stream and status
  as buttons; works cases only, no finance system / category / record class
  filter; the PM filter lists PMs with open cases. The dashboard's success
  rate tile is removed.
- Checked: 457 unit tests; browser as admin (same columns under each filter,
  buttons, PM filter 90 cases all naming the PM, own view kept and reset),
  viewer, PM sent to My cases. No database change.
- **Live** 2026-11-15 (deploy 43707052866).

## 2026-11-15 — Case page, cases by hand, newsletters into updates (plan 016)

- An admin can add a case by hand and change both durations. The case page
  opens with glance cards (click to change, for an admin), the progress box,
  then tabs: Details, Client emails, Updates and newsletter, History. A
  newsletter marked sent is added to the unit's updates by itself. Status
  badges are coloured by schedule.
- Checked: 20 new rule checks and the other 313; 464 unit tests; browser as
  admin, viewer and PM.
- **Live** 2026-11-15: deploy 43707052866 applied migrations 0024 and 0025
  (bundle 2,462 of 3,072 KiB); live checks: dashboard figures as tested,
  the case table, adding a case refused for a non-admin, login page 200.

## 2026-11-15 — Bulk edit, My cases columns, scrolling list (plan 017)

- All cases has "Edit in bulk" for the admin: type into cells, tick rows and
  give them to a PM, add cases as rows, one Save with one note. My cases
  shows the standard columns with the own-columns choice. The list scrolls
  inside its own frame.
- The planning sheet's latest figures: `pnpm load-sheet-update` (report, then
  `--apply`). Applied to the live data 2026-11-15 after the owner imported
  the latest iGouna invoice and agreement reports: 168 changes; a second
  run found none.
- Checked: 21 new rule checks and the other 333; 471 unit tests; browser as
  admin, viewer and PM.
- **Live** 2026-11-15: deploy 43716275251 applied migration 0026 (bundle
  2,492 of 3,072 KiB).

## 2026-11-16 — Assign from anywhere; newsletter clean-up (plan 018)

- The PM of a case is changed, shared or removed from All cases, the case
  page's PM card and the bulk sheet; the Assignments page is gone. In the
  newsletters: four tabs instead of eight, two fixed patches, no pausing, no
  cycles to manage (the cycle is the day), a simpler photos box, panes that
  scroll on their own, and a Hold control a PM can use on their own cases.
- Checked: 19 new rule checks and the other 354; 475 unit tests; browser as
  admin, PM and viewer.
- Not done: the Before Delivery sheet (no file yet); OneDrive sign-in (dev
  team).

## 2026-11-16 — Teams and one CC rule; unit clients; storage reset (plan 019)

- Every email copies the PM's team leader and one list, set on Project
  managers. Client name and emails can be set per unit (by hand or from a
  template) and are used everywhere. Storage has a reset for old photos. The
  case page shows the target beside the progress. Monthly figures are entered
  on the Finance page.
- Checked: 22 new rule checks and the other 373; 486 unit tests; browser as
  admin and PM.
- Added the same day on the owner's answers: a "Target this month" card on
  the case page; studied / paid removed from the dashboard and the figures
  form. The five decisions of this round are confirmed.
- **Live** 2026-11-16 (plans 018 and 019): deploy 43846046504 applied
  migrations 0027 and 0028 (bundle 2,405 of 3,072 KiB); the teams, the CC
  list and the new functions checked on the live database.

## 2026-11-16 — Needs attention, Help, a full copy, automatic tests (plan 020)

- After a review of the live system: a Needs attention screen for every role,
  a Help guide per role, a "Download a full copy" button for the admin, and
  screen tests plus the database checks run by GitHub on every change.
- Checked: 405 database checks on a clean database; 496 unit tests; 14 screen
  tests.
- Not built: a scheduled backup (see plan 020).
- **Live** 2026-11-16: deploy 43904626272 applied migration 0029 (bundle
  2,426 of 3,072 KiB).

## 2026-11-16 — Activity log, revert one change, settings history (plan 021)

- An admin screen with everything recorded, newest first, with filters; a
  Revert button on field changes (there and on a case's History tab) that puts
  the old value back only if nothing changed the field since; the settings
  now keep their old values (DECISIONS 0041).
- Fixed on the way: changing a unit's field by hand from the unit page failed
  every time since it was built; it works now.
- Checked: 439 database checks; 506 unit tests; 15 screen tests.
- **Live** 2026-11-17: deploy 44050890178 applied migration 0030 (bundle
  2,462 of 3,072 KiB).

## 2026-11-17 — Due actions hub, newsletter-only hold, achieved and target columns (plan 022)

- Needs attention became Due actions: grouped by whose move it is, with the
  emails to send and the requests to decide; a PM sees theirs.
- A hold on the newsletter page marks the newsletter only (DECISIONS 0042).
- My cases: "Achieved this month" and a totals row. Targets and Contractor
  targets: PM and contractor filters, start / target / now / difference in %
  and EGP, totals under the headings (DECISIONS 0043).
- **Live** 2026-11-17: deploy 44139139097 applied migration 0031.

## 2026-12-02 — Final planning sheets applied; Progress filter on the newsletter Units list

- The sheet update reads the Before Delivery workbook too (migration 0032,
  live). Applied to live: AD 481 changes, BD 87 changes. 29 AD and 6 BD
  invoices are not in the register yet (need an iGouna import).
- Newsletter Units list: the "Only units at 0%" tick became a Progress
  filter: any, above 0%, at 0%. No database change.

## 2026-12-02 — Old planning sheets (plan 023)

- A rule and a script to fill the older Gouna Services cases from the AD
  2025, AD 2024 and March 2024 workbooks without overwriting anything and
  with progress dated in the past (DECISIONS 0044).
- Old, closed cases get a **Legacy** tag: seen as before, changed only by
  an admin; it follows two dates the admin moves on All cases (DECISIONS
  0045). Notes from every planning sheet are kept on their cases.
- **Live** 2026-12-02: deploy 46935310495 applied migration 0033; the three
  old workbooks and the notes of all five sheets were applied (10,672 legacy
  cases).

## 2026-12-03 — A PM sees their targets as a list (plan 024)

- Targets opens to PMs as "My targets" for their own cases; the list also
  shows the contractor's target and progress on each case. No database change.
- **Live** 2026-12-03: deploy 47109624669 (bundle 2,480 of 3,072 KiB).

## 2026-12-03 — Targets as Excel (plan 025)

- "Download Excel" on Targets: a PM's own list; for the admin a summary by
  PM, every case, and a sheet per PM. Made in the browser; no database change.

## 2026-12-04 — Updated sheets compared; PMs as in the sheet (plan 026)

- The updated AD sheet changed one case (11287); the BD sheet none. 37 AD and
  6 BD invoices are not in the register (need an iGouna import).
- A rule and a loader option to move open cases' PMs to what the sheet says.
- **Live** 2026-12-04: deploy 47377118074 applied migration 0034 (with the
  Targets Excel download). Applied on live: 78 open cases handed over where
  the sheet names one PM (69 of them to Clara Ayman). Where a cell names
  two people the first is the PM and the second the former PM (the owner):
  11 more cases handed over to the first name; 46 already matched.
- 11 more cases handed over where a cell names two people (the first is the
  PM); every open case's PM now matches the sheets.

## 2026-12-04 — No welcome email on a hand-over

- A welcome email is due only for a case's first PM (migration 0035): the 89
  hand-overs no longer show under "Welcome email to send".
- **Live** 2026-12-04: deploy 47384732282 applied migration 0035 (welcome
  emails due went from 71 to 11).

## 2026-12-04 — Client email from the case and newsletter pages (plan 027)

- An "Add client email" button for the admin on the case page and the unit's
  newsletter page; saves on the unit like the Units screen. No database change.

## 2026-12-04 — Newsletter: hold on the page, photos together, Tab for the name (plan 028)

- A newsletter on hold reads ON HOLD on the page the client gets; several
  photos can be removed in one step; Tab takes the greyed-out client name.
- Also: the preview fits its zone with zoom; the PM is copied when the admin
  prepares an email; cases on hold show on the newsletter page; "Add a hold"
  in the time schedule moves later activities; concern points are capitalised;
  the site photos folder folds away.
- **Live** 2026-12-04: deploy 47395391501 (plans 027 and 028).

## 2026-12-04 — The newsletter controls pane, tidied (plan 029)

- Folding sections with a status line, quick jumps, tidy photo tiles and a
  separate "Remove several" mode; the pane no longer scrolls sideways.
- A hold splits the activity it cuts through and restarts mobilization;
  client names separate on ; , / \ or a spaced dash.

## 2026-12-04 — Timeline templates and one photo (plan 030)

- Templates tab: eleven timeline templates by kind of work, with total
  durations to choose from; building works in full build and core and shell
  only. "Use a template" in a quotation's schedule fills the bars. The admin
  changes templates; everyone uses them. Migration 0036.
- A single photo fills the photo area, full width under a time schedule.
- Layout: "Photos only" can be chosen when a timeline is built; the timeline
  is kept and comes back on switching.
- **Live** 2026-12-04: deploy 47408461503 (plans 029 and 030, migration 0036).

## 2026-12-04 — Template durations, handing over, photos side by side (plan 031)

- A template's duration is the contractual one: mobilization is the days
  before the start. Handing Over closes every schedule (7 days, 14 from 150).
- Two photos without a timeline can sit side by side. A newsletter comes off
  hold from the Units list. Migration 0037.
- **Live** 2026-12-05: deploy 47613773323 (plan 031, migration 0037).

## 2026-12-06 — Sequence of works, targets by planned finish (plan 032)

- An admin links two cases of a unit as a sequence of works (four kinds, a
  gap in days): the second case's planned dates follow the first one's
  planned dates by themselves, with no mobilization added.
- Before Delivery targets are measured to the planned finish as revised, not
  the contractual delivery date. Targets has an After / Before Delivery
  filter and marks late deadlines. Migration 0038.

## 2026-12-06 — Unit dates sheet, legacy units (plan 033)

- Units → Unit dates sheet: download every unit's delivery, readiness and
  handover date, change it in Excel, upload with a preview. A unit with cases
  left out of the sheet becomes a legacy unit (already delivered).
- A case with no After / Before Delivery takes it from the dates; cases that
  have it are left alone. Migration 0039.
- **Live** 2026-12-06: deploy 47648330513 (plans 032 and 033, migrations 0038 and 0039).

## 2026-12-06 — Newsletters on Emails, bi-weekly (plan 034)

- Emails (Due / Sent) lists each unit's newsletter with the welcome and
  handover emails; the list is searched by typing and sorted by its headings.
- A newsletter is due 14 days after the last one sent; the Units list shows
  "due now" or the next date.
- **Live** 2026-12-06: deploy 47653026875 (plan 034).
- The number beside Emails in the menu adds the newsletters due.
- Plan 035 (2026-12-06): PMs get All cases over their own cases with every
  filter; the list grows on scroll; Due actions rows open where the action is
  done; Before Delivery cases owe no welcome email and are not asked a planned
  duration or paid date; sign-in links survive mail scanners. Planning sheets
  of 2026-12-06 loaded (AD: 3 changes; BD: none; 40 invoices not in the register).
- 2026-12-06 — Newsletter pages no longer time out for the admin and PMs with many cases (0043: the list's main read finds each case's unit once instead of testing every unit).
- 2026-12-06 — Speed step 1 (plan 036): the server runs near the database, a screen appears the moment a link is pressed, menu numbers arrive after the page.
- 2026-12-07 — Speed step 2 (plan 037): the case page and a unit's newsletter page ask for everything together instead of in a chain (9 and 5 waits down to 1).
- 2026-12-07 — Plan 038: a PM puts their own case on hold / takes it off with no approval (both finish dates move); team leaders read their team's cases, targets, newsletters and due actions; the hold card no longer hides on a case never held.
- 2026-12-07 — Plan 039: a PM has one cases page (My cases: the full list with filters plus the progress box, targets and totals; opens on open cases); a team leader can act on the team's cases (progress, hold, finish-date request, emails, newsletter), recorded under their own name.
- 2026-12-07 — Plan 040: targets start from the progress before the 1st; Before Delivery rules by scope (built area once started; pools / landscape in the six months before delivery); admin can hold a case's target and reset / recalculate for all or chosen PMs, also after issue until the month ends; Targets has filters on top, cards with achieved, and counts progress on cases with no target.
- 2026-12-07 — Targets (0047): a stream's targets add up to its requirement (brought down in proportion when the dates give more); no target for a case with no PM; the RE team's Before Delivery cases only once they have progress, to the delivery date; a built-area case at 0% gets nothing even when late.
- 2026-12-07 — Targets (0048): a shortfall against the requirement is spread over every started case in proportion to its date-based share, none past 100%, instead of filling the late and nearest cases first.
- 2026-12-07 — Plan 041: the case page opens on Status and schedule (status and notes beside finish date and hold, then the dates), the case's own figures and agreements move to Details and money, Record progress is one line; saving 100% completes the case with today as its actual finish, the handover email stays due.
- 2026-12-07 — Targets: the month band and the stream figures are compact so the list starts higher; on the case page the PM changes the status from the Status card (same choices as the status box).
- 2026-12-07 — Plan 042 (speed): one case is read in a quarter of the time (0050), the case page asks for the case and its tab together, a screen opened in the last 30 seconds comes back at once.
- 2026-12-07 — Plan 043 (speed): the cases list opens with 25 rows and shows them first; a PM's totals and emails box arrive after; the month's achieved and target totals are read the lean way.
- 2026-12-08 — Plan 044: Not started / In progress / Completed follow the progress for everyone (0051); the Status card puts a case on hold or takes it off (PM and admin; the admin also Cancelled / VOID); status, notes, hold and finish date are one box on the case page.
- 2026-12-08 — Fix: the Details and money tab on the case page opens again (since plan 041 its link pointed at the first tab). Due actions: a Newsletter to send card lists the units whose newsletter is due; a row opens the unit's newsletter page.
- 2026-12-09 — Plan 045: the cases list as the meeting list: Schedule buttons (Behind or delayed, Behind, Delayed…), a contractor filter, a Latest note column where a note is added without opening the case (dated, named, in the change history), the progress box for the admin too, and Export of the filtered cases to Excel with chosen columns (0052).
- 2026-12-09 — Plan 046 (speed): a schedule filter on the cases list looks at the running cases only, the same rows in about a third of the time.
- 2026-12-09 — Plan 047 (many people at once): links no longer fetch pages in advance (one request a screen instead of 68–98); a busy database shows "busy, trying again" instead of the login page or a crash page.
- 2026-12-09 — Plan 048 (speed): "Show more" on the cases list reads the next 50 rows only and adds them under the ones on screen, instead of reading the whole longer list again at every step.
- 2026-12-09 — Plan 049 (batch step 1 of 5): an Enlarge button lays the cases list over the whole screen with the same boxes to type in; Behind schedule and Delayed are separate buttons only; "No PM" lists the running cases nobody holds (it listed the old finished ones too and timed out).
- 2026-12-09 — Plan 049 step 2: every list sorts by any column: all columns of the cases list (in the database), and a click on a heading on every other list (22 tables), blanks at the bottom.
- 2026-12-09 — Plan 049 step 3: contractual durations in bulk (admin): days for the ticked rows of Edit in bulk, or a pasted list of quotation numbers with their days, checked before it is applied, under one note.
- 2026-12-09 — Plan 049 step 4 (0053): External furniture cases are out of Targets: no target, not counted in the totals or the achieved figures; from the next time a month is generated or reset.
- 2026-12-09 — Plan 049 step 5 (0054): a team for each zone (Project managers → Zones); a running case with no PM shows its zone's team and the team leader gives it to one of their PMs; team leaders assign, share, reassign and unassign inside their team; a new invoice on a unit with a running case goes to that case's PMs when the import finishes.
- 2026-12-10 — Plan 050: a case page shows the unit's other cases to step between; the cases list opens as it was left (filters, sort, length) from "Back to the list" and from the menu, with "Clear every filter"; the Targets list has Enlarge.
- 2026-12-10 — Plan 051: a Contractual days column on the cases list, shown or hidden from Columns; the admin types the days in the row, PMs and viewers read them.
- 2026-12-10 — Plan 053 (0055): the Dashboard reads only what it shows (it failed on the live site for the admin alone after the ten-people test); same figures, about five times less database work.
- 2026-12-10 — Plan 052: the Targets list and its Excel name a case by its quotation number (GS-quotation) instead of its invoice; a case with no quotation keeps the invoice reference.
- 2026-12-10 — Plan 054 step 1 (0056): a saved copy of each case's worked-out figures, kept right by marking on every change and a job every 10 minutes (every case after midnight), checked hourly against the calculation; the admin's card on the Activity log. No screen reads it yet.
- 2026-12-10 — Plan 054 step 2 (0057): All cases / My cases read the saved figures (rows, counts, filters, sort, totals, export) after settling the person's waiting cases; the same rows as the calculation, 6 to 75 times less database time on the test copy.
- 2026-12-10 — Plan 054 step 3: Due actions, the admin's Requests queue and a unit's list of cases read the saved figures (same rows as the calculation for a PM and the admin); Emails and the month totals do not use the calculation and stay as they are.
- 2026-12-11 — Plan 054 step 4 (0058): the Newsletters list, a unit's newsletter page and the newsletters part of Due actions read the saved figures (same rows as the calculation for a PM, the admin and a viewer; 3 to 4 times less database time on the test copy).
- 2026-12-11 — 0059: the Newsletters screen's own tables (unit settings, photos, sent records) ask who may read a unit once per read instead of once per row; same people read the same rows (compared for a PM, another PM, a team leader, a viewer, the admin); 2.8 s to 12 ms on the test copy for a PM with 600 cases.
- 2026-12-11 — Plan 054 step 5 (0060): the Dashboard reads the saved figures through twins of its two functions made from the originals' text; identical figures on nine filter sets for the admin, a viewer and a PM, about ten times less database time on the test copy. Targets, Contractor targets and the Data feeds are left as they are (they do not use the calculation / have no signed-in reader).
- 2026-12-11 — Plan 054 step 5b: the case page reads the saved figures (the case, the unit's cases, the sequence links) and takes its month target from the two targets tables; its database time on the test copy fell from about 420 ms to about 90 ms; a PM's saved progress shows at once. Ten-people test repeated before it: 57 of 120 screens worked (6 of 55 the first time).
- 2026-12-11 — Plan 054 step 5c (0061): Targets reads its list and the progress on cases with no target over the saved figures, and the quotation numbers for the current version of the month only; the screen's text is identical before and after for the admin, a PM and a viewer.
- 2026-12-11 — Ten-people test after plan 054: a screen takes 1.5 s, but 118 of 302 were refused by the hosting plan (Cloudflare error 1102: 10 ms of processing per request on the free plan). Plan 055 step 1: Targets draws its first 50 lines and adds the rest on scroll; totals, cards, filters, sorting and the download still cover every line; processing per open on the test copy 360 → 89 ms (PM), 479 → 112 ms (admin).
- 2026-12-11 — Plan 055 step 2: Due actions draws 50 cases of a list and adds the rest on scroll (it stopped at 200 before: every case is now reachable); text is compared with one comparer made once, for every sorted list. Same lines and links on all 45 lists for the admin, a PM and a viewer; processing per open on the test copy 222 → 118 ms (PM), 155 → 127 ms (admin).
- 2026-12-11 — Step test on the live tool, project managers only: three at a calm pace work (about six screens a minute), four meet busy screens, five are refused. Plan 056 (DECISIONS 0069): a progress figure saved from the cases list no longer draws the list again (processing per figure on the test copy 124 → 20 ms), the row shows it at once and the list follows once after a pause; a save with no answer is tried again by itself three times with the figure kept in the box, and is never recorded twice.
- 2026-12-12 — Plan 056 is live. Plan 057 (the owner's idea of turns, DECISIONS 0070): a screen the hosting plan refuses waits and is asked for again by itself up to five times, each person's waits spread at random, under a notice, in place of the host's error page; saves are never repeated this way.
- 2026-12-12 — Plan 057 is live. Plan 058 (DECISIONS 0071): a screen is now drawn again after a save on it, every time: the case page's Progress card followed 2 of 8 saves on a production-type build, 8 of 8 now; the cases list catches up after its pause 12 of 12. The cause was the waiting boundary around the page (the loading skeleton of plan 036), the menu's and the PM totals'; the skeleton is now shown by the link at the press.
- 2026-12-12 — Plan 058 is live. Step test on the live tool: four project managers at a calm pace with no failed screen (three before), five still meet refusals (6 of 38 screens, 14 of 41 before). Plan 059 (DECISIONS 0072): a screen opened in the last three minutes comes back from the browser without being asked for (30 seconds before); one's own save still clears it; another person's change can take up to three minutes to show, or a reload.
- 2026-12-12 — Plan 059 is live. Plan 060 step 1 (0062): a project manager's totals on the cases list (open cases, amount, target and achieved this month, not updated this week) are added up in the database in one read instead of from five to eight reads of every open case; the same figures; the list's processing 57 → 50 ms and its wait 162 → 130 ms on the test copy. No single heavy part is left in the list.
- 2026-12-12 — Plan 060 step 2: a screen more than a minute old says so at the top ("As of 2 minutes ago · Refresh"), whether it came back from the browser's kept copy or the tab was left open; Refresh asks for it again. In the browser only.
- 2026-12-12 — Plan 060 step 6: Contractor targets has Enlarge on its two tables (by contractor, and the opened site engineer's agreements), as Targets has.
- 2026-12-12 — Plan 060 step 3: the Progress box at the top of a case page shows the figure just saved from this browser by itself, as a list row does, whether or not the page's new drawing arrives; a figure saved in the list shows there too on a kept case page.
- 2026-12-12 — Plan 060 step 5: on a case that follows another, the Sequence of works line says in amber when a planned date was set by hand and so does not follow, naming the date; the admin's dialog says it before a link is saved. Wording only.
- 2026-12-12 — Plan 060 step 7 (0063): the Cases data feed reads each case's saved figures when they are today's and works the case out only when they wait; the same text on all twelve parts of the test copy, the download 3.6 s → 1.2 s of database time. Step 4 (Due actions counts in the database) is not built yet.
- 2026-12-13 — Plan 060 steps 1, 2, 3, 5, 6 and 7 are live (step 4 moved to plan 061). Plan 061 step 1 (DECISIONS 0073): the screen tests run on the built tool with the local database forced; 34 of 34 on four runs in a row, where half the check runs missed the day before.
- 2026-12-13 — Plan 061 step 2 (0064, DECISIONS 0074): Due actions is sorted and counted in the database in one read, and its "Newsletter to send" number and list arrive a moment after the screen. Same boxes and lists (208 comparisons for admin, PM and viewer, none different; 31 database checks); the screen's processing 55–66 ms → 26–28 ms.
- 2026-12-13 — Plan 061 step 3 (0065): "Download a full copy" notes its day and who; Data feeds shows the last one and says when a new one is due (7 days); the admin's Due actions reminds, with a link, until it is made. Nothing scheduled: a person still makes and files the copy.
- 2026-12-13 — Plan 061 step 4 (0066, DECISIONS 0075): a case page is read in one database call instead of 16 (22 for the admin). Same page (6,520 values compared for admin, PM and viewer, none different; 21 database checks); processing 36 → 19 ms for a PM, 45 → 30 ms for the admin.
- 2026-12-13 — Plan 061 step 5 (0067): the cases list reads its filters' choices, the person's scope, the zones' teams and the legacy dates in one read instead of six. Same list; processing 46 → 40 ms for a PM, 42 → 36 ms for the admin. Plan 061 is built (five pull requests, 75–79); none is live yet.
- 2026-12-13 — Plan 062 step 1 (0068, DECISIONS 0076): a case with no paid date takes its invoice date, a case with no zone its sector (else the unit's), and After / Before Delivery follows; the cases already in are filled once, each in the Activity log. The planning-sheet load takes the client's name and email where the case has none. 14 database checks.
- 2026-12-13 — Plan 062 step 2 (0069, DECISIONS 0077): the Client emails tab shows each email's text (hide / show), the title and name after "Dear" can be changed, and the PM of a case saves the client's email themselves (kept on the unit). 16 database checks; tried in a browser as a PM and a viewer.
- 2026-12-13 — Plan 062 step 3 (0070, DECISIONS 0078): every PM of a team reads and works on the running cases nobody holds in the team's zones; giving a case to someone stays with the team leader and the admin. 14 database checks.
- 2026-12-13 — Plan 062 step 4 (0071): a new or changed hold reason is also written as a dated line on top of the case's notes, so it shows as the latest note and stays after the case is resumed. 8 database checks.
- 2026-12-13 — Plan 062 steps 1–4 are live. On live: 11 client names filled from the planning sheet, 9 from the unit's other case. Step 5 (0072): a case with no client name takes the unit's other cases' name when they agree on one. 20 database checks in its file.
- 2026-12-13 — Plan 063 (0073): six open cases with no zone were set on live on the owner's word (the Invoice Summary has no Sector column). Standing rule: a case with no sector and no other case of its unit takes the zone its neighbouring units carry when they agree. 24 database checks in its file.
- 2026-12-13 — Plan 064 step 1 (0074, DECISIONS 0079): the Before Delivery newsletter is the After Delivery page with a time schedule, a Unit Handing Over line, the delivery date, the amount in dollars, EW Status, one Planned Finish card and a Monthly Newsletter footer; page and PowerPoint checked on the test copy. Zones of the last two open cases set on live on the owner's word.
- 2026-12-13 — Plan 064 step 2: a Before Delivery unit's newsletter is due a month after the last one sent (After Delivery stays 14 days), on the Newsletters list, Emails (Due) and Due actions.
- 2026-12-13 — Plan 064 step 3 (DECISIONS 0080): the handover email can carry a handover page (the newsletter's photo design, up to six photos from the PM's computer) as a picture in the body and a PDF; tried in a browser as a PM and a viewer.
- 2026-12-13 — Plan 064 step 4: the handover page starts with the photos chosen on the unit's newsletter; the PM can put photos from their computer in their place and go back.
- 2026-12-14 — Plan 065: a third click on a heading of the cases list puts the cases with nothing in that column on top ("empty first").
- 2026-12-15 — Plan 066 (0075): the cases list is filtered by project (the zone), with "No project"; the export follows it like every filter.
- 2026-12-17 — Plan 067 (0076, DECISIONS 0081): a case added during the month on a handed-over unit with no dates takes After Delivery, and progress on a case with no stream is counted on Targets (it was left out).
- 2026-12-20 — Plan 068 step 1 (0077, DECISIONS 0082): every case's progress on the 1st is kept as the month's start; a PM lowers a figure with a reason down to it; the Targets gap is the requirement minus achieved so far.
- 2026-12-20 — Plan 068 step 2 (0078, DECISIONS 0083): a figure below the month's start is sent from the progress box for the admin's approval on Requests; approving records it.
- 2026-12-20 — Plan 069: the Targets download has a sub-total per stream above the total, matching the two cards on the screen.
- 2026-12-20 — Plan 070: the box progress is typed in on the cases list is a column the Columns menu moves (PM and admin); it stays last until moved, cannot be hidden or put first.
- 2026-12-20 — Plan 071: the Columns menu on the cases list applies once when it closes, not at each tick or arrow.
- 2026-12-20 — Plan 072: a progress figure is saved by Enter and by leaving the box, not only by the Save button.
- 2026-12-21 — Plan 073: the first click on the Invoice paid on heading of the cases list sorts latest first.
- 2026-12-21 — Plan 074 (0079): Contractor targets has a "Contractor review sheet" download: a line per contractor agreement (quotation, contractor, serial, GS / OD) with the PM progress now, both streams.
- 2026-12-21 — Plan 075 (0080): the admin reviews the Red Sea contractors' invoice files on Contractor targets → Review contractor invoices: each line against the PM progress, with the revenue by the owner's rule (invoice x agreement / dry cost x PM progress) and an Excel download. Nothing is stored.
- 2026-12-21 — Plan 076: the handover page in the handover email is drawn as wide as the newsletter in its email (the newsletter's picture width setting, 1000 on live; it was fixed at 600).
- 2026-12-21 — Plan 077: Contractor invoices review: a row per agreement, the month's invoice value worked out from the contractor's before and total beside the claim, and the contractor-minus-PM difference in percent and EGP with the PM progress now.
- 2026-12-21 — Plan 078: Contractor invoices review has a what-if: an Approved total per line with live invoice value and revenue totals, "Approve at the PM progress", and an Excel download whose figures recalculate when the approved total is changed.
- 2026-12-21 — Plan 079 (0081): the admin saves a month's approved contractor invoices (lines + approved totals, one per contractor and system) and opens or removes a saved month on Contractor targets → Review contractor invoices.
- 2026-12-21 — Plan 080: a bell at the top right lists the cases added in the last two weeks (last 7 days / the 7 days before) in a small window, with a number for those added since the person last opened it.
- 2026-12-21 — Plan 081 step 1: the phone frame: bottom bar of four tabs + More (the whole menu as a sheet), safe areas, sliding rows of choices, no zoom on typing, and add-to-home-screen as an app.
- 2026-12-21 — Plan 081 step 2: on a phone the cases list is cards (the same rows drawn another way), with a sliding Sort by line.
- 2026-12-21 — Plan 082: the handover part of Client emails says how to hand over several quotations of a unit in one email (a named box, Tick all) and names the unit's quotations still running.
- 2026-12-21 — Plan 083 (0082): a works case whose scope is set to a fee (Land Utilization, ...) becomes a fees case by itself when no progress is recorded; the three waiting on live are converted by the migration.
- 2026-12-21 — Plan 084: the installed app's icon (computer taskbar, phone home screen) carries the bell's number of new cases.
- 2026-12-21 — Plan 081 step 3: on a phone every other list (Targets, Due actions, Emails, Requests, Newsletters, Units, Project managers, Activity log, Dashboard, Finance) and the lists inside a case page are drawn as cards; nothing changes on a computer.
- 2026-12-21 — Plan 081: on a phone the case page's tabs are one sliding line; the open tab is brought into view.
- 2026-12-21 — 0083: "Download a full copy" carries the contractor invoices saved for a month (sheets Saved invoices and Saved invoice lines).
- 2026-12-22 — Before Delivery newsletter: the progress figure sits under the clock, apart from it; the Planned Finish card always carries the unit's delivery date.
- 2026-12-22 — 0084: the admin's Due actions lists the weekly uploads with the day each was last done (week from Sunday); the Inventory sheet is a fourth unit file (adds units, fills gaps only).
- 2026-12-22 — 0085: a Before Delivery case not finished after its window ended reads Behind, not On track.
- 2026-12-22 — 0086: the admin clicks Contract finish on the case page and sets it by hand (with a note; cleared = worked out again).

- 2026-12-22 — plan 086 step 1: a first load of an address is lighter ("/" answered at once; the page drawn by the browser).
- 2026-12-22 — plan 086 step 2: Targets reads only the values it shows (a few ms); handing the lines over as text was tried and not kept (no gain).
- 2026-12-23 — plan 087: the invoice review reads a Marina quotation's value with its tax, so its total is the file's own.
- 2026-12-24 — plan 088: the cases filters are tick lists (several values, or all but some) for status, schedule, project, contractor and PM.
- 2026-12-24 — plan 089: the cases list stays where the person scrolled to when it is drawn again after a save.
- 2026-12-24 — plan 090: tick lists for PM and Contractor on Targets and Contractor targets, and for PM on Due actions (0087).
- 2026-12-24 — plan 091: a case with no PM is not on a PM's / team leader's Targets and counts toward nobody's achieved (DECISIONS 0091).
- 2026-12-24 — plan 092: Targets has an Overall card (After + Before Delivery) above the two stream cards.
- 2026-12-27 — plan 093: the cases Export gives every case the filters give (was the first 2,000), read 500 at a time.
- 2026-12-27 — plan 094 step 1: Actual finish is a choosable column of the cases list, an Export column and a card on the case page.
- 2026-12-30 — plan 095: two files of the same contractor and system reviewed together are saved as one invoice for the month.
