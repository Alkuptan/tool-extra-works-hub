# 037 — Speed, step 2: ask together, not one after another

Follows plan 036. A screen's wait on the live site is mostly trips to the
database; a group of reads asked together costs one trip's time, a chain of
groups costs one per link.

## This step

- Case page (`cases/[id]/page.tsx`): after the case itself, every read the
  open tab needs is asked in one go. It was nine groups one after another.
- A unit's newsletter page (`newsletters/units/[id]/page.tsx`): the unit's
  client, "sent this cycle", timeline templates and reusable schedules join
  the main group. It was five steps after the unit; now one.
- Nothing about what a screen shows, or who may see it, changes.

## Looked at and left

- Buttons: a save is already one check + one database call, then the screen
  it sits on reloads. It gets faster with that screen; showing a result before
  the save is confirmed was not done (over 100 actions, and a refused save
  would have to be undone on screen).
- Slow reads: My cases' month figures (`case_month_progress`, 0.4–0.6 s) and
  due emails (`case_email_status`, 0.1–0.3 s) are calculations over every
  case. They already run beside the other reads; making them cheaper means
  reshaping those views, which feed targets — its own step, with its own tests.

## Tests

`pnpm verify`, `pnpm e2e`; by hand: every tab of a case and a unit's
newsletter open as admin, PM and viewer.
