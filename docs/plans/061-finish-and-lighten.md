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
