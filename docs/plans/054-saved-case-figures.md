# Plan 054 — saved case figures

**Status: steps 1 (0056), 2 (0057), 3, 4 (0058) and 5 (0060) built. Step 6 wait for the owner's go-ahead, one at a time.**

## Why

Ten people on the live site at once failed on about nine screens in ten
(2026-12-10). Measured afterwards on the live site, one PM alone (982 cases):
My cases 7–9 s, Due actions 7–9 s, Newsletters 9–10 s, Emails 6–7 s. The
database stops a read at 8 s.

Every list reads `case_overview`, which works out each case's dates, today's
target, delayed days and schedule status from seven other tables on every
read. On the free database one such read takes 1–1.5 s (a plain read of
`cases` takes 0.3 s), and a screen makes 5 to 12 of them at once. The same
reads are 10–20 times faster on the local copy: there is no faulty screen,
the work is too much for the free database.

## The idea

Work the figures out when something changes and once a night, keep them in a
table, and let the lists read the table.

- `case_overview` stays exactly as it is. It remains the one place where the
  rules live, and the source the saved figures are copied from.
- New table `case_figures`: one row per case with the 28 columns
  `case_overview` adds to `cases` (progress, agreements, contractor, PM names,
  planned and contractual dates, target today, delayed days, the schedule
  statuses, Before Delivery window and status, legacy tag), plus
  `worked_out_at`.
- New view `case_saved`: `cases` joined to `case_figures`, same column names as
  `case_overview`. A list first calls `case_figures_settle()` and reads
  `case_saved` when it answers true, `case_overview` otherwise (step 2,
  DECISIONS 0066: `caseSource()`).
- **The case page keeps reading the live calculation.** What a person sees on
  the case right after saving is always exact.

## Keeping the figures right (as built in step 1, DECISIONS 0065)

1. **Every change marks, it does not recalculate.** Triggers on `cases`,
   `poc_updates`, `agreements`, `assignments`, `case_links`, `units`,
   `project_managers` (name) and `holidays` mark the cases concerned as
   waiting: the case, its unit's other cases, the cases that follow it in a
   sequence. Marking is one small write, safe inside the loops of the import
   and the sheet loads (measured: 5 ms on one save, 0.2 s on 5,000 cases).
2. **A waiting row is never used.** A reader takes a saved row only when it
   is not waiting and was worked out today; otherwise it asks the live
   calculation. So a list is never wrong, only slower for the waiting cases.
3. **The job.** `pg_cron` every 10 minutes: batches of 250 waiting cases,
   each saved on its own, taking only rows nobody holds. A row from an earlier
   day waits too, so every case is redone after midnight.
4. **Checked.** Once an hour the job compares 300 cases picked at random with
   the live calculation and records the result; the admin sees it on the
   Activity log, with when every case was last worked out, how many wait, and
   a "Work out again" button. The database test compares every case after
   each kind of change.

## What people would notice

- Lists open faster. No figure, column or rule changes.
- Nothing else: right after any change, a list calculates the changed cases
  live until the job has worked them out again (within 10 minutes).
- Who sees what does not change: `case_figures` carries the same read rules
  as `cases` (`my_case_ids()`), tested as PM, team leader and viewer.

## Steps — one pull request each, each measured on the live site

1. **The table, the triggers, the job, the check.** Nothing reads it yet.
   Left running on the live site for a day; drift must stay 0 before step 2.
2. **My cases / All cases** read `case_saved` after settling (rows, totals,
   filters, sort, export). Done. Old and new compared for the admin, a PM, a team leader, a viewer.
3. **Due actions**, the admin's Requests queue and a unit's list of cases
   read `case_saved` after settling. Done. Measured first: the Due actions
   case list was the one heavy read (1.5 to 2.8 s on the live site for a PM
   with 982 cases; 0.6 s from the saved figures). Emails and the month totals
   on My cases never read `case_overview` (`case_email_status`,
   `case_month_progress`: 0.3 to 0.6 s each on the live site), so they are
   left as they are.
4. **Newsletters** (0058). Done. `newsletter_quotations_saved` and
   `newsletter_unit_index_saved`: the same two lists with the figures taken
   from `case_figures`; the Newsletters list, a unit's page and the
   newsletters part of Due actions read them after settling. The views of
   0043 stay for the single-case checks and when settle says no.
5. **Dashboard** (0060). Done. `dashboard_case_rows_saved` and the twins
   `dashboard_saved` / `dashboard_cases_saved`, made from the originals' own
   text by `dashboard_make_saved()`. Looked at and left as they are:
   Targets and Contractor targets never read `case_overview` (their views
   read the targets tables); the Data feeds have no signed-in reader to
   settle for, are read a few times a day, and stay on the calculation.
   After step 5 the ten-people test was run again (2026-12-11): 57 of 120
   screens worked (6 of 55 the first time). Targets and the single case
   page, still calculating, jammed the database for the rest.
   **5b. The case page** reads `case_saved` after settling (the case, the
   unit's cases, the sequence links); its month target comes from
   `case_targets` + `target_months`, not the 8-table view. Done.
   **5c. Targets** (0061). Done. Measured on the live site: each part of
   `month_targets` is quick, the three worked-out views together (PMs,
   progress, contractor) make it 1.0 s. `month_targets_saved` and
   `month_extra_progress_saved` take the three from `case_figures`; the
   quotation numbers are read for the month's current generation only
   (3,631 rows over 7 generations on the live site, 520 current).
6. **Ten people again**, at a quiet hour, with the owner's go-ahead.

Any step can be undone by pointing its screen back at `case_overview`; the
table can stay or go without touching the rules.

## Risks, and how each is held

- _A saved figure is wrong._ The drift check in tests and on the admin's
  page; the nightly full recalculation; the case page always live.
- _A save becomes slower._ Marking only: 5 ms on one save, 0.2 s on 5,000
  cases (measured locally).
- _The job stops._ The admin's page shows when figures were last worked out
  and warns after 26 hours; "Work out now" runs it by hand.
- _Database size._ About 7,000 small rows: negligible against the 400 MB budget.

## Not in this plan

A paid database or hosting plan; a move off Cloudflare / Supabase; changes to
any schedule rule.
