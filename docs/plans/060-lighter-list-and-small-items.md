# Plan 060 — A lighter cases list and six small items

Asked by the owner, 2026-12-12, after the step test (four project managers at
a calm pace with no failed screen, a fifth meets refusals). One pull request
per step, each measured or checked before and after.

1. The cases list, lighter (this step).
2. A kept screen says how old it is: "as of 2 minutes ago · Refresh".
3. A change on the case page shows before the page is drawn again.
4. Due actions counts for the admin worked out in the database.
5. A warning when a hand-set date conflicts with a sequence of works link.
6. Enlarge on Contractor targets.
7. Data feeds read the saved figures.

## Step 1 — the cases list

**Measured first** (test copy, built tool, a PM holding 601 cases, processing
time of the server per opening from inside the tool): Help 15 ms, the case
page 28 ms, the cases list 57 ms. The list with no rows found: 45 ms; with 25
rows 57 ms; with 100 rows 68 ms. So the rows are not the weight. A profile
shows no single heavy function: the time is spread over the list's fifteen or
so reads. With the PM's totals switched off: 48 ms, and the wait 162 → 111 ms.

**Tried and dropped:** one database client per drawing of a screen in place of
one per read. No gain (60 against 54 ms over 160 openings each).

**Changed:** the totals over a PM's open cases (open cases, amount, earned,
target this month, achieved this month, not updated this week) were added up
in the server from every open case, every gain of the month and every target
of the month: five to eight reads of hundreds of rows. Migration 0062 adds
`my_open_totals(week start, month, saved?)`, which adds them up in the
database under the caller's own read rules and answers with one row
(`getMyOpenTotals`). The reads it replaces are removed (`listMyCaseFigures`,
`listMonthGains`, `listMonthTargetValues`, `pmTotals`).

**Measured after:** 57 → 50 ms of processing (the list with no rows 45 → 35),
the wait 162 → 130 ms.

**Checked:**

- Both ways side by side for the test PM before the old reads were removed:
  the same seven figures (the old sums carried rounding dust in the twelfth
  digit; the database's are exact). The screen shows the same badges and
  totals row as before.
- `my_open_totals.test.sql` (10 checks): own open cases only, earned,
  achieved this month, not updated this week, a draft month is no target, the
  admin reads all, a cancelled case leaves, saved = live, signed out refused.

**Left for the list:** the other reads are small lists for the filters
(project managers, contractors, zones, the legacy rule); putting them into one
read would save a few more milliseconds for more risk. Not now.

## Step 2 — a kept screen says how old it is

Since plan 059 a screen comes back from the browser for three minutes, and a
tab can stay open all day. Nothing said how old the figures on show were.

- The browser notes when each screen's data last arrived (`notingFetch` in
  `src/lib/screen-age.ts`: a screen asked for by the tool, under its address;
  a save, which draws the open screen again, under the address the person is
  on; a full load, when the page starts).
- `ScreenAge` in the header: once the screen on show is a minute old, "As of
  2 minutes ago · Refresh". Refresh asks for the screen again (and, as any
  refresh does, drops the other kept screens). Under a minute: nothing.
- In the browser only: no server or database change, no request added.

**Checked** (built tool): a list and a case just opened say nothing; a case
left open 70 s says "1 minute ago"; the list returned to (kept, not asked for)
says its own age; Refresh asks once and the note goes; after a save on the
case page no note; the Progress card follows 6 of 6 saves as before. Unit
tests for the wording and the noting; a screen test with the clock moved on.

**Corrected the same day.** The first version redrew the note at the moment
a request was answered. The pull requests' screen tests then failed on
different tests each run (5 of 10 runs), always "the screen did not show what
was just saved": the fault of plan 058 again. The noting is now silent and
the note is worked out on its own ten-second tick; 5 of 6 runs passed, the
sixth on the test machine's own database error and passed when run again.
After a save a note already on show can stay up to ten seconds.

## Step 6 — Enlarge on Contractor targets

The "By contractor" table and the opened site engineer's agreements table
(thirteen columns) are each inside `Enlarge`, the same button as on Targets
and the cases list: the table over the whole screen, Close large view or Esc
to put it back; the Excel button of an engineer stays with its table.

**Checked** (built tool, admin, a month generated on the test copy): both
buttons open and close; the large view shows the title, the rows and Excel.

## Step 3 — the case page's Progress box follows a save by itself

Since plan 058 the case page is drawn again in the save's own answer, so the
Progress box already changes when "Saved" shows. What was missing: the box
depended on that drawing. A row of the cases list does not (plan 056: it
shows what this browser saved).

- `CaseProgressFigure` (the figure, "target" in green or red, "previous")
  reads the same note as the list's rows (`useProgressFigure`): the figure
  saved here shows whether or not the page's new drawing arrives, and
  "previous" becomes the figure the page showed until then.
- So a figure saved in the cases list also shows in the Progress box of a
  case page the browser had kept, at once.
- No request added, nothing changed on the server.

**Checked** (built tool): the box showed the saved figure at the moment of
"Saved" 5 of 5 and the same after a reload; the checks of plan 056 pass.

**To know.** This does not make saving faster: the figure shows when the
server has answered, never before (an unsaved figure is not shown as saved).

## Step 5 — a hand-set date on a case that follows another

A planned date set by hand wins over a sequence of works link (DECISIONS
0048). The page said "set by hand" under the date and "Follows GS-…" in the
Sequence line: nothing said that the two disagree, and the link looked as if
it were moving a date it does not move.

- The Sequence of works line adds, in amber: "Planned start (12 Mar 2026) is
  set by hand on this case, so it does not follow GS-…", for one date or
  both; for the admin also how to let it follow (clear the date).
- The admin's dialog says the same before a link is saved or changed.
- Wording only (`handSetText`, `src/features/cases/sequence-text.ts`): no
  rule changes, nothing in the database.

**Checked** (built tool): no warning on a link with no hand-set date; the
warning for the admin and for a viewer with the start, then both dates, set
by hand; gone when the dates are cleared. Unit tests for the wording; the
screen test of the link checks that a plain link shows no warning.

## Step 7 — the Cases data feed reads the saved figures

`feed_cases_part` worked the schedule of every case out on each call: a
download is ten parts and more of 1,000 cases, for each team's link and each
refresh of a workbook. Migration 0063: a case whose saved figures
(`case_figures`, plan 054) are today's and not waiting is read from
`case_saved`; any other case is worked out now, as before. The feed is never
older than the tool's own screens. Columns, order and text unchanged; the
other feed tables do not read the calculation.

**Checked** (test copy, 10,276 cases): the twelve parts are the same text
before and after (2.1 million characters); the same again with 300 cases
marked as waiting; 3.6 s → 1.2 s for the whole download. Two checks added to
`data_feeds.test.sql` (reads the saved figure when current; works the case
out when it waits).

**To know.** The old whole-table `feed_csv(…, 'cases')` is left as it is: the
feed link has not used it since 0021.

## Step 4 — Due actions counts for the admin: not built yet

Left for a session of its own: it needs the boxes' rules written a second
time in the database and compared box by box on the test copy.
