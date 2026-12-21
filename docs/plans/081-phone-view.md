# 081 — The tool on a phone

**Asked (owner, 2026-12-21):** "modify and improve the mobile view version to
be native when used on iphone or an android, right now the view is not that
good and no easy".

Found at phone width (390 px): the bottom bar held every menu entry (19 for
an admin, unreadable); the choices of the cases list filled the first screen
and more; action buttons ran off the screen; the header ignored the notch.

One pull request per step.

## Step 1 — the frame (this one; no database change, no rule changed)

- `MobileNav`: first four entries + "More" (a bottom sheet with the whole
  menu, 48 px rows, the same counts); safe-area padding.
- `slide-row` (globals.css, under 768 px): a row of choices or page actions is
  one line that slides sideways. On the cases list, bulk sheet, Due actions,
  Help, and every `PageHeader`'s actions.
- 16 px text in boxes on a phone (iPhone zooms otherwise).
- `viewport` (cover) + `manifest.ts` + icons: add to home screen, opens full
  screen. `/manifest.webmanifest` is public (it names the tool and its icon).

## Next (not built)

3. The case page, Due actions and Targets lists.

## Step 2 — the cases list as cards (done)

CSS only (`.phone-cards` in globals.css, switched on by `cards` on
`ScrollTable`): under 768 px the same table is drawn as cards, so there is one
set of rows and every box in them works unchanged (no second list to draw:
the 10 ms limit). A cell names itself with `data-label` (`CaseRow`,
`WorkCells`, `PmTotalsRow`); `data-wide` spans the card. Headings with a sort
link become the "Sort by" line; the frame stops scrolling and the page does.
Checked on the test copy at iPhone width as PM and admin: cards, a progress
figure typed in a card saved (29% to 31%), a sort chip sorted.

## Step 3 — the other lists and the case page's lists as cards (done)

The same `.phone-cards` drawing on every other list: Targets, Due actions'
lists, Emails, Requests, Newsletters' units, Units, Project managers, the
Activity log, the Dashboard's cases, Finance's lists, and on the case page the
agreements, requests, unit updates, progress history and assignments. A plain
table is wrapped in `PhoneCards` (`src/components/phone-cards.tsx`); a
`ScrollTable` takes `cards`. A cell with no `data-label` takes its column's
heading in the browser (`useCardLabels`: nothing extra drawn on the server),
so a list needs no labels by hand; a label written by hand stays. A list whose
headings do not sort shows no heading row; an empty list shows no "Sort by".
The computer view is unchanged (every rule sits under 768 px).
Checked at iPhone width as PM and admin on 17 screens: no list slides
sideways any more except the "Sort by" line; the boxes inside cards work.

## Step 4 — the case page's tabs (done)

One sliding line under 768 px (`SlideNav`): the open tab is slid into view
sideways, the page does not jump. A computer is unchanged.

## Checks

Screenshots at iPhone width before / after as PM and admin on nine screens
(no screen wider than the phone); More opens, a choice goes to its screen and
closes the sheet; the manifest and icons answer signed out; `pnpm verify`.
