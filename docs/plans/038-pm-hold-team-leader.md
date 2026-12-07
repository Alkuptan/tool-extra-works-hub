# 038 — The PM's own hold; team leaders read their team

Asked 2026-12-07: "the hold change to and from by the pm is not available for
them, also dont make it as a request to be approved by the admin, make it the
pm responsibility; I want the team leader to see the cases of his team — his
and their targets, newsletters, due and so on." Hold dates: always move both.

## Database (0044)

- `pm_set_hold(case, on, reason)`: own case, open, not legacy; records a
  `direct` request and calls `apply_hold` with `both`; drops a waiting hold /
  resume request.
- `my_pm_ids()`, `my_case_ids()` through it, `pm_reads_unit`,
  `can_read_nl_unit`, `client_emails_select`; `my_pm_scope()` for the screens.
- No new table, no new role.

## Screens

- Case page: the "Finish date and hold" card shows on every works case (it was
  hidden on a case never held — the fault the owner saw). `HoldForm` for the
  PM's own case; `RequestForm` asks for finish dates only.
- My cases: own cases only (`pm_ids` contains the PM), also for a leader.
- All my cases / Targets / Due actions: "My team's …" titles and the PM filter
  for a leader. Newsletters: a team mate's unit is read-only.

## Tests

`supabase/tests/pm_hold_team.test.sql` (20 checks), `canSetHold` unit test,
`pnpm verify`, `pnpm e2e`; by hand as a leader on the dev server.

## Not now

- A leader acting on a team mate's case (progress, hold, emails).
- Choosing which dates a PM's hold moves (always both; the admin can choose).
