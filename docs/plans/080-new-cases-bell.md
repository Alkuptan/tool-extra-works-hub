# 080 — A bell for the newly added cases

**Asked (owner, 2026-12-21):** "a bill on top right that gives notifications
for the newly added cases, like from week to week ... it opens like a floating
window near the button, doesnt obstruct the view".

## What is built (no database change)

- `listNewCases` (cases/queries.ts): works cases, not historic, added in the
  last 14 days, newest first, at most 300, by RLS. A failed read gives none.
- The layout starts the read and does not wait (like the menu's numbers);
  `NewCasesBell` takes it in an effect: no Suspense (DECISIONS 0071) and no
  server action (it would reset the header's "As of").
- The window is the existing dropdown, not modal: last 7 days / the 7 days
  before, 60 lines a group, a click opens the case.
- The number = added since the bell was last closed (localStorage, per
  browser); never opened = the last 7 days.

## Not now

Cases newly assigned to a PM (as opposed to newly added); other kinds of
notification; remembering "seen" across devices.

## Checks

`tests/unit/new-cases.test.ts`; in a browser on the test copy as admin, PM
(own cases only) and viewer at phone width: number, list, closes, number
gone after closing and after a reload, a click opens the case.
