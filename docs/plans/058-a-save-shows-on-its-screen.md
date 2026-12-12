# Plan 058 — What was saved shows on its screen

Step 2 of the owner's idea of 2026-12-12 (plan 057 was step 1). It was to be
"case page changes show at once without drawing the page again". Looking for
why the case page sometimes kept an old figure after a save (found in plan 056) gave the cause, and the cause is the thing to fix: it affects every
screen.

## What was wrong

After a save the tool draws the screen again in the save's answer. On a
production-type build the browser often did not show that new drawing: on a
case page the Progress card followed 2 of 8 saves; the cases list almost
never followed its refresh. The answer always carried the new figures.

The cause is a "show this while waiting" boundary (React Suspense) that is
already on screen when the new drawing arrives in parts:

- around the whole page: the `(app)/loading.tsx` skeleton of plan 036
  (8 of 8 saves followed with the file taken away; a hand-made boundary in
  its place failed the same way, 1 of 8);
- around a late part inside a page: the PM's totals on the cases list
  (10 of 13 with them, 12 of 12 once they no longer hold the rows back);
- around the menu, whose numbers arrive after the page.

## What changes

1. **No boundary around the page.** `loading.tsx` is gone. The skeleton is
   shown by the tool's link when it is pressed (`screenOpening` in
   `@/components/link`, `PageFrame` in the layout) and taken away when the
   address changes. It now shows at the press (0.17 s in the test with the
   answer held back 2.5 s; before, 2.6 s: only once the answer had started).
   A screen that is up within 0.12 s (kept by the browser) shows none.
2. **The menu takes its numbers without a boundary** (`MenuWithCounts`,
   `NavCount`): it shows what it knows and replaces it when the new numbers
   arrive.
3. **The cases list's late parts get a new boundary on every drawing**
   (`key={drawn}`): the rows are never held back for the totals.

## Checked (production-type build of the test copy)

- Case page: the Progress card followed 8 of 8 saves (2 of 8 before); also
  with the menu's numbers held back 1.5 s, as the admin and as a PM (10 of 10).
- Cases list: the row was what a reload shows 12 of 12 and 6 of 6 times after
  the pause (almost never before).
- Skeleton on ordinary clicks; the eight progress-save checks of plan 056.
- 609 unit tests (one new: no `loading.tsx` under `(app)`), 33 screen tests.

## To know

- A screen opened by `router.push` in code (a filter, "next unit") shows no
  skeleton: the screen on show stays until the next is up.
- After a full reload the browser keeps the old picture until the new screen
  is whole; before, the menu and a skeleton came first.
- Not done: showing a case page change before the page is drawn again. With
  the drawing now reliable it is no longer needed for correctness; each save
  on the case page still costs one drawing of the page.
