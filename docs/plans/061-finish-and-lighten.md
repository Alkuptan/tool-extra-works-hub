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
