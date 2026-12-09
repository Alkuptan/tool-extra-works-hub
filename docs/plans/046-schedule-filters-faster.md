# Plan 046 — the schedule filters answer faster

Asked by the owner, 2026-12-09: "make the schedule filters faster".

## Why they were slow

A schedule is worked out, not stored: to list the late cases the database
worked out the schedule of every works case (about 2–3 s on the live data)
and then kept the few it wanted.

## Change

Behind, Delayed, On schedule, Ahead, Not due, On track and At risk can only
belong to a running case (Unassigned, Not started, In progress): a held,
completed or cancelled case carries its own status as its schedule. The list
now asks for the running cases only when one of those buttons is pressed
(`RUNNING_SCHEDULES`, `RUNNING_STATUSES` in `src/features/cases/schema.ts`,
used by `listCases`), so the schedule is worked out for about 530 cases.

## Measured on the live database (service key, from the cloud session)

| Filter            | Before     | After      | Cases (same) |
| ----------------- | ---------- | ---------- | ------------ |
| Behind or delayed | ~1.9–3.7 s | ~0.8–1.1 s | 179          |
| Delayed           | ~1.8–2.1 s | ~0.7–0.8 s | 18           |
| On schedule       | ~2.2–2.4 s | ~0.8–1.1 s | 52           |

About 0.25 s of each figure is the trip from the session to the database.

## Kept true by a test

`supabase/tests/schedule.test.sql`: no case outside the running statuses
carries one of those schedules. Checked on the live data too: none.

## Not now

Sorting the whole list by Delayed days or Schedule with no schedule filter
still works out every case; storing the schedule figures is the larger change
noted in plan 043.
