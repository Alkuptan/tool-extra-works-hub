# Plan 054 — saved case figures

**Status: plan only. Nothing is built until the owner agrees.**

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
- New view `case_list`: `cases` joined to `case_figures`, same column names as
  `case_overview`, so a list changes one word to read it.
- **The case page keeps reading the live calculation.** What a person sees on
  the case right after saving is always exact.

## Keeping the figures right

1. **On every change.** Triggers on `cases`, `poc_updates`, `agreements`,
   `assignments`, `case_links`, `units`, `project_managers` and the holidays
   table refresh the cases concerned in the same save: the case itself, the
   cases that follow it in a sequence of works, and the unit's other cases
   when a unit date or the unit's total changes. One case costs about 0.3 s.
2. **Bulk changes.** A save that touches more than 200 cases (an import, a
   script load, a holiday) marks them `stale` instead, so it cannot pass the
   8 s limit. A scheduled job refreshes stale rows every 5 minutes.
3. **Every night.** Target today, delayed days and the statuses move with the
   date. The same job works every case out again at 00:10 Cairo time. Being a
   full recalculation, it also repairs anything a trigger missed.
4. **Checked.** `case_figures_drift()` counts cases whose saved figures differ
   from the live calculation. It must be 0 in the database tests after each
   kind of change, and the admin sees it (with the time of the last
   recalculation and a "Work out now" button) on the Activity log page.

The scheduled job is `pg_cron`, inside the database: no new service, no new
dependency. It is the project's one scheduled job in the cloud (RULES allow
one); recorded in DECISIONS with the build.

## What people would notice

- Lists open faster. No figure, column or rule changes.
- After a bulk import or script load, list figures catch up within 5 minutes
  (the case page is exact at once).
- Who sees what does not change: `case_figures` carries the same read rules
  as `cases` (`my_case_ids()`), tested as PM, team leader and viewer.

## Steps — one pull request each, each measured on the live site

1. **The table, the triggers, the job, the check.** Nothing reads it yet.
   Left running on the live site for a day; drift must stay 0 before step 2.
2. **My cases / All cases** read `case_list` (rows, totals, filters, sort,
   export). Old and new compared for the admin, a PM, a team leader, a viewer.
3. **Due actions and Emails.**
4. **Newsletters** (`newsletter_quotations`, the unit index).
5. **Dashboard, Targets, Contractor targets, Data feeds.**
6. **Ten people again**, at a quiet hour, with the owner's go-ahead.

Any step can be undone by pointing its screen back at `case_overview`; the
table can stay or go without touching the rules.

## Risks, and how each is held

- _A saved figure is wrong._ The drift check in tests and on the admin's
  page; the nightly full recalculation; the case page always live.
- _A save becomes slower._ About 0.3 s more when one case changes; bulk saves
  only mark rows. Measured in step 1 before anything reads the table.
- _The job stops._ The admin's page shows when figures were last worked out
  and warns after 26 hours; "Work out now" runs it by hand.
- _Database size._ About 7,000 small rows: negligible against the 400 MB budget.

## Not in this plan

A paid database or hosting plan; a move off Cloudflare / Supabase; changes to
any schedule rule.
