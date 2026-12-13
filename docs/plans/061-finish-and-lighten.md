# Plan 061 — Steadier tests, the admin's Due actions counts, a backup reminder, lighter screens

Asked by the owner, 2026-12-13. One pull request per step.

1. Steadier automatic screen tests (this step).
2. Due actions: the admin's counts worked out in the database; the screen lighter.
3. A weekly "Download a full copy" (the only backup).
4. A lighter case page.
5. The cases list's filter lists in one read.

## Step 1 — the screen tests run on the built tool

**What went wrong.** On 2026-12-12 the screen tests missed on 5 of 10 runs
of the pull requests' checks and twice on a first local run, each time on a
different test, mostly "the screen did not show what was just saved" within
the five seconds allowed. One cause was a fault of that day's change (found
and corrected). The rest: the tests started the tool in developer mode
(`pnpm dev`), which compiles every screen and every save the first time it is
used, so a first use can take longer than the test waits; and a test that
misses half-way leaves its case changed, so its second try fails too.

**Changed** (`playwright.config.ts`):

- The tests build the tool and start it as it runs when deployed
  (`pnpm build && next start`). Nothing is compiled while a test waits, and
  this is the mode in which "a screen not drawn again after a save" shows at
  all (DECISIONS 0071: developer mode hid it).
- What a test expects to see has ten seconds to show, not five.
- The tool the tests start is given the LOCAL database's values from
  `.env.local` directly, and the tests refuse to start when that file does
  not point at this machine. Before, a cloud session's own keys won and a
  plain `pnpm e2e` there pointed at the live project (it happened once,
  2026-12-12; nothing was written).

**Measured.** Four runs in a row on the test copy: 34 of 34 each time, 1.6
minutes a run after the first (2.6 before). The first of them was run with
the cloud keys present on purpose: the tests used the local database.

**Not done.** Making each test put its case back before it starts, so a
second try can pass after a miss: a larger rewrite of 34 tests, worth doing
only if misses come back.

## Step 2: Due actions, sorted and counted in the database, and half the processing

**Found by measuring** (the built tool on the test copy, the screen asked for
as a move inside the tool): Due actions took 55 to 66 ms of processing for a
project manager and for the admin, against the plan's 10 ms.

- About half of it was the "Newsletter to send" box: to show one number the
  screen read every unit, quotation, photo and newsletter sent and worked out
  each unit's newsletter state.
- The rest read every open works case (nineteen fields each; 6,000 for the
  admin on the live tool, in pages of 1,000), every client email due and every
  waiting request, and sorted them into the thirteen boxes on the server.

**Changed.**

- `due_actions` (0064): the thirteen rules written once in the database. One
  read gives the boxes' numbers, the open cases and the cases with nothing
  due, the PM names, which box is open and the cases of that box only. The
  person's own read rules decide the cases, as before. The rules in
  `checks.ts` stay as their tested wording; a change to a rule is made in
  both (`due_actions.test.sql` has one made-up case per rule).
- The newsletters due are asked for by the screen once it is shown
  (`dueNewsletters`, a read through a server action like the cases list's
  next rows): the box shows "…" for a moment, then its number; the group's
  total follows; the list under the box is the same. The rule for a due
  newsletter is not touched.

**Compared before the old reads were removed**: every box, for every PM
filter, from the saved figures and from the live calculation, for the admin,
a project manager with 601 cases and a viewer on the test copy: 208
comparisons, none different. The test copy has no case in four of the boxes
(past the finish, at 100%, handover email, request waiting): those are fixed
by the made-up cases of the database test (31 checks).

**Measured** (same way): 55 to 66 ms → 26 to 28 ms for a project manager and
the admin; the newsletters' box opened: 44 to 46 → 24 to 27 ms. The
newsletter number arrives 0.3 to 0.5 s after the screen on the test copy.
The admin's gain on the live tool should be larger than measured here: the
test copy has 700 open cases, the live tool 6,000.

**To know.** The newsletter number costs its own request (about the 28 ms it
cost inside the screen): the work is the same, split over two requests, each
with its own allowance. Making that read itself lighter would mean writing
the newsletter state rule a second time in the database; not done.

## Step 3: a full copy every week

The full copy is the only backup, made by hand, and nothing said when the
last one was made.

**Kept inside the template.** No scheduled job and no automatic backup are
added (RULES.md: "that's a handover trigger, not a DIY cron"). The tool
reminds; a person downloads and files the workbook.

**Changed.**

- The setting `full_copy_last` (0065): the day and the name, written by
  `noteFullCopy` when "Download a full copy" has made its file. A setting like
  the others: admin only to change, its changes kept by the Activity log (so
  the log lists every copy made).
- Data feeds, under the button: "Last full copy: 13 Dec 2026, 11:36 (today),
  by …"; amber with "A new one is due" from the seventh day, or "No full copy
  has been downloaded yet".
- Due actions, for the admin only: an amber line with a link to Data feeds
  while a copy is due. It goes when the copy is made.
- The rules are in `src/features/data-feeds/full-copy.ts`
  (`FULL_COPY_EVERY_DAYS` = 7), unit-tested.

**Checked** in a browser on the built tool: never copied → both lines show;
download → the file, the toast, "today, by Dev Admin", the reminder gone;
6 days → no reminder; 7 and 9 days → reminder with the days; a project
manager and a viewer never see it.

**To know.** The note says the file was downloaded, not where it was kept:
filing it in the safe shared folder stays the admin's step. Until the first
copy is made on the live tool, the admin sees the reminder.

## Step 4: the case page in one read

**Found by counting.** Opening a case made 16 database reads for a project
manager and 22 for the admin (the case, who holds it, the assignments, the PM
list, the zones' teams, the month's target, the requests, the holds, their
totals, the sequence of works both ways, the unit's other cases…), two of
them only after the case had arrived. Tab by tab the processing followed the
number of reads, about a millisecond each, whatever their size.

**Changed.** `case_page` (0066): one database function gives every part that
needs only the case's id, and the unit's other cases with it. `getCasePage`
(`src/features/cases/case-page.ts`) hands the page the same values as before;
the separate reads stay for the other screens that use them. What depends on
the tab or the role is still read beside it: margin and the unit's client
(admin), agreements, history, emails, the unit's log.

**Compared before the switch**: 186 cases chosen to cover requests, holds,
fees, historic cases and both test PMs, for the admin, a project manager and
a viewer: 6,520 values against the separate reads, none different, and the
170 cases the PM may not see came back as "not found" with nothing else. The
test copy has no linked cases: sequences of works, and the live calculation
against the saved copy, are fixed by `case_page.test.sql` (21 checks).

**Measured** (built tool, test copy, a move inside the tool):

|                             | reads       | processing       |
| --------------------------- | ----------- | ---------------- |
| Project manager, first tab  | 16 → 2      | 36 → 19 ms       |
| Project manager, other tabs | 12–13 → 2–3 | 27–39 → 18–25 ms |
| Admin, first tab            | 22 → 8      | 45 → 30 ms       |

A project manager's case page now costs about what an empty screen does (18
ms on this machine). The wait is one trip to the database instead of two.

## Step 5: what stands around the cases list, in one read

Each opening of the cases list asked six separate questions beside the rows:
the person's scope, the zones' teams, the PMs with open cases (the filter),
the active PMs (to give a case to), the two legacy dates and the contractors
(the filter).

**Changed.** `cases_list_frame` (0067) answers them together;
`getCasesListFrame` (`src/features/cases/list-frame.ts`) hands the page the
same values. The rows, the month's figures of the rows, a PM's totals and
emails box are read as before. The separate reads stay for the other screens
(Edit in bulk among them).

**Compared**: every part against its separate read for the admin, a project
manager and a viewer on the test copy, none different; the test copy has no
zone with a team, so `cases_list_frame.test.sql` (10 checks) makes one.

**Measured** (built tool, test copy, a move inside the tool, before and after
on the same machine): reads 14 → 9 for a project manager; processing 46 → 40
ms (PM), 42 → 36 ms (admin), 38 → 31 ms (viewer).

**Left as it is.** The rows still take two reads (the ids from `cases`, then
their figures) and a PM's month figures two more: they depend on the filters
and on each other, and merging them would mean a second copy of the list's
filter rules in the database. That was the "some risk" of this item; not
taken.

## Where the screens stand after plan 061

Processing of a move inside the tool, built tool on the test copy (the free
plan allows 10 ms; an empty screen costs about 18 on this machine):

| Screen                            | before          | after           |
| --------------------------------- | --------------- | --------------- |
| Due actions (PM / admin)          | 55–66 ms        | 26–28 ms        |
| Case page, first tab (PM / admin) | 36 / 45 ms      | 19 / 30 ms      |
| Cases list (PM / admin / viewer)  | 46 / 42 / 38 ms | 40 / 36 / 31 ms |
