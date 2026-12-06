# 036 — Speed, step 1: run near the database, show the screen at once

Asked 2026-12-06: "make the tool faster, at least double, for pressing actions
and new windows."

Measured locally (12,000 cases): database time per screen 0.1–0.5 s, but 5–20
trips per screen. The wait on the live site is mostly travel.

## This step

- `wrangler.jsonc`: Smart Placement (DECISIONS 0051).
- `src/app/(app)/loading.tsx`: a skeleton shown the moment a link is pressed.
- `src/app/(app)/layout.tsx`: menu counts no longer hold the page back.

## Tests

`pnpm verify`, `pnpm e2e`; by hand: menu clicks show the skeleton in ~0.2 s,
All cases still grows on scroll without the skeleton replacing the table.

## Next (step 2, not now)

- Fewer trips: case page (20), dashboard (13), newsletter and email lists.
- Buttons that show their result before the reload.
- Slow reads: My cases as admin (1.4 s), PM home and PM Units (0.5 s).
