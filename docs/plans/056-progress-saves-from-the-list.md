# Plan 056 — Progress saves from the list: light, and tried again by themselves

The owner, 2026-12-11: "make all PMs update the POC for the cases at the same
time work and don't crash and error for any of them".

## What was wrong

A step test on the live tool (project managers only, one more every few
minutes) showed the free hosting plan carrying about six screens a minute:
three PMs at a calm pace worked, five did not (Cloudflare error 1102, see
DECISIONS 0068). Updating progress is the one thing every PM does at the same
hour, and each figure saved from the list made the tool draw the whole list
again inside the save's answer: 124 ms of processing and 35 KB per figure on
the test copy, several times the save itself. A PM typing twelve figures asked
for twelve lists. When the plan refused an answer the PM saw an error and
could not tell whether the figure was saved.

## What changes (cases list only; the case page saves as before)

1. **A save from the list draws nothing again** (`recordPoc` with
   `fromList`): 20 ms and no page in the answer.
2. **The row shows the saved figure at once**, by itself: the box, the
   Progress column and the Current progress column (`ProgressFigure`,
   `useProgressFigure`: a note kept in the browser tab until the screen
   brings a newer figure).
3. **The rest of the list catches up once**: 8 seconds after the last figure
   saved, or when the person moves to another screen, one request
   (`refreshAfterListSaves`) marks every screen to be drawn again, so the
   schedule, the month's achieved figure, the totals and a case page kept by
   the browser follow.
4. **A save whose answer does not arrive is tried again by itself** after 3,
   8 and 15 seconds ("Trying again…"); the figure stays in the box. A second
   try says so (`again`), and the tool does not record a figure twice when the
   first try was saved but its answer was lost (same person, same figure,
   within five minutes). After the last try: "not saved yet: the tool is busy
   … press Save again in a moment".

Nothing changes in who may record what: the database rules (`record_poc`) are
untouched.

## Checked

- Processing per figure saved from the list, test copy: 124 → 20 ms; the
  answer 35 KB → none.
- Refused twice then saved by itself: one entry. Saved but answer lost, tried
  again: one entry, not two. Refused four times: the message, the figure still
  in the box, nothing recorded, Save works again.
- The row shows the figure at once; a case page opened right after shows it.
- Screen test: a lost answer is tried again; unit test for the two marks.

## To know

On a production-type build of the test copy, a screen is not always drawn
again after a save, although the answer carries the new figures (seen on the
case page of the version before this plan too: the Progress card kept the old
figure until the page was reopened). The saved figure is never lost; this is
why the row keeps its own note of it (2) and does not wait for (3).

## Not now

- The case page's own cards following a save the same way.
- Removing the Dashboard: it would not help (PMs never open it; it costs
  nothing unless opened).
