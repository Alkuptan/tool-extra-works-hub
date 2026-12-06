# Plan 035 — PM filters, a growing list, due links, Before Delivery rules

Asked by the owner 2026-12-06.

## What changes

- **All cases for a PM** ("All my cases" in their menu): the same page, filters,
  sorting and columns; RLS limits it to the cases they hold now. No bulk
  sheet, adding or assigning (admin only, as before).
- **A list that grows on scroll** in place of numbered pages on All cases:
  50 rows at a time up to 500 (`show` in the address), then "narrow the list".
- **Due actions rows open where the action is** (`actionHref`): email checks
  and "at 100%" open the case's Client emails; old progress opens My cases on
  that case for a PM.
- **Before Delivery cases**: not listed for "no planned duration" or "no
  invoice paid date"; no welcome email owed (migration 0042, the view
  `case_email_status`).
- **Sign-in links**: Continue on /auth/confirm is a posted form, so a mail
  scanner that follows links cannot use the one-time token up.

## Tests

Unit: attention rules and `actionHref`. SQL: a Before Delivery case owes no
welcome email. Screen: a PM opens All cases with the status filter and no
bulk link.

## Not now

Changing how a Before Delivery case's dates are shown on the case page.
