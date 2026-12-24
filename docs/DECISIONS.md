# DECISIONS.md — ADR log

> One entry per non-obvious choice: every added dependency, every deviation
> from RULES.md, every "we picked A over B". Format: What / Why / Forecloses.

## 0001 — Scaffolded from internal-tool-template v1

- **What:** Project created from the org template (Next.js + Supabase RLS-first
  - Cloudflare Workers, feature-slice architecture).
- **Why:** Paved road — same stack and patterns as the org's flagship internal
  tools, so the dev team can take over without a rewrite.
- **Forecloses:** Swapping core stack pieces (ORM, deploy target, UI kit)
  without a dev-team decision.

## 0002 — Three roles from three enum values; Viewer is `member`

- **What:** Added `project_manager` to `app_role` (migration 0005). `member`
  is kept as the read-only role and labelled "Viewer" in the UI.
- **Why:** The new-user trigger hands out `member`, so a freshly invited
  colleague can look but not touch until an admin promotes them. No fourth
  enum value is needed. Same choice the newsletter tool made.
- **Forecloses:** A separate "no access yet" state for new users.

## 0003 — The tool holds money and client contact details

- **What:** Invoice values, agreement values, dry cost, margin, client names
  and client emails are stored.
- **Why:** They are the subject of the tool. RULES.md lists customer PII and
  financial data as a graduation trigger; the owner confirmed on 2026-11-11
  that this is agreed with the digital transformation team.
- **Forecloses:** Nothing, but it makes backups and company accounts
  (HANDOFF.md) a real need, not a nicety.

## 0004 — Every write to the register goes through a database function

- **What:** `cases`, `assignments`, `poc_updates`, `units` and `change_log`
  have no insert/update policies. The only way to change them is the
  security-definer functions in `0007_register_rules.sql`, each of which
  re-checks the caller.
- **Why:** The rules are field-level (a PM may change status and notes but not
  the invoice value; progress cannot go down; an admin change needs a note).
  RLS alone works on rows, not fields, so a policy that let a PM update "their"
  case would let them rewrite its value from the browser.
- **Forecloses:** Plain `.update()` calls on these tables from actions. New
  write paths need a function and a line in
  `supabase/tests/register_rules.test.sql`.

## 0005 — Margin and dry cost live apart from the case

- **What:** Dry cost is in `case_financials`; margin is the view
  `case_margins`. Both are readable by admins only.
- **Why:** PMs may see invoice and agreement values but not margin (SPEC role
  table). Column-level hiding in the UI is not a control; a separate table
  with its own RLS policy is.
- **Forecloses:** Selecting dry cost in the same query as the case for
  non-admins.

## 0006 — Finance system is text + invoice number, shown as `GS-123` / `RE-123`

- **What:** `cases` is unique on (`finance_system`, `invoice_id`) with a
  generated `case_ref`. `finance_system` is `text` with a check, not an enum.
- **Why:** The two systems' serials overlap. A generated column needs an
  immutable expression, and casting an enum to text is not immutable.
- **Forecloses:** Looking a case up by bare invoice number.

## 0007 — iGouna reports are parsed as HTML, with no library

- **What:** `src/features/imports/parse.ts` reads the last `<table>` of the
  file with two regular expressions.
- **Why:** The downloads are HTML saved as `.xls`. No dependency is added, the
  Worker bundle stays small, and the same pure code runs in the browser and in
  the unit tests. Checked against all seven real reports (10,300 / 1,756 /
  13,571 / 2,214 / 673 / 154 / 262 rows).
- **Forecloses:** Reading real Excel files (the finance deferred workbooks)
  without adding a reader — that decision belongs to roadmap item 4.

## 0008 — Amounts before VAT are the working figure

- **What:** Sales, backlog and progress value use iGouna's "Base SubTotal".
  The VAT-inclusive total ("Sub Amount") is stored beside it.
- **Why:** Owner's decision, 2026-11-11. The old sheets held the VAT-inclusive
  figure, and finance's deferred files are VAT-inclusive, so both are kept.
- **Forecloses:** Comparing tool totals with the old sheets without converting.

## 0009 — The initial load runs through seed functions, service key only

- **What:** `0008_initial_load.sql` + `scripts/load-initial-data.ts`.
- **Why:** The mapping from the sheets' words to the tool's values is in SQL
  where it was tested against the real data; the script only reads CSV and
  sends chunks. Signed-in users, admins included, cannot call the functions.
- **Forecloses:** Nothing. The functions skip rows that already exist, so the
  script can be re-run.

## 0010 — Deploys are built on Linux by GitHub Actions

- **What:** `.github/workflows/deploy.yml`, run by hand (`gh workflow run
deploy`). It runs `pnpm verify`, builds, refuses a bundle that contains the
  secret key, deploys, sets the `SUPABASE_SECRET_KEY` Worker secret and checks
  that `/login` answers.
- **Why:** On the newsletter tool a bundle built on Windows died at runtime
  ("Dynamic require of .../middleware-manifest.json is not supported"): the
  Cloudflare adapter matches forward-slash paths only. Building on Linux avoids
  it.
- **Forecloses:** Deploying from the PC. Six repository secrets carry the
  config: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`,
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
  `NEXT_PUBLIC_SITE_URL`, `SUPABASE_SECRET_KEY`.

## 0011 — Schedule fields are computed in case_overview, per case

- **What:** `0009_schedule_fields.sql` re-creates `case_overview` with the
  schedule columns, looking up each case's latest POC, agreement totals and
  current PMs with lateral subqueries; `case_schedule` is a thin view over it.
  The select policies on cases, assignments, agreements and poc_updates ask
  `(select sees_all_cases())` once per query instead of per row.
- **Why:** With the whole-table views of 0006, a PM's My cases re-checked access
  on every POC and agreement row of every case; the schedule doubled that and
  hit the 8 s statement timeout. After: PM list 0.3 s, admin list 0.05 s.
  The rules themselves are unchanged (`register_rules.test.sql` 50/50).
- **Forecloses:** Nothing. The 0006 summary views remain for `case_margins`.

## 0012 — Where the tool's schedule differs from the AD workbook on purpose

- **What:** Open agreement days count Friday + Saturday as the weekend and every
  listed holiday. The workbook's `NETWORKDAYS.INTL(..., "0011000",
Holidays!A1:A6)` takes Wednesday + Thursday and only six holidays.
- **Why:** The spec says Friday and Saturday; the sheet's mask is a slip.
- **Forecloses:** Matching the sheet's open-days figure exactly (it differs by a
  few days per case).

## 0013 — One request list for finish dates and holds; Hold guarded by a trigger

- **What:** `case_requests` holds finish-date, hold and resume requests and
  the admin's direct changes; `case_holds` the hold periods. A trigger on
  `cases.status` refuses any move into or out of Hold unless the request
  functions set `app.hold_flow` for the transaction.
- **Why:** The owner wanted the admin to approve holds and the dates to move by
  the days held. One list gives one admin queue and one history per case. The
  trigger closes every other path (status box, admin field form, imports)
  without rewriting each function.
- **Forecloses:** Setting Hold through `pm_update_case` or
  `admin_update_case_field`; both now get the message to use the requests.

## 0014 — SheetJS reads the finance workbooks, in the browser

- **What:** `xlsx` 0.20.3 from SheetJS's own distribution
  (`https://cdn.sheetjs.com/xlsx-0.20.3/xlsx-0.20.3.tgz`), loaded with a
  dynamic import in `src/features/finance/components/upload-form.tsx` only.
- **Why:** The finance deferred files are real Excel workbooks (roadmap item
  4 named this library). The npm registry's `xlsx` is an old release with
  known vulnerabilities; SheetJS publishes current versions on its own CDN.
  Reading in the browser keeps the library out of the Worker (3 MiB budget);
  the server receives plain rows and validates them with Zod.
- **Forecloses:** Nothing. Parsing rules live in `parse.ts`, which takes plain
  rows, so the reader could be swapped.

## 0015 — Fees and Completed cases count as done in the finance comparison

- **What:** In `finance_comparison`, the PM's POC is 100% for fees and for
  Completed cases, whatever progress was typed.
- **Why:** Fees never get progress and many old completed cases have none
  recorded, so they read as 0% and showed as "finance ahead" (385 RE fees) or
  inflated the PM deferred total. With this rule, the roadmap's GS test gives
  EGP 493.9M PM deferred instead of 507.0M; the formula alone reproduces
  507.0M exactly.
- **Forecloses:** Seeing a completed case whose progress was never brought to
  100% as a mismatch; the "Completed but still deferred" list covers the
  finance side of those.

## 0016 — A case completes when its handover email is marked sent

- **What:** 100% progress leaves a case In progress with its handover email
  due; `mark_email_sent('handover', …)` sets Completed, the actual finish and
  the DLP end. PMs can no longer choose Completed. An admin can undo.
- **Why:** The owner's rule: the work is handed over when the client is told.
- **Forecloses:** Completing a case without a recorded handover email.

## 0017 — Emails are drafts the PM sends from Outlook (.eml), then marks sent

- **What:** The tool builds an unsent `.eml` (X-Unsent: 1) in the browser,
  with the handover file attached; Outlook opens it as a new message from the
  PM's own mailbox. The PM marks it sent, with the date. Files go to the
  `handover-files` storage bucket (per-case folders, 25 MB).
- **Why:** Sending from the PM's mailbox needs a Microsoft 365 app
  registration with tenant consent, and email pipelines are dev-team scope.
  This needs nothing installed and keeps the PM's signature.
- **Forecloses:** Knowing that an email really went; it is recorded on trust.

## 0018 — Welcome emails are tracked from the go-live date

- **What:** A welcome is due only for a not-started case whose current
  assignment starts on or after `app_settings.emails_tracked_from`.
- **Why:** 253 cases were already waiting; all would have been due at once.
- **Forecloses:** Tracking welcome emails for cases assigned before go-live.

## 0019 — Unit files are staged, previewed, then applied in one step

- **What:** The browser reads the workbook and sends units in chunks of
  1,000 to `unit_import_rows`; the preview and the apply compare those rows
  with `units` in the database. Uploads and their rows are kept.
- **Why:** All Sales holds ~6,000 units, above the 1 MB action limit in one
  request; applying from the stored rows keeps the apply atomic and lets the
  preview show exactly what the apply will do.
- **Forecloses:** Undoing an upload in one click (the change history shows
  every old value instead).

## 0020 — Newsletters read the register; their own data hangs off units and cases

- **What:** The newsletter tool's `units` and `quotations` are replaced by
  the hub's units and cases (`newsletter_quotations` view); what the owner
  sets lives in `newsletter_units` (by unit) and `newsletter_case_ticks`;
  timelines hang off cases. A unit has a newsletter while it has an open
  Works case (or one completed in the last 30 days).
- **Why:** One source of figures; no follow-up sheet to refresh and upload.
- **Forecloses:** A newsletter for a unit with no case in the register.

## 0021 — Export libraries: pptxgenjs, jsPDF, modern-screenshot, fflate

- **What:** Brought over with the newsletter code. pptxgenjs writes the
  editable PowerPoint, modern-screenshot draws the page for JPG/PDF, jsPDF
  writes the PDF, fflate zips a batch. All run in the browser only.
- **Why:** The three export formats are the point of the newsletter.
- **Forecloses:** Server-side export (the browser does the work).

## 0022 — Photos are served by a route, not a public link

- **What:** `src/app/photo/[id]/route.ts` returns a photo after the signed-in
  person's own read of `unit_photos` (RLS), from a private bucket.
- **Why:** The exporters read the pixels, which browsers allow only from the
  page's own address; and editions keep `/photo/<id>`, so ids are kept when
  data moves.
- **Forecloses:** Sharing a photo link outside the tool.

## 0023 — A PM's newsletter covers the cases that PM holds

- **What:** Case visibility is unchanged: a PM sees their own cases only.
  On a unit shared by two PMs, each PM's view of the newsletter includes
  only their own cases; admins see all of them.
- **Why:** The register's rule that a PM sees only their own cases' money.
- **Forecloses:** A PM preparing a combined newsletter for a shared unit
  (an admin does it).

## 0024 — Live newsletters are dated today

- **What:** A newsletter on screen or exported carries today's date (El
  Gouna time) in its footer, and elapsed time is measured to today. A cycle
  keeps its wording and groups what was sent; a frozen export keeps the date
  it was made on.
- **Why:** The owner's rule (2026-11-12): the cycle date should always be today.
- **Forecloses:** Back-dating a live newsletter to a cycle's date.

## 0025 — A case's unit: exact code, else one that differs only by punctuation

- **What:** `unit_id_for_code()` takes the unit with the same code (case and
  outer spaces ignored); failing that, the one unit whose code differs only by
  dashes, dots or spaces ("UJ07" → "UJ-07"). Two or more such units → no
  match. Used by the newsletters and the move script.
- **Why:** 11 open cases carried codes typed differently from the unit list;
  67 pairs of different units ("A-01", "A-0-1") rule out matching loosely
  everywhere.
- **Forecloses:** Matching codes that differ by more than punctuation (an
  admin corrects the case's unit code).

## 0026 — Targets already sent are loaded as the issued month

- **What:** `scripts/load-sent-targets.ts` reads the "PM <Mon> Targets"
  workbook and writes that month as issued: each case's increment
  ("Traget Progress" − "Progress % Current") as an admin override noted
  "As sent". It refuses a month that already has targets.
- **Why:** November's targets went out before the tool did; PMs should see the
  same figures they were given.
- **Forecloses:** Nothing: later months are generated in the tool.

## 0027 — Contractor progress comes in through a template the tool writes

- **What:** The admin downloads an Excel template (one row per open
  agreement, keyed by the agreement's id), fills "Invoiced % to date" from
  the contractors' invoices, and uploads it: preview, then apply. Progress is
  append-only per agreement; a blank row changes nothing.
- **Why:** Contractors invoice outside the tool; the id column makes every
  row match exactly, whatever is typed elsewhere.
- **Forecloses:** Contractors entering their own progress (no logins).

## 0028 — A contractor target follows the PM's target on the same case

- **What:** The proposal is the case's month-end target (PM progress now +
  the month's PM target), never below what the contractor has invoiced;
  editable per agreement with a note; issued like PM targets.
- **Why:** The workbooks set the contractor's target from the PM's.
- **Forecloses:** A contractor target before the month's PM targets exist
  (it proposes no increment).

## 0029 — Browser-only libraries are left out of the server package

- **What:** `next.config.ts` aliases xlsx, jsPDF, pptxgenjs,
  modern-screenshot, fflate and html2canvas to a stub
  (`src/lib/browser-only.ts`) for server code only; the browser gets the real
  libraries. They are loaded only on a click (export, import, download).
- **Why:** They were bundled into the Worker for server rendering although
  the server never runs them: 3,058 of the free plan's 3,072 KiB. After: 2,399
  KiB (measured with a Linux build, as CI builds).
- **Forecloses:** Using these libraries in server code (a server action or
  page). Doing so would hit the stub's error; move the work to the browser or
  remove the library from the list.

## 0030 — Heavy pages read only what they show

- **What:** Newsletter cases are read case by case; All cases picks its page
  of ids from `cases` before reading `case_overview`; the email status view
  skips the schedule figures; Contractor targets builds one engineer at a
  time; What changed is paged.
- **Why:** `case_overview` computes every case's schedule when joined or
  sorted (0.5–1.9 s), and big pages cost the Worker CPU the free plan limits
  (Cloudflare reported "exceeded resources" errors).
- **Forecloses:** Nothing; a computed sort or filter still reads the view.

## 0031 — Margin may be worked out from visible values (owner's decision)

- **What:** PMs and viewers see invoice and agreement values; margin itself
  stays admin-only, but it can be estimated from those.
- **Why:** PMs need the agreement value with contractors and the invoice
  value with clients (owner, 2026-11-12).
- **Forecloses:** Treating margin as secret from anyone who sees the values.

## 0032 — A PM's case access needs an active PM login

- **What:** `current_pm_id()` requires the linked login to be active and to
  have the PM role. Sessions are not ended on deactivation (owner: PMs who
  leave lose their Microsoft account).
- **Forecloses:** Nothing.

## 0033 — Data feeds are a public route guarded by a key

- **What:** `/api/feeds/<table>.csv?key=…` (a route handler, the one
  exception to "no API routes"): other teams' Excel and Power BI cannot sign
  in. The key is random (48 hex), stored as a SHA-256 fingerprint, shown once,
  revocable per team; the database checks it and builds the CSV.
- **Why:** Teams read the planning sheet into Power Query / Power BI; the
  tool replaces the sheet.
- **Forecloses:** Per-person access to the feeds (a link is per team); anyone
  holding a link can read its tables until it is revoked.

## 0034 — Invites and password resets are links the admin copies

- **What:** The Users screen no longer sends Supabase's invite email: "Invite
  user" and "New sign-in link" (per user) show a one-time link to copy and
  send. It opens /auth/confirm, and only its Continue button uses the token
  (/auth/callback → "Choose a new password"). A used or expired link lands on
  the login page with a message.
- **Why:** On the free plan Supabase's email reaches only the owner's own
  address, so "Forgot password" cannot reach colleagues; and its emailed
  invite signs people in with a token in the address fragment, which the
  server never sees, so they landed on the login page with no password
  (2026-11-12). The Continue step stops company email scanners, which open
  links to check them, from using a one-time link up.
- **Forecloses:** Self-service "Forgot password" for colleagues until custom
  email (SMTP) is set up (dev-team item); the admin makes a new link instead.

## 0035 — The deploy applies database migrations

- **What:** `deploy.yml` runs `supabase db push` after the build and before
  the Worker is replaced, through the session pooler (eu-central-1), using a
  seventh repository secret, `SUPABASE_DB_PASSWORD`. A missing secret or a
  failed push stops the deploy.
- **Why:** Cloud sessions (Claude Code on the web) can only reach the
  database over HTTPS, so `pnpm db:push` cannot run there; and a deploy that
  forgets its migration ships code the database cannot serve.
- **Forecloses:** Deploying code ahead of its migration. `pnpm db:push` from
  the PC still works and leaves the deploy step nothing to do.

## 0036 — A PM holds and resumes their own cases, by unit, without a request

- **What:** `set_unit_hold` (0027), used from the newsletter unit page: the
  PM's open cases of the unit go on hold with one reason, or are resumed. Each
  case gets a `direct` request and a hold record, as a direct admin hold does;
  the hold moves both finish dates when it ends. The "ask for a hold" request
  stays on the case page.
- **Why:** The owner, 2026-11-16: the PM learns of a hold while preparing the
  newsletter and should record it there, and the case must show it.
- **Forecloses:** The admin approving every hold (0013). A hold is visible in
  the case history and on the Requests screen, not decided there.

## 0037 — The newsletter cycle is the day

- **What:** `todays_edition()` (0027) makes one edition per Cairo day on first
  use; `latestEdition()` reads it. The Cycles, What changed, Export (batch)
  and Overview screens are removed, with the code only they used.
- **Why:** The owner, 2026-11-16: a newsletter is always as of today; cycles
  are not something to manage.
- **Forecloses:** "Sent this cycle" across several days, re-exporting an old
  cycle from a screen, and the changes report. The frozen snapshots already
  stored stay in the database.

## 0038 — One CC rule for every email: the PM's team leader + one list

- **What:** Table `teams` (name, leader, leader's email) and `app_settings`
  key `email_cc`. `ccFor()` in `features/teams/cc.ts` gives the CC line of the
  welcome, handover and newsletter emails. `pm_mail_routing`,
  `mail_settings.always_cc` and `email_templates.cc` are no longer read or
  edited; the migration seeded the teams' leaders and the list from them.
- **Why:** The owner, 2026-11-16: the team leader is copied on the team's
  emails, team mates are not copied on each other's, and the main CC is set
  once, outside the newsletter.
- **Forecloses:** A different CC list per PM or per kind of email. A PM is no
  longer copied on their own email (the old rules copied most of them).

## 0039 — A unit's client, once set on the unit, wins everywhere

- **What:** `units.client_name` / `client_emails`, set by `set_unit_client(s)`
  and written onto the unit's cases; trigger `cases_unit_client` keeps every
  inserted or updated case in line. `client_name` is not marked "overridden",
  so an import neither replaces it nor lists it as a kept difference.
- **Why:** The owner, 2026-11-16: type or upload client names and emails once
  per unit, have the whole tool use them, and not be asked again.
- **Forecloses:** A different client on two cases of one unit while the unit
  has a client (clear the unit's to allow it). Changing the client on a case
  page is undone by the trigger while the unit has one: change it on the unit.

## 0040 — Storage reset keeps ticked photos, not only "sent" ones

- **What:** `resetOldPhotos` keeps, per unit, the photos ticked now and those
  on its last sent newsletter with a stored copy; it deletes the rest.
- **Why:** Asked for as "keep only the latest photos sent". On the live data
  73 sends are recorded but only 5 kept a copy of the page, so that rule taken
  literally would keep 6 of 269 photos and delete the ones in use. The ticked
  photos are what the latest newsletter shows (37 of 269 would go).
- **Forecloses:** Nothing; deleted photos cannot be restored.

## 0041 — Revert is one field at a time, and never over a later change

- **What:** `revert_change(change, note)` puts back the old value of one
  recorded change through the same rule that made it, only while the field
  still holds that change's new value; the new entry carries `reverts`. The
  settings tables write their own history through one trigger (`audit_row`).
  `activity_log()` gathers every record of activity for the admin screen.
- **Why:** The owner, 2026-11-16: know who did what, and undo one action
  without undoing what came after it. A later change is somebody's decision;
  overwriting it silently would lose it.
- **Forecloses:** "Undo everything since Tuesday", and reverting assignments,
  holds, requests, added / removed rows or users from the log (use their own
  screens). Rewinding the whole tool stays a restore of the full copy by the
  dev team. Settings saved from now on have history; earlier ones do not.

## 0042 — A hold on the newsletter page marks the newsletter only (replaces 0036)

- **What:** `newsletter_units.hold_reason / hold_since / hold_by` (0031). The
  Hold box on the newsletter unit page sets or clears that mark; the unit is
  then not chased for a send. `set_unit_hold` (0027) is no longer called.
- **Why:** The owner, 2026-11-17: holding from the newsletter was changing the
  case (status, finish dates, targets), which was not wanted. A case hold has
  consequences and stays a request the admin decides.
- **Forecloses:** A PM holding their own cases without the admin (0036). Cases
  already on hold through the old button stay so until resumed on the case.

## 0043 — "Achieved" is progress gained since the start of the month, not capped

- **What:** View `case_month_progress` and `features/targets/progress.ts`:
  achieved = (progress now − progress at the start) × value; difference =
  achieved − target. The start is the figure the month's issued target was
  made from, else the last progress dated before the 1st.
- **Why:** The owner, 2026-11-17: see start, now, target, difference and the
  values, per row and summed, for PMs and for contractors.
- **Forecloses:** Nothing. The older "achieved up to the target" figure
  (`contractor_month_targets.achieved_egp`) stays in the database for the
  feeds; the Contractor targets page now shows the uncapped one.

## 0044 — Old sheets fill gaps and are dated in the past

- **What:** `apply_old_sheet` (0033) and `scripts/load-old-sheets.ts`. Fill
  empty fields only; close open cases only; progress and PM only where the
  case has none, dated at the case's finish or the workbook's date
  (`poc_updates.entered_at` and `week_start` both in the past).
- **Why:** The owner, 2026-12-02: bring the 2024 and 2025 workbooks in. With
  the live rule, thousands of finished cases would have gone from nothing to
  100% "this week" and counted as this month's achievement.
- **Forecloses:** Correcting a value the tool already holds from an old
  workbook (do that by hand or with the bulk sheet). Zones and PM names the
  register does not know are left out, after mapping the obvious older
  spellings (`old-sheet-rows.ts`).

## 0045 — "Legacy" is a tag of its own, set by two dates the admin moves

- **What:** `cases.is_legacy` and `legacy_manual` (0033), the tag appended to
  `case_overview`; `apply_legacy_rule(finished_before, paid_before, note)`
  re-tags every case not set by hand; `set_case_legacy` sets one by hand;
  trigger `refuse_legacy_change` on cases, progress, requests, updates and
  client emails refuses anyone signed in who is not an admin.
- **Why:** The owner, 2026-12-02: old cases are history, mostly of PMs who
  left; keep all their data, mark them, let only the admin edit them, and
  move the line each year (finished before 1-1-2026 now, 1-1-2027 later).
  Thousands of old cases have no finish date (none of the closed BD cases
  do), so those are judged by their paid date against a date of their own.
  Open cases are never caught, so a BD case without a PM that is still
  running stays current.
- **Forecloses:** Reusing the "historic" class (it hides cases from All cases
  and would have moved thousands of finished cases out of the dashboard's
  counts). A case with no finish date and no paid or invoice date is never
  tagged by the rule (tag it by hand). The tag is recalculated when the admin
  applies the rule, not continuously.

## 0046 — A welcome email is for a case's first PM only

- **What:** `case_email_status` (0035): a welcome email is not due on a case
  that has an earlier PM on its history.
- **Why:** The owner, 2026-12-04: 89 open cases were handed over to follow
  the planning sheets and each showed a welcome email to send.
- **Forecloses:** Chasing a fresh welcome when a client's PM changes. A PM
  can still prepare and mark one sent from the case page if they want to.

## 0047 — Time schedules start from templates the admin keeps

- **What:** `schedule_templates` (0036): per kind of work, mobilization days
  and activities with a share of the remaining days; a schedule is filled
  from a template, a start date and a total duration. Building works have a
  full build and a core and shell only version.
- **Why:** The owner, 2026-12-04: a template per product with different total
  durations, not a copy of some earlier unit's schedule. Built schedules
  showed mobilization fixed at 30 days and the rest keeping proportions.
- **Forecloses:** Activities that overlap inside a template (they run one
  after another; a PM moves a bar after filling). A template is used at the
  moment of filling only: changing it later does not move schedules already
  built. Copying another unit's schedule stays available.

## 0048 — A sequence of works is a live link, and Before Delivery targets follow the planned finish

- **What:** `case_links` (0038): a case follows one other case of its unit
  (finish to start, start to start, finish to finish, start to finish, with a
  gap). `case_overview` works the following case's planned dates out on every
  read from the other case's current dates, with no mobilization added.
  `generate_targets` measures a Before Delivery case to Max Planned instead
  of the unit's contractual delivery date.
- **Why:** The owner, 2026-12-05: two quotations on a unit are often one job
  after another; the second was getting payment + 30 days and a target to the
  contractual date although the first had moved. They chose dates that follow
  by themselves over a one-time alignment.
- **Forecloses:** A case following two cases at once (one link per case). A
  link between units. Stored dates: the following case has none of its own
  until an admin sets one by hand, which then wins over the link. A long
  chain costs one lookup per step on each read.

## 0049 — Unit dates come from one sheet too; a unit left out of it is a legacy unit

- **What:** `set_unit_dates` (0039) applies the admin's own sheet of
  delivery, readiness and handover dates. `units.is_legacy_unit` marks an
  old, delivered unit kept with no dates; a unit with cases that the uploaded
  sheet leaves out gets it. A works case with no After / Before Delivery
  takes it from the dates (`stream_by_dates`: After from 6 months before the
  delivery date).
- **Why:** The owner, 2026-12-06: 3,392 units have no dates and 59 unit codes
  on cases are not in the list, so After / Before could not be told from the
  tool. The three source workbooks stay; this is the place to correct them.
- **Forecloses:** Changing After / Before on cases that already have it (the
  owner chose to leave them). A partial sheet is risky by design: the preview
  names the units that would become legacy and the admin can untick it.

## 0050 — A PM's rows are found from one list of their cases, not one look-up per row

- **What:** The read rules on the case tables (0041) check each row against
  `my_case_ids()`, worked out once per read, in place of calling
  `holds_case(case_id)` for every row. `pm_holds_unit` (0040) asks from the
  unit's side through an index. Who sees what is unchanged; write rules and
  `holds_case` itself stay as they were.
- **Why:** 2026-12-06: with PMs holding 200–600 cases linked to sign-ins, My
  cases and the newsletter pages passed the cloud's 8-second limit per read
  and failed ("This page couldn't load"). On a live-sized copy the slowest
  reads went from 3–4 s to 0.2–0.4 s, with identical rows visible.
- **Forecloses:** Writing a new per-row function call into a read rule on a
  large table. Time new rules as a PM holding ~600 cases.

## 0051 — The Worker runs near the database (Smart Placement), and a screen shows before its data

**What:** `wrangler.jsonc` sets `placement.mode = "smart"`. The `(app)` group
has a `loading.tsx` skeleton, and the menu's numbers (waiting requests, due
emails, the Finance switch) are read inside `<Suspense>` instead of before the
layout renders.

**Why:** measured on a full-size copy, a screen spends 0.1–0.5 s in the
database but makes 5–20 separate trips to it (the case page: 20). A Worker
runs where the browser is, so each trip paid the distance to Supabase. Smart
Placement lets Cloudflare run it where those trips are shortest. The skeleton
makes a click answer at once.

**Forecloses:** nothing; removing the `placement` block puts it back. Smart
Placement needs some traffic before it settles, so the gain shows after a
while, not on the first request. A failed menu count now logs and shows no
number instead of failing the page.

## 0052 — A hold is the PM's own; a team leader reads the team, found from the teams list

**What:** (1) `pm_set_hold` lets the PM who holds a case put it on hold and
take it off with a reason and no approval; such a hold moves both finish dates
(the owner's choice, as `set_unit_hold` already did from the unit page). The
admin's direct form is unchanged; `request_case_change` is left as it was but
the screens no longer offer a hold through it. (2) `my_pm_ids()` adds, for a PM
who leads a team, that team's PMs; `my_case_ids()` and `can_read_nl_unit` read
through it, so every read rule follows. Write rules still ask `holds_case` /
`pm_holds_unit` ("my own"). A leader is the PM whose sign-in or work email is
the team's leader email, or whose name is the team's leader name.

**Why:** the owner asked for both (2026-12-07). Matching on what the admin
already types on the Project managers page needs no new screen and no fifth
role (RULES scope guard: at most ~4 roles).

**Forecloses:** a leader who is not a PM in the tool (no PM record with a
sign-in) reads nothing extra; that would need a link from a team to a profile.
A typo in the leader's email and name together means no team view: the Users
and Project managers pages are where to look first.

Also fixed here: the case page hid the whole "Finish date and hold" card on a
case that had never been held (no row in `case_hold_totals`), so a first hold
or date request could not be made from it.

## 0053 — A team leader acts on the team's cases; a PM has one cases page

**What:** (1) `holds_case` and `pm_holds_unit` now ask `my_pm_ids()` (0045), so
a team leader can do on a team mate's case or unit whatever that PM can:
progress, hold, finish-date request, client emails, newsletter. What they do is
recorded under their own sign-in. This replaces the "reads only" half of 0052.
(2) My cases and All my cases are one page, `/cases`: the register list with
the PM's working columns; it opens on the open cases. `/my-cases` redirects.

**Why:** the owner asked for both (2026-12-07). One "is this mine" answer in
the database keeps every rule in step, with no per-screen exceptions to forget.

**Forecloses:** a leader who should only watch: there is no read-only leader
now (a viewer login is the way). The per-row cost of `pm_holds_unit` stays an
index lookup; time it again as a leader of a big team if the newsletter pages
slow down (PROJECT.md gotcha).

## 0054 — Targets start from the month's opening progress; an issued month is corrected until it ends

**What:** (0046) targets are worked out from the progress dated before the 1st;
Before Delivery cases follow two rules by scope (the unit's built area to its
planned finish once started; the rest to the delivery date, in the last six
months or once started); the admin holds a case's target; "Reset and
recalculate" runs for every PM or chosen PMs and is allowed on an issued month
until the month ends (it stays issued). Progress on cases with no target is
counted in the review.

**Why:** the owner's rules (2026-12-07). December had been issued with Before
Delivery targets 4.5 times the requirement.

**Forecloses:** "issued = frozen" during the month: a PM's target can change
after issue (the Activity log shows overrides; a full reset keeps the earlier
generation's rows). Pools and other non-building scopes are again measured to
the delivery date, not Max Planned (this replaces that half of plan 032 for
those scopes). The scope groups are matched by words in the scope name
(`bd_target_group`); a new scope name falls in "other" until the function is
extended.

## 0055 — The requirement is the stream's total; no target without a PM; the RE team's rule

**What:** (0047) when the dates give more than the month's requirement, every
case in the stream is brought down in the same proportion (a negative
`raised_pct`), so the targets add up to the requirement. A case with no PM
gets no target. The RE team's Before Delivery cases (a PM whose team is "RE")
get a target only once they have progress, spread from this month to the
unit's delivery date, whatever the scope. A built-area case at 0% gets nothing
even when past its end.

**Why:** the owner, 2026-12-07: after the reset December's Before Delivery
targets came to EGP 130.7M against a requirement of 40M, and one unassigned
outdoor room at 0% had taken 22.6M.

**Forecloses:** a late case no longer shows its whole remainder as the target
when the stream is over the requirement (the dates figure is still stored in
`deadline_pct`). The RE rule is tied to the team NAME "RE" on the Project
managers page: renaming that team switches the rule off until the function is
changed. Recalculating only some PMs uses the proportion the rest of the
stream already has, so the total can drift a little from the requirement
until a full reset.

## 0056 — A shortfall against the requirement is spread in proportion, not filled case by case

**What:** (0048) when the dates give less than a stream's requirement, the
extra goes to every started case in proportion to its date-based share, capped
at 100% and redistributed until the requirement is met or nothing is left.

**Why:** the owner, 2026-12-07: the old raise filled the late and nearest
cases to 100% first, so 127 of 156 After Delivery cases were asked to finish
in December.

**Forecloses:** nothing. Note for whoever reads the numbers: a requirement
close to everything that is left on the started cases still asks nearly every
case for 100% (December 2026: 125M required, 124M left on started cases).

## 0057 — Reaching 100% completes the case; the handover email stays due

**What:** (0049, plan 041) saving 100% sets Completed with that day as the
actual finish. `cases.completed_by_progress_on` marks such a case so its
handover email is still listed as due; marking it sent stores the confirmed
completion date and the DLP end.

**Why:** the owner, 2026-12-07. It replaces the rule of 0015 (a case waited In
progress, "awaiting handover", until the email was marked sent), under which
finished work stayed in the open cases and their targets.

**Forecloses:** Completed no longer means "the client has the handover email";
that is read from the Emails screen. The DLP end is empty between 100% and the
email being marked sent.

## 0058 — Screens seen in the last 30 seconds are kept in the browser; case_overview read through plan-keeping functions

**What:** (plan 042) `experimental.staleTimes.dynamic = 30` in
`next.config.ts`; `case_overview_one` / `case_overview_many` (0050) for the
case page and the cases list.

**Why:** the owner asked for more speed on the cases list and the case page.
Going list -> case -> list -> the same case asked the server again each time;
and a third of a case read was the database planning the view.

**Forecloses:** a change made by SOMEONE ELSE can take up to 30 seconds to
show on a screen one has just had open (one's own saves show at once:
`revalidatePath` clears the kept copy). `staleTimes` is an experimental Next
setting: if a Next upgrade drops it, remove the line; nothing else depends on
it. A new column on `case_overview` needs no change to the two functions
(they return the view's row type).

## 0059 — Not started / In progress / Completed follow the progress; people choose only Hold (and the admin Cancelled / VOID)

**What:** (plan 044, migration 0051) a trigger on `cases` replaces any
signed-in person's choice of Not started / In progress / Completed on a works
case with the status its latest progress gives (0%, above 0%, 100%). A hold
that ends, and a case reopened from Cancelled / VOID, take that status too.
The status box is removed; the Status card opens the hold form for the PM and
the admin.

**Why:** the owner asked for it (2026-12-08): the three were typed by hand and
could disagree with the progress; "allow them only the on hold from and to
only for every body even the admins".

**Forecloses:** an admin can no longer mark a case Completed without 100%
progress, or keep a case with progress as Not started: correct the progress
instead. The admin keeps Cancelled / VOID (the spec's side states; the owner
named only the three). Loads run by scripts are not touched by the rule (they
have no signed-in person), so a planning sheet can still bring a status that
disagrees with the progress until someone saves progress on the case. Cases
stored as Completed below 100% before this change stay as they are. A hold
no longer returns a case to "the status it had"; `status_before` on a hold is
kept for the record only.

## 0060 — A note from the list is a dated line on top of the case's notes; the export is read through an action

**What:** (plan 045, migration 0052) `add_case_note` puts
"[date · name] text" above `cases.notes` and logs the change; the "Latest
note" of the list and of the export is the first line. The Export button reads
the filtered rows through the server action `exportCases` and builds the
Excel file in the browser.

**Why:** the owner wants to take notes live in a meeting from the list and
print the list with the latest note. One notes field already exists and is
shown on the case page, loaded from the planning sheets and used by the
newsletter: a second kind of note would split them. An action instead of an
API route for the export: the rules allow routes only for third-party
webhooks, and the workbook library is browser-only (0029).

**Forecloses:** notes are text, not records: they cannot be filtered by date
or author, a PM can still rewrite old lines on the case page (the change
history keeps every version), and a case's notes stop at 5,000 characters
(the function says so; shorten the old ones). An export stops at 2,000 cases
(each row's schedule is worked out on the way): narrow the filters for more.
Someone who chose their own columns before this change adds "Latest note"
with the Columns button.

## 0061 — Links do not fetch pages in advance; a busy database is not "signed out"

**What:** (plan 047) every screen uses `@/components/link` (Next's link with
`prefetch={false}`) instead of `next/link`. `currentUser` throws when the
profile cannot be read, instead of treating the person as anonymous. An error
screen (`busy-screen.tsx`) tries once more by itself after a few seconds.

**Why:** with several PMs on the tool at once it failed for all of them. One
screen sent 68–98 background requests to the server (measured), which with
ten people passes the free hosting plan's request limits; and a database too
busy to answer sent people to the login page.

**Forecloses:** a screen starts loading when it is clicked, not before: the
skeleton (`loading.tsx`) shows meanwhile. Import `@/components/link`, never
`next/link`, in new screens. `dal.ts` is template code: this is a deviation
to carry over at a template update (the template's version signs people out
when the database is unreachable). The free database's own ceiling (about
five heavy screens in the same second) is unchanged: see plan 047.

## 0062 — The cases list grows in the browser; the next rows are read through an action

**What:** (plan 048) a step down the cases list calls the server action
`moreCases` for the next 50 rows and the browser adds them under the rows on
screen. The row is one component (`case-row.tsx`) drawn by the page for the
first rows and in the browser for the added ones. The address keeps the
length (`show`), written with `history.replaceState`.

**Why:** each step read the whole longer list again, the heaviest read of the
tool when several people scroll the same meeting list (plan 047). An action
instead of an API route, as for the export (0060): the rules allow routes
only for third-party webhooks. It changes nothing; RLS decides the rows.

**Forecloses:** the added rows are held in the browser, so the row component
must stay free of server-only code, and what a row needs (role flags, the
PMs to assign) is passed to it, never worked out in it. After a save the page
is read whole once, at the length the address carries.

## 0063 — External furniture is out of Targets, by its scope

**What:** (plan 049 step 4, migration 0053) `target_excluded(scope)` is true
for a scope that is exactly "External furniture" (capitals and spaces
aside), where the scope is `coalesce(scope_of_work, service)` as everywhere
else in the tool. `target_recalc` leaves those cases out and
`month_extra_progress` does not list their progress.

**Why:** the owner: "remove the external furniture from the target
calculations", and chose "out completely" over "no target, progress still
counts". 33 cases carry that scope (5 open on 2026-12-09). An exact scope and
not "mentions furniture": one live case lists furniture among walkways,
plumbing and repainting, and is a works case.

**Forecloses:** the rule is a name in a database function, like the RE team
rule (0055): a second scope to leave out is a new migration, not a setting.
A month already issued keeps its furniture lines until the admin generates or
resets it (the owner was asked about December and did not ask for a reset).
The PM's own totals on the cases list still count progress on these cases:
they are the PM's progress, not Targets.

## 0064 — A case's team comes from its zone and is not stored; team leaders assign inside their team

**What:** (plan 049 step 5, migration 0054) `zone_teams` maps a zone name
(capitals and spaces aside) to a team. A works case with no PM belongs to the
team of its zone, then of its iGouna sector, looked up each time
(`zone_team_id`); there is no team column on `cases`. A team leader's read
rule (`my_case_ids`) adds the running cases nobody holds in their team's
zones, and `assign_case` / `unassign_case` let a leader act when
`assign_refusal` says so: the PM is an active one of their team, and the case
is held only by their team (a share needs just one of theirs) or by nobody in
their zones. `import_finish` gives a new works case on a unit with a running
case to that case's PMs.

**Why:** the owner: "asign zone to certain pms so that when i load the invoice
from igouna it default to the team … if the zone is not known to default to
not assigned", "each team leader to be able to asign and reasgin cases to his
team", "a new case on a unit that already have a running case to auto asign
this to the pms currently working on the other case"; asked, the owner chose
"a team per zone, the leader assigns" and "team's cases + their zones'
Unassigned". Looked up and not stored: the admin can correct the Zones list
at any time and every unassigned case follows, the cases already in the
register included, with nothing to back-fill and nothing written to cases the
PMs are working on.

**Forecloses:** a case cannot be given to a team by hand against its zone;
the admin assigns a PM instead. The automatic assignment on import does not
ask for the stream (0007 asks for it when a person assigns): a new invoice
has no paid date yet, and the case takes its stream later as any other. A
leader who shares a case with another team cannot hand it over or unassign
it: the admin does. Zone names are matched as text: a zone written two ways
in the sources is two rows on the Zones list. The fourth role stays inside
the three sign-in roles: a team leader is a PM named as a team's leader, as
since 0052.

## 0065 — Case figures are saved; one scheduled job in the database keeps them

**What:** `case_figures` (0056) holds, per case, the 31 columns `case_overview`
adds to `cases`. Triggers on `cases`, `poc_updates`, `agreements`,
`assignments`, `case_links`, `units`, `project_managers` (name) and `holidays`
only MARK the cases concerned (the case, its unit's cases, the cases that
follow it) as waiting. `pg_cron` calls `case_figures_run()` every 10 minutes:
batches of 250 waiting rows, each committed on its own, taking only rows
nobody holds (`skip locked`); a row worked out on an earlier day waits too, so
every case is redone after midnight (Cairo). Once an hour the job compares
300 random cases with `case_overview` and records the result
(`case_figures_checks`). A reader must use a row only when `not stale and
worked_day = schedule_today()`, and ask `case_overview` otherwise.

**Why:** ten people at once failed on nine screens in ten on the live site
(2026-12-10), and one PM alone waited 7 to 9 s. Every read of `case_overview`
costs 1 to 1.5 s on the free database and a screen makes 5 to 12; the same
reads are 10 to 20 times faster locally. The owner chose saving the figures
over a paid database and over hosting on a PC. Marking, not recalculating, in
the triggers: the import and the sheet loads write row by row in loops, and a
recalculation per statement would pass the 8 s limit. Because a waiting row
is never used, a saved figure cannot show an old value; the worst case is
today's speed.

**Forecloses / to know at handover:**

- This is the project's one scheduled job (RULES allow one). It needs the
  `pg_cron` extension; on another Postgres host, schedule
  `call public.case_figures_run()` every 10 minutes by other means. If it
  stops, nothing is wrong on screen, lists are only slow again; the admin's
  card on the Activity log warns after 26 hours.
- `cron.job_run_details` grows by about 144 rows a day and is not pruned
  (the migration lint forbids deletes); about 10 MB a year.
- A new table or setting that `case_overview` reads needs its own marking
  trigger, and a new column of `case_overview` must be added to
  `case_figures`, `case_figures_refresh` and `case_figures_drift`; the
  database test `case_figures.test.sql` and the hourly check catch a miss.
- A function that reads `case_overview` for a list of ids keeps the live side
  on its own (`materialized` / `offset 0`) and a fixed plan: joined freely, the
  check once worked the whole register out per row and ran out of memory.
- The case page keeps reading `case_overview`.

## 0066 — A list settles, then reads `case_saved`; it never mixes the two sources

**What:** (0057) `case_saved` is `cases` left-joined to `case_figures`, with
the columns of `case_overview` in the same order. Before reading, a list calls
`case_figures_settle()`: it works out at once the caller's own waiting cases
(up to 60, only rows nobody holds) and answers true, read `case_saved`; with
more waiting, or rows held by the job, it answers false, read `case_overview`.
`caseSource()` in `src/features/cases/queries.ts` wraps it; a screen asks once
and passes the answer to its reads.

**Why:** the first attempt was one view that took saved rows where usable and
`case_overview` for the rest. Measured, it gained little: the database
prepared the whole of `case_overview` for every read even when it used none of
it (35 ms of a 65 ms read locally). With the settle step the fast path never
names `case_overview`: locally a PM's open-cases count went from 54 ms to
6 ms, the admin's "behind or delayed" count from 593 ms to 8 ms, with the same
rows (compared row for row in the database test).

**Forecloses / to know:** a list read is now two requests (settle, then the
rows). A case changed by someone else between the settle and the read shows
the figures of a moment earlier, as a read a moment earlier would. `case_saved`
alone is NOT safe to read: without the settle answering true it can hold
figures that wait. A reader's settle is bounded (60 cases): right after an
import, and for the minutes after midnight until the job has run, lists are as
slow as before this plan, never wrong.

## 0067 — Who reads a unit's newsletter rows is asked once per read, not once per row

**What:** migration 0059 adds `my_nl_unit_ids()` (the units of the cases the
caller's PMs hold) and the three SELECT rules on `newsletter_units`,
`unit_photos` and `edition_units` become "sees all cases, or the unit is in
that list". They were `can_read_nl_unit(unit_id)`, which ran `pm_reads_unit`
for every row.

**Why:** measured on the live site after plan 054 step 4, a PM holding 982
cases waited 1.3 to 1.7 s for each of these three reads on the Newsletters
screen; the admin, who skips the question, did not. Locally, 1,500 rows for a
PM with 600 cases: 2.8 s with the old rule, 12 ms with the new. It is the
change 0050 made for cases (`my_case_ids()`), applied to units.

**Forecloses / to know:** nothing changes in who reads what: the list is the
old rule turned round, and `newsletters.test.sql` compares the two answers for
every unit as a PM, another PM, a team leader, a viewer and the admin. Writing
is untouched (`can_write_nl_unit`, asked for the row written), and the photo
files' rule in storage still asks per file. If the rule for reading a unit
ever changes, change `pm_reads_unit` AND `my_nl_unit_ids()` together; the test
fails when they part.

## 0068 — Long lists are drawn a part at a time: the free hosting plan allows 10 ms of processing per request

**What:** a screen with a long list hands the browser its lines as plain
values and draws the first 50; the rest are drawn as the list is scrolled
(plan 055; Targets first: `targetRow`, `TargetsTable`). Totals, filters,
sorting and downloads are still worked out over every line.

**Why:** the ten-people test of 2026-12-11 showed the database no longer the
limit (1.5 s a screen) while Cloudflare refused 118 of 302 screens with error 1102. Its free plan allows 10 ms of processing per request and tolerates going
over only "infrequently". Measured on the built tool, the time follows the
size of the page drawn: Targets, drawing 646 lines, took 360 to 479 ms.

**Forecloses / to know:** every screen is still above 10 ms (sign-in alone is
14 ms), so the tool runs on Cloudflare's tolerance; the paid plan removes the
limit and the owner has ruled it out. A list drawn in parts cannot use
`SortBody` (it sorts what is drawn): it sorts its own lines. The browser's
"find on page" sees only the lines drawn. Measure a screen's processing with a
built tool (`next build`, `next start`, the server's processor time per open),
never with `pnpm dev`.

## 0069 — A progress figure saved from the list draws nothing again; the row keeps its own note of it

**What:** `recordPoc` called from the cases list (`fromList`) marks no screen
to be drawn again. The row shows what it saved from a note kept in the browser
tab (`useProgressFigure`), and one request, `refreshAfterListSaves`, marks
every screen 8 seconds after the last save or when the person moves on. A save
with no answer is tried again three times (`again`), and the action then
checks the latest entry first so a figure is not recorded twice (plan 056).

**Why:** the free hosting plan carries about six screens a minute (step test
of 2026-12-11), and each figure saved from the list cost a whole list: 124 ms
of processing against 20 ms for the save alone. A refused answer left the PM
with an error and no way to tell whether the figure was saved.

**Forecloses / to know:** any `revalidatePath` inside an action makes Next
draw the open screen again in the same answer, whatever path is named: an
action meant to be light must mark nothing. Measured on a production-type
build, a screen is not always drawn again from such an answer although it
carries the new figures (the case page before this plan too), so what a
person has just saved must not depend on it: show it from the browser's own
note. The list's other figures can be up to 8 seconds behind a save. The
"not twice" check is by person, figure and five minutes: the same figure
typed again on purpose within that time by the same person is answered
"saved" without a second entry (it would add nothing).

## 0070 — A screen the host refuses is asked for again by the browser, in turns

**What:** in the signed-in layout, `WaitTurn` wraps the browser's `fetch` once
per tab: a GET for a screen's data (the `rsc` header) answered 503 is asked
again up to five times with growing, randomly spread waits, under a notice
(`src/lib/wait-turn.ts`, plan 057).

**Why:** the host's refusal made Next reload the whole address, the person
saw the host's error page and reloaded by hand: the most expensive request,
repeated by everyone refused in the same minute. Waiting in turns asks for
less and shows no error.

**Forecloses / to know:** it relies on Next asking for screens with the
global `fetch` and the `rsc` header (checked on Next 16.2: re-check after an
upgrade; the screen test fails if it stops working). Saves (POST) are left
alone on purpose: a refused save may have run. A real 503 of the tool's own
would also wait about a minute before showing. No service worker: it would
also cover a full reload, but a faulty one stays in people's browsers.

## 0071 — No "waiting" boundary around a page: the skeleton is shown by the link

**What:** `(app)/loading.tsx` is removed. The tool's link shows the skeleton
when pressed (`screenOpening`, `PageFrame`); the menu's numbers arrive through
a promise read in an effect (`MenuWithCounts`), not a Suspense boundary; the
cases list's late parts take a new `key` on each drawing (plan 058).

**Why:** on a production build, a screen drawn again in a save's answer was
often not shown when a Suspense boundary already on screen had to wait for a
part of that answer: the Progress card of a case followed 2 of 8 saves (8 of 8
without the boundary). People saw old figures after saving. `pnpm dev` and the
screen tests did not show it.

**Forecloses / to know:** do not add a `loading.tsx` under `(app)` (a unit
test refuses it) nor a Suspense around a whole page. A late part inside a page
may keep its Suspense only with a `key` that changes on every drawing (it then
shows its fallback for a moment after each save). Check "is the screen drawn
again after a save" on `next build` + `next start`, never on `pnpm dev`. The
skeleton needs `@/components/link`: a `router.push` shows none. After a full
reload nothing shows until the screen is whole.

## 0072 — Screens are kept in the browser for three minutes, not 30 seconds

**What:** (plan 059) `experimental.staleTimes.dynamic = 180` in
`next.config.ts` (it was 30, DECISIONS 0058).

**Why:** the free hosting plan carries about four people opening screens in
the same minutes (step test of 2026-12-12); a screen that comes back from the
browser is not asked for at all. Step 3 of the owner's idea of turns.

**Forecloses / to know:** a change made by SOMEONE ELSE can take up to three
minutes to show on a screen one already had open (a reload of the page shows
it at once). One's own saves still show at once: every save clears the kept
screens, so an action that changes data must keep its `revalidatePath` (or,
like the list's progress box, be followed by `refreshAfterListSaves`). The
setting is one number for everyone, and still experimental in Next.

## 0073 — The screen tests run on the built tool, with the local database forced

**What:** (plan 061) `pnpm e2e` builds the tool and starts it (`next start`)
instead of `pnpm dev`; expectations wait ten seconds; the started tool gets
`.env.local`'s values directly and the run is refused unless they point at
127.0.0.1 / localhost.

**Why:** half the check runs of 2026-12-12 failed on tests unrelated to the
change (first-use compiling in developer mode); developer mode also hides the
"screen not drawn again after a save" fault (0071); and a cloud session's own
keys once pointed the tests at the live project.

**Forecloses / to know:** a deviation from the template's note that `pnpm
e2e` "starts its own dev server". A run takes a build first (a minute or
two). `E2E_BASE_URL` still runs the tests against a deployed address, with no
build and no check of the database: never give it the live tool, the tests
write.

## 0074 — Due actions: the rules in the database, the newsletters asked for after the screen

**What:** (plan 061, 0064) `due_actions` sorts the open works cases into the
thirteen boxes and counts them in the database, in one read; the screen gets
the numbers and the cases of the open box only. The newsletters due (number
and list) are read by the browser once the screen is shown, through the
server action `dueNewsletters`.

**Why:** the screen took 55 to 66 ms of processing against the free plan's 10
ms (DECISIONS 0068); half was working out every unit's newsletter state for
one number, the rest carrying every open case to the server to count there.
26 to 28 ms after.

**Forecloses / to know:** the thirteen rules now live in two places: the
database function (what the screen shows) and `attentionFor` in `checks.ts`
(the tested wording). Change both, and the made-up case in
`due_actions.test.sql`. `dueNewsletters` is a read through a server action,
like `moreCases` (0062): it changes nothing. The newsletters' number shows
"…" until it arrives; a read that fails is tried once more, then shows a
dash.

## 0075 — A case page is read in one database call

**What:** (plan 061, 0066) `case_page(id, month, work, pms)` returns the case
and every part of its page that needs only the id, as one JSON value;
`getCasePage` shapes it into what the separate reads returned.

**Why:** a read costs about a millisecond of processing on the free plan
(DECISIONS 0068) whatever its size; the page made 16 (22 for the admin).
36 → 19 ms for a project manager.

**Forecloses / to know:** the parts are written twice: in `case_page` and in
the separate reads other screens still use (`listAssignments`,
`listCaseRequests`, `getCaseMonthTarget`, …). A new field of one of those
tables comes through by itself (`to_jsonb` of the row); a new filter or order
must be made in both. A new id-only read for the case page goes INTO
`case_page`, not beside it. The function calls `case_figures_settle()` itself
and says which source it read (`saved`), so the page no longer calls
`caseSource()`.

The cases list's frame follows the same decision (0067, plan 061 step 5):
`cases_list_frame` / `getCasesListFrame` give the scope, the zones' teams, the
PM and contractor filters, the PMs to give a case to and the legacy dates in
one read. A new choice list for the cases list goes into it.

## 0076 — The paid date is the invoice date; the zone is the sector

**What:** (plan 062 step 1, 0068, owner 2026-12-13) a trigger on `cases`
(`cases_fill_from_invoice`) gives a case with no paid date its invoice date,
and a case with no zone its sector, else the zone of the unit's other cases,
else (plan 063, 0073: the Invoice Summary has no Sector column) the zone the
cases of units with the same leading letters carry, when at least 10 carry a
zone and 95% agree; split neighbours give nothing.
It is named to run before `cases_stream_default`, so the stream follows in
the same save. Historic records are skipped. The existing cases were filled
once, each value in the change history.

**Why:** iGouna's invoice files have no paid-on column, so imported cases had
no paid date, and with it no stream, no planned dates and a line on Due
actions. The owner's rule: an extra-works invoice is entered when it is paid.

The same trigger gives a case with no client name the one name the unit's
other cases carry (0072, plan 062 step 5): a unit has one client, and cases
that never passed through an invoice file came in nameless.

**Forecloses / to know:** an empty paid date cannot be kept on a case that has
an invoice date (it is filled again when the invoice date, zone, sector or
unit is next written). The trigger runs only when one of the columns it reads
is written (`update of …`): a new column the rule should read must be added
to that list. Triggers on `cases` run in name order: a rule that must run
before the stream is worked out needs a name before `cases_stream_default`.

## 0077 — Whoever holds a case saves the client's email

**What:** (plan 062 step 2, 0069, owner 2026-12-13) `set_case_client_email`
lets the admin or whoever holds the case (`holds_case`: the PM, their team
leader) add or change the client's email from the case's Client emails tab.
It writes where the admin's tools write: `units.client_emails` when the unit
is in Units, else `cases.client_email`.

**Why:** 450 of 581 open cases had no client email, and only the admin could
add one; the PM is the person who has the address.

**Forecloses / to know:** a PM's save on a unit reaches the unit's other
cases, another PM's included (one unit, one client: DECISIONS 0039), but not
its legacy cases (the legacy guard would refuse the whole save; they take it
at the admin's next change). A PM cannot empty the address: an empty unit
email means "follow the invoice file again", which stays the admin's choice.

## 0078 — A team's PMs read and work on the team's unassigned cases

**What:** (plan 062 step 3, 0070, owner 2026-12-13) `my_case_ids()` and
`holds_case()` count, for every active PM of a team, the running works cases
nobody holds in the team's zones (`my_team_ids()`). Assigning stays with the
leader and the admin (`assign_refusal`, untouched).

**Why:** new cases waited unseen until the leader gave them out; the team
wants to start on them.

**Forecloses / to know:** "holds" no longer means "is assigned": on an
unassigned case several people hold it at once, and it ends for the others the
moment it is assigned. A rule that must mean "is the assigned PM" has to ask
`assignments`, not `holds_case`. Newsletter rules (`pm_holds_unit`,
`my_nl_unit_ids`) still ask assignments only. A PM's team is matched by name
(`project_managers.team` = `teams.name`, trimmed, any case), as elsewhere.

## 0079 — The Before Delivery newsletter is the After Delivery page with its own items

**What:** (plan 064 step 1, 0074, owner 2026-12-13) a Before Delivery
newsletter now carries a time schedule and the left column of the owner's
monthly example (`src/lib/newsletter/before-delivery.ts`: one planned finish
card, EW Status, EW Actual Progress, no elapsed time, a delivery-date line and
a "Unit Handing Over" line on the schedule, the amount in dollars, the footer
"Monthly Newsletter"). The view carries `beforeDelivery.monthly`; the page and
the PowerPoint both branch on it.

**Why:** the owner sends these monthly and wants the page the clients already
know from the earlier monthly newsletter, at the After Delivery page's sizes.

**Forecloses / to know:** a snapshot frozen before this has no `monthly` mark
and keeps the earlier page (both code paths stay). The dollar amount is the
invoice total in its own currency where the rate is above 1.5: `cases` stores
no currency name, and the foreign-currency invoices are in US dollars; one
ticked case without it and the page shows LE. `newsletter_quotations` and its
`_saved` twin gained `amount_usd` at the end. The schedule editor still frames
a Before Delivery case by its planned start and Max Contractual.

## 0080 — The handover page is made in the browser and not stored

**What:** (plan 064 step 3, owner 2026-12-13) the work handover email can
carry a one-page picture in the After Delivery newsletter's photo design
(`src/features/client-emails/handover-page.ts`, drawn by `NewsletterCanvas`
with the "photos" master). The PM picks the photos from their computer; they
are shrunk in the browser and go into the draft as an inline JPEG and a PDF.
No table, no storage, no new dependency.

**Why:** the owner wants the handover email to look like the newsletter, with
photos. A handover is sent once, so keeping the page would add storage and a
picker for something nobody reopens; the handover file is still uploaded and
kept as before.

**Forecloses / to know:** a page cannot be reproduced later from the tool:
the sent email is the record. The page is drawn only after the PM ticks it,
so the case page costs nothing more to open; its two reads (companions'
amounts, the photos master) run only while a handover email is due. The
amount is in LE for every stream.

## 0081 — A handed-over unit with no dates makes its cases After Delivery; no stream never hides progress

**What:** (plan 067, migration 0076) `stream_by_dates` answers After Delivery
for a unit with no delivery and no handover date whose status is one of the
handed-over words `case_overview` already uses. `month_extra_progress` (and its
saved twin) lists a case with progress and no target whatever its stream.

**Why:** the owner's progress on a case added mid-month (GS-11438, about EGP
940,000) counted nowhere on Targets: the unit, sold in 2002 and handed over,
carries no dates, so the case had no stream and was left out silently.

**Forecloses / to know:** a unit wrongly marked "Handover" in the source files
and with no dates gives After Delivery to a new case: the admin corrects the
stream on the case (a set stream is never touched). A unit with any date keeps
the rules by the dates. A no-stream case is in the Targets list and its totals
but in neither stream card.

## 0082 — A month's starting progress is kept; a PM lowers a figure down to it; the gap is against what was achieved

**What:** (plan 068 step 1, migration 0077) `month_poc_start` holds each works
case's progress on the 1st, taken once per month by the existing `pg_cron` job
(`case_figures_run`). Targets, the month's gain and progress with no target
start from it (`month_start_poc`: the snapshot, else the last figure dated
before the 1st). `record_poc` lets a PM lower a figure, with a reason, down to
that start. The Targets cards' gap is the requirement minus achieved so far.

**Why:** the owner, 2026-12-20: a snapshot on the first of the month, PMs
correct their own figures of the month, and the gap follows the actual
progress whether or not a case had a target.

**Forecloses / to know:** a planning sheet loaded after the 1st with a date in
the month before no longer moves a case's start: its progress counts in the
month it is loaded (load such a sheet before the 1st, or the admin corrects
the case). The snapshot is taken by the first job run of the month, so within
10 minutes of midnight in El Gouna; if the job is down, the start falls back
to the worked-out figure and nothing breaks. The planning figure "requirement
minus targets" is no longer on the cards. A PM can reopen a case completed
this month by lowering it under 100%.

## 0083 — A figure below the month's start is a request the admin approves

**What:** (plan 068 step 2, migration 0078) `case_requests.kind` takes
`lower_progress` with `new_poc`; `request_lower_poc` writes it and
`decide_case_request` records the figure on approval. The progress box turns
the database's refusal (`detail = below_month_start`) into "Send for approval".

**Why:** the owner: "the admin approval to be if the poc is less than what was
start of the month", and chose a request on the Requests screen over the admin
typing the figure.

**Forecloses / to know:** a case has one waiting request of any kind, so a PM
with a finish-date request waiting cannot ask to lower the progress until it
is decided or withdrawn. The approved figure is entered under the admin's
name with the PM's reason. Lowering an approved figure moves earlier months'
progress in no report: it counts as nothing gained this month, not as a loss.

## 0084 — Contractor invoices are reviewed from the files in the browser; revenue is on the PM's progress

**What:** (plan 075, migration 0080) the admin's Contractor invoices screen
reads the Red Sea contractors' workbooks in the browser (`parse.ts`, three
layouts found by their headings), asks one admin-only function
(`contractor_invoice_lines`) for the agreements of the serials it found, and
works out per line: revenue = case invoice before VAT x agreement / dry cost
of the case x progress, on the PM's progress from the month's start to its
end (`match.ts`). Nothing is stored.

**Why:** the owner reviews these four invoices every month by hand with
lookups, gave the revenue rule and chose "use the pm progress". Reading in
the browser keeps the files out of the tool and off the Worker (10 ms limit);
no new table means nothing to hand over or back up.

**Forecloses / to know:** a case has one PM figure, so two agreements of a
case move together. The dry cost is the one on record, else the sum of the
case's agreements (a note says so); an agreement above the dry cost gives a
share above 100% and a note. A serial is reused by other contractors: the
match is system + contractor (the subcontractor's name holds "Red Sea" and
"Golf" / "Marina", `CONTRACTOR_WORDS`) + serial. Another contractor or a new
file layout needs a reader added in `parse.ts`. Admin only (dry cost); the
contractor's progress in the tool (`agreement_progress`) is not fed from
these files yet (a later step).

## 0085 — A month's approved contractor invoices are kept: the contractor's lines and the admin's totals only

**What:** (plan 079, migration 0081) a new admin-only table
`contractor_invoices`, one row per month + finance system + contractor: the
lines of the contractor's file that moved or are not at 100% (as a JSON list,
each with the total approved, null when it is the contractor's own), the
count of lines read, and the totals as they stood when saved. The tool's side
(agreement, dry cost, PM progress) is not stored: Open asks
`contractor_invoice_lines` again. A file is saved in its own request.

**Why:** the owner asked to "save the approved invoice per month in the
system". Keeping only the contractor's side and the decision keeps the row
small (about 40 KB for the largest file), keeps the dry cost out of a second
place, and lets a saved month be continued. One request per file stays well
inside the host's request size and the 10 ms limit.

**Forecloses:** a saved month does not freeze the revenue: reopened later it
is worked out on the tool's figures of that day (the totals of the saving day
stay in the list). The contractors' Excel files are not kept. The table was
not in "Download a full copy" at first; the owner asked for it on 2026-12-21
(0083: two sheets). Nothing feeds `agreement_progress` from it.

## 0086 — A scope that is a fee makes the case a fees case

**What:** (plan 083, migration 0082) a trigger on `cases`, before an update
of `scope_of_work` by a signed-in person: when the new scope is a fee by
name (`fee_type_of_scope`: Land Utilization, Storage fees, Violation, Admin
fees, Design fees, the whole scope and nothing else) and the case is a works
case, not historic, with no progress above zero, it sets category Fees, the
fee type and the status Fees, and writes the change to the case history. The
migration converts the cases already like that with nobody on them and no
progress (three on live, all Land Utilization).

**Why:** the owner set a case's missing scope to Land Utilization and it
stayed a works case shown as "Unassigned · team"; the Category box had to be
changed as well, which nobody knew.

**Forecloses:** the list of fee scopes lives in the function, not on a
screen; a looser match (`guess_fee_type`, used by the import on the service
text) is not used here because "Storage Room" is works. The way back is not
automatic: changing the scope to a works one leaves the case Fees until the
admin sets Category to Works. Script loads are not touched.

## 0087 — The Inventory sheet only adds units and fills gaps; the weekly reminder is read from the upload histories

**What:** the Inventory Compiled Sheet is a fourth unit source file (0084).
It adds a unit the list does not have and fills a project or built-up area
that is empty; it never replaces a value. The admin's weekly reminder (Due
actions) shows, for seven files, the day of the last applied upload, read by
`weekly_update_status()` from `unit_imports` and `import_batches`; due = not
uploaded since Sunday in El Gouna.

**Why:** the owner asked for a reminder of the weekly uploads and for the
inventory file to count. In the files of 2026-12-22 the inventory lists
2,585 units, 566 of them not in All Sales (unsold), which Ready Units also
names; the two files agree on every shared unit's project, but a figure
that differed would otherwise flip each week with the order of the uploads.

**Forecloses:** no email or phone notification (template: no notification
pipelines), the reminder shows while the tool is open; the Client Relations
handovers file is not on the weekly list (not asked); a wrong project or
area on a sold unit is corrected by All Sales or by hand, not by Inventory.

## 0088 — A Before Delivery case not finished after its window has ended is Behind

**What:** `bd_status` (0085) answers Behind for a running case once today is
past the window's end (30 days before the unit's delivery), before the Ahead
and the 14-days rules. Completed, Hold, Cancelled, Not due and At risk for
handover still come first.

**Why:** RE-1667 (10%, delivery date passed, first progress on 20 December)
read "On track": its window starts at the first progress, which was after
the window's end, so the window had no days and "more than 14 days behind"
could never be true. 18 running cases on live read On track that way on
2026-12-22, none read Ahead.

**Forecloses:** no 14 days of tolerance after the window's end: 99% the day
after is Behind until the case is completed or put on hold.

## 0089 — The admin sets a case's Contract finish by hand

**What:** `cases.contract_finish_set` (0086), typed by the admin on the case
page's Contract finish box with a note, replaces the worked-out date, earlier
or later, until it is cleared. Max contractual, delayed days and the
contractual target follow. On a Before Delivery case the planned finish
(30 days before) and the status window follow it too.

**Why:** the owner asked why the admin could not change it. The only way was
a revised contractual finish, which can only move the date later (the later
of the two wins), or changing the days / the unit's delivery date.

**Forecloses:** the Before Delivery newsletter's Planned Finish card stays
the unit's delivery date (owner, plan 064); a date set by hand no longer
follows a change of the contractual days or of the unit's delivery date
until the admin clears it.

## 0090 — On a first load the server draws the frame and the skeleton, the browser draws the page

**What:** `PageFrame` shows only the skeleton when drawn on the server; the
page's content, already carried in the answer, is drawn in the browser
(plan 086). "/" is answered in the middleware with the way to /cases.

**Why:** on the free hosting plan the first load of an address cost up to
twice a move inside the tool (75 against 37 ms for a PM's cases list), and it
is what a person does after an error page. Measured after: 58 ms.

**Forecloses / to know:** no page content in the first HTML (nothing reads
it: every screen is behind the sign-in); a redirect or "not found" decided by
a page arrives as 200 and is finished by the browser, so do not rely on the
status code of a screen under `(app)`. Sign-in screens are not touched.

## 0091 — Progress on a case with no PM counts toward no PM's targets

**What:** On Targets, a project manager (and a team leader) sees only the
lines of cases that have a PM. An open case nobody holds in the team's zones
stays readable to the team (0070, DECISIONS 0078: to pick it up) but is not
listed on their Targets and its progress is not added to their achieved
figure. The admin's Targets still lists these lines (PM filter "(No PM)") and
counts them toward the requirement.

**Why:** In December a team leader's screen showed the team 170,000 ahead
while the same four PMs in the admin's view were 415,000 behind: two cases
with no PM had 585,000 of progress and no target (no PM = no target), which
only added to "achieved". Checked signed in as the leader: every other line
was identical in the two views.

**Forecloses:** Nothing. The lines are left out on the Targets page
(`hasPm`), not in the read rules: the cases list and the case page are
unchanged.
