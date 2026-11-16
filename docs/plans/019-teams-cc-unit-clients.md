# 019 — Teams and one CC rule; unit clients; storage reset; smaller changes

Spec: `docs/SPEC.md` (who is copied, a unit's client, storage reset, thing
12, the role table). DECISIONS 0038–0040. Asked by the owner 2026-11-16.

## Built

- `0028_teams_cc_unit_clients.sql`: table `teams` (RLS: signed-in read, admin
  write), `app_settings.email_cc`; `units.client_name/client_emails`,
  `set_unit_client`, `set_unit_clients`, trigger `cases_unit_client`,
  `unit_clients_sheet`, `tidy_emails`.
- Teams and email copies: a card on Project managers (teams, leaders, the
  list copied on everything); a PM's team is a choice of those teams.
- Every prepared email uses `ccFor()`; the CC boxes are gone from the
  newsletter Email tab and the email templates.
- Units: Client and Client emails columns; a Client card on the unit page;
  Units → Client names and emails (download template, upload, preview, apply).
- Storage: "Reset the newsletter photos" (count, type REMOVE, delete).
- Case page: the schedule's target for today beside the progress, green at or
  above it, red below; only while the case is running.
- Monthly figures: the form is a card on the Finance page; the page and its
  menu entry are removed.

## Permissions (three places)

Teams / CC list, unit clients and the photo reset are admin only: RLS or the
database function, `requireRole("admin")` in each action, the role table.

## Tests

`supabase/tests/teams_unit_clients.test.sql` (22 checks);
`tests/unit/teams-clients.test.ts`. Browser: admin (teams add / remove, no CC
boxes left, figures on Finance, template download, upload with a bad unit and
a bad email skipped, apply, the case shows the unit's client, target colour,
photo reset count and removal), PM (newsletter CC = team leader + the list;
cannot open the client page).

## Live data notes

- Leaders seeded from the per-PM rules: Team 1 Mostafa Essam, Team 2 Nesma
  Abdelaziz, Team 3 Mohamed Moatasem; the RE team has none yet.
- The list copied on everything starts as the newsletter's 5 addresses.
