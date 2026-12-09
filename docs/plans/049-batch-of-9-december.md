# Plan 049 — the owner's batch of 9 December, in five steps

Asked 2026-12-09, with "review all the edits before doing them, do not
destroy anything, the PMs are working on the site". So: five steps, one pull
request each, merged one at a time on the owner's word. Cases already in the
register keep their PMs throughout.

The owner's answers (asked the same day):

- a new case's zone gives it a **team**; the team leader picks the PM
- a team leader assigns among their own team, and takes Unassigned cases in
  their team's zones only
- External furniture is out of Targets completely
- "No PM" is fixed, not removed
- (not answered, the recommendation stands) December's issued targets are
  left as they are; the Zones screen lists every zone and sector name seen

## Step 1 — the cases list (this pull request)

- **Enlarge**: `src/components/enlarge.tsx` wraps the list; a button lays it
  over the whole screen (under the dialogs), Close large view or Esc puts it
  back. Same rows, same boxes (progress, note, PM), the list still grows.
- The combined **Behind or delayed** button is removed; Behind schedule and
  Delayed stay. `sched=late` still opens (saved addresses).
- **No PM** = the running cases nobody holds (`OPEN_STATUSES`). It listed the
  7,000 old finished cases too, worked their schedules out and timed out.
- No database change.

## Step 2 — sort by any column on every list

Built:

- **The cases list** sorts in the database, so the whole list is sorted and
  not only the rows on screen: every column now has a sort key
  (`SORT_KEYS`, `columns.ts`). What the case itself holds (unit, stream,
  quotation, amount, scope, note, case, zone) is sorted without working any
  schedule out; PM, contractor, progress, client and backlog go through the
  view, as Max planned already did.
- **Every other list** (22 tables: Targets, Contractor targets, Due actions,
  Units, a unit's cases, Finance, Activity, Requests, Import history, Data
  feeds, Dashboard, the case page's tables, Edit in bulk, Project managers,
  Users, Holidays, the upload previews, newsletter storage): `SortBody`
  (`src/components/sort-body.tsx`) takes the place of the table body. It reads
  what the cells show (`cellSortValue`: amounts, percentages, dates) and
  React puts the rows in that order, so nothing about a row changes. Blanks
  stay at the bottom; a total row stays on top (`data-sort-fixed`); the order
  is set at the click, so a row being typed in does not jump.
- Emails and the newsletter Units list were sortable already and are left.
- A list the screen cuts (Activity's latest entries, "first 200") sorts the
  rows it shows.
- No database change.

Not checked with data: Contractor targets (the local copy has no contractor
month); it uses the same piece as Targets.

## Step 3 — contractual durations in bulk (admin)

Built, on Edit in bulk (admin only, as the page is):

- **Ticked rows**: a days box beside the PM one; "Set days on ticked rows"
  puts the number in their Contractual days cells, saved with the sheet's
  Save and note like any typed cell.
- **Durations for a list** (`duration-list.tsx`): paste quotation numbers,
  one a line, with their days (two columns from Excel, or "12345, 90") or one
  number of days for all. `readDurationList` reports any line it cannot read
  and guesses nothing. Check (`setDurationsByQuotation`, `apply: false`)
  changes nothing and shows every case found with its days now and the new
  ones, and the numbers not in the register. Apply saves through
  `admin_bulk_save`: one note, the case's history, revertible from Activity.
- Works cases, historic left out. No database change: the admin-only check is
  the action's `requireRole("admin")` and the database function's own.

## Step 4 — External furniture out of Targets

Built (migration 0053, DECISIONS 0063):

- `target_excluded(scope)`: the scope is exactly "External furniture"
  (scope of work, or the iGouna service when no scope is set).
- `target_recalc` (0048's, with one more condition) leaves those cases out:
  no target line, so nothing in what the stream adds up to, the achieved
  figures or the totals; a raise to meet the requirement cannot land on them.
- `month_extra_progress` leaves their progress out of "progress with no
  target".
- December's issued targets are not touched. They change only when the admin
  presses Reset and recalculate (then the 5 open furniture cases drop out).
- Not changed: the case in the register, the cases list, the PM's own totals
  row on the cases list (the PM's progress, not Targets).
- Test: `supabase/tests/targets_furniture.test.sql` (7 checks).

## Step 5 — zones, teams, automatic assignment

Built (migration 0054, DECISIONS 0064):

- `zone_teams` (zone name as a key → team; RLS: everyone signed in reads, the
  admin writes; `audit_row`). `zone_team_id(zone, sector)`: by zone, then by
  iGouna sector. The team of a case with no PM is looked up, never stored.
- Project managers → **Zones** card (`ZonesCard`, `listZoneNames`,
  `setZoneTeam`): every zone / sector name the works cases carry, with counts.
- `my_case_ids()` gives a team leader also the running works cases nobody
  holds in their team's zones (`my_led_team_ids()`); 2 ms for a PM who leads
  nothing, 30 ms for a leader of every zone on the local copy (663 open).
- `assign_refusal(case, pm, shared)` is the one rule; `assign_case` /
  `unassign_case` ask it. TS twin `canAssign(user, leadsTeam)`; the actions
  ask `requireAssigner()`. The list and the case page offer a leader their
  own team's PMs (`my_pm_scope` now carries `pm_ids`, `led_team_ids`).
- `import_finish`: a new works case of the batch, still unassigned, on a unit
  with a running case held by active PMs → those PMs, Not started, a note on
  the assignment; `import_batches.auto_assigned` counts them.
- Existing cases: none is changed by the migration. Nothing is assigned until
  the admin chooses a team for a zone, and then only "who sees it" changes.
- Tests: `supabase/tests/zones_teams.test.sql` (32 checks),
  `tests/unit/teams-zones.test.ts`, `cases-permissions.test.ts`, e2e.
