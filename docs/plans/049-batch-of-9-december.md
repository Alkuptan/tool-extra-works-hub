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

Every list screen: click a heading to sort by it. The cases list sorts in the
database (every column gets a sort key); the short lists sort in the browser.

## Step 3 — contractual durations in bulk (admin)

On Edit in bulk: tick quotations or paste a list of quotation numbers, type
the days once, one note; each change is logged and can be reverted.

## Step 4 — External furniture out of Targets

No target, and not counted in the requirement, the achieved figures or the
totals. From the next time targets are worked out; December's issued targets
stay unless the owner asks.

## Step 5 — zones, teams, automatic assignment

- Zones screen (admin): a team for each zone / sector name.
- Import of a new case: (1) a running case on the same unit → its PMs;
  (2) else the zone's team, no PM yet; (3) else Unassigned.
- A team leader assigns, shares and reassigns among their team's PMs and
  takes Unassigned cases of their team's zones. Permissions change in the
  RLS / database function, the TS helper, the spec matrix and a test.
