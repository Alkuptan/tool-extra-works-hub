# Plan 039 — One cases page for a PM; a team leader acts on the team's cases

Asked by the owner on 2026-12-07.

## Why there were two pages

- **My cases** was the weekly working page: open cases only, the box to type
  progress, last progress, target and achieved this month, a totals row, the
  emails to send; 50 at a time with one search box.
- **All my cases** (plan 035) was the register view of the same cases: open
  and finished, the admin's filters, sorting, grows on scroll; nothing to type.

## What changes

1. **One page, `/cases`, called My cases** (a leader: My team's cases). It is
   the register list with the working columns, totals, counts and emails box
   added for a PM. It opens on the open cases; "Every status" (`status=all`)
   shows the finished too, without a progress box. `/my-cases` redirects to it
   (keeping `q`); the menu has one entry; Due actions and the home page point
   to it.
2. **A team leader acts on the team's cases.** Migration 0045: `holds_case` and
   `pm_holds_unit` ask `my_pm_ids()` (own PM + the team when leading), so every
   write rule and function that asked "is this mine" now answers yes for a
   team mate's case. No screen needed its own change except the newsletters
   list, which had marked team mates' units read-only.

## Tests

- `supabase/tests/pm_hold_team.test.sql`: a leader records progress and holds /
  resumes a mate's case (under the leader's name), not another team's; a mate
  cannot act on the leader's case.
- e2e: the PM's one list (columns, Open / Every status, old address, bounces).
- unit: the Due actions link for old progress.

## Not now

- A separate "only my own" switch for a leader: the PM filter does it.
- Admins and viewers see the list unchanged.
