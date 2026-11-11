# 003 — Finish-date requests and holds

Roadmap item 2 plus the owner's hold flow. Spec: `docs/SPEC.md` → things 8
and 9, screen 11, role table.

## Decisions taken with the owner (2026-11-11)

- The PM proposes which finish (planned / contractual / both); the admin may
  switch it before approving.
- Admins get a Requests screen with a waiting count in the menu.
- A hold needs the admin's approval; so does resuming.
- On approving a hold the admin chooses which finish dates it moves when it
  ends (planned / contractual / both / none).

## Database (`0010_case_requests.sql`)

- `case_requests`: one list for finish-date, hold and resume requests and the
  admin's direct changes (status `direct`). One waiting request per case.
- `case_holds`: start, end, which dates it moves, the status before.
- `case_hold_totals` view: days on the current hold, total, count.
- Functions: `request_case_change`, `withdraw_case_request`,
  `decide_case_request`, `admin_case_change`; internal `apply_finish`,
  `apply_hold`. RLS: read as the case; no direct writes.
- Trigger `cases_guard_hold`: nothing but the flow moves a case into or out
  of Hold (status box, admin field form, imports).
- On resume: revised finish = Max Planned + days held, contractual revised
  finish = Max Contractual + days held, as the hold's choice says.

## Screens

Case page card "Finish date and hold" (counter, PM request form, waiting
request with Withdraw / Approve-Reject, admin direct change, history).
`/requests` for admins. Status box no longer offers Hold.

## Tests

`supabase/tests/requests.test.sql` (30 checks: each role, the 20-day shift,
old holds, direct changes, no table writes). Unit: `requests-schema.test.ts`.

## Not now

Notifications to the admin or PM (no email from the tool), bulk decisions.
