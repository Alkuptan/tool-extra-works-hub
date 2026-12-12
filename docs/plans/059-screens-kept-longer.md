# Plan 059 — Screens kept in the browser for three minutes

The owner's idea of turns, step 3 of three (plan 057: a refused screen waits
for its turn; plan 058: a save shows on its screen). Asked 2026-12-12.

## Why

The step test of 2026-12-12 on the live tool: four project managers at a calm
pace work with no failed screen, five meet refusals. The limit is the number
of screens asked for in the same minutes (the free hosting plan, DECISIONS
0068). A screen that is not asked for costs nothing.

## What changes

`staleTimes.dynamic` goes from 30 to 180 seconds (`next.config.ts`). A screen
a person opened in the last three minutes comes back from their own browser,
at once, when they return to it through the tool's links: list -> case ->
list -> another case -> list asks for the list once.

What does not change:

- One's own save: every save clears the kept screens (`revalidatePath`; a
  figure saved from the cases list does it a few seconds later, plan 056), so
  the next screen is asked for again and shows the change.
- A reload of the browser page always asks again.

## The cost

A change made by SOMEONE ELSE (the admin assigns a case, a project manager
saves progress while the admin reads the list) can take up to three minutes
to show on a screen one already had open, in place of 30 seconds. Reloading
the page shows it at once. Help says so.

## Checked (production build, local copy)

- list -> case -> list -> case, and again 45 seconds later: the server was
  asked once (the first opening of the case), then not at all.
- After saving progress on the case page: the list was asked for again and
  its row showed the saved figure.
- The eight progress-save checks of plan 056 all pass unchanged.

## Not now

Showing "as of 2 minutes ago" on a kept screen; a different time per role
(the setting is one number for the whole tool).
