# 071 — The Columns menu applies once, when it closes

**Asked (owner, 2026-12-20):** "in rearranging the columns i want the refresh
to be not after each up and down, but at the end or after leaving the list".

Each tick or arrow saved the choice and drew the whole list again. Now the
menu keeps the arrangement to itself (`draft` in `column-chooser.tsx`) and
saves it once when the menu closes (Esc, a click outside); nothing is saved
when nothing changed. "Standard view" still applies at once. No database
change; the saved cookie is as before.

Checks: the two Columns screen tests in `tests/e2e/register.spec.ts` now
expect the list unchanged while the menu is open; tried on the test copy.
