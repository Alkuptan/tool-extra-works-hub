# 022 — Due actions hub; newsletter-only hold; achieved and target columns

Spec: `docs/SPEC.md` (Due actions, Achieved this month, Targets and
Contractor targets lists, Newsletter hold; the role table). Asked by the
owner 2026-11-17.

## Built

- **Due actions** (`/attention`, renamed in the menu): every check has an
  owner (PM or admin); three new ones: welcome email to send, handover email
  to send, request to decide. The page groups the boxes by whose move it is,
  the viewer's own group first. `features/attention/checks.ts`, `queries.ts`
  (`listDueFacts`). No database change.
- **Newsletter hold** is a mark on `newsletter_units` (0031), saved through
  the existing newsletter policies. `hold-actions.ts`, `hold-box.tsx`, the
  Units list badge; a held unit is not owed a send. DECISIONS 0042.
- **My cases**: "Achieved this month" column and a totals row; view
  `case_month_progress` (0031), `listMonthProgress`.
- **Targets** and **Contractor targets**: PM and contractor filters
  (`target-filters.tsx`), the start / target / now / difference columns in %
  and EGP, totals under the headings; `features/targets/progress.ts` holds
  the sums. Views `month_targets` (+ `poc_now`, `contractor`) and
  `contractor_month_targets` (+ `pm_poc_now`). DECISIONS 0043.

## Not built

- Totals on All cases (the list is paged; the request was for the PM's list).
- "On hold" printed on the client's newsletter page: the mark is for the
  team's list only.

## Checked

- `supabase/tests/due_hub_targets.test.sql` (13 checks): the month's start
  with and without an issued target, a PM's own rows only, the views' new
  columns, the hold mark by role and that the cases are untouched.
- Unit tests: owners and the new checks, the target figures and totals.
- Browser, as admin and as a PM: the hub's two groups, both target pages with
  filters and totals, My cases, and a newsletter hold that leaves the case
  in progress.
