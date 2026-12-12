# Plan 057 — A refused screen waits for its turn

The owner's idea, 2026-12-12: give the people using the tool at the same
moment turns a second or two apart, instead of all asking at once and some
getting errors. Step 1 of three (2: case page saves without drawing the page
again; 3: screens kept longer in the browser).

## What happened before

When the free hosting plan refused a screen (its "error 1102": too many
screens in the same minute, DECISIONS 0068), the browser fell back to a full
reload of the address and the person landed on the host's own error page.
Most people then reloaded, which asks for the heaviest kind of screen and
keeps the tool busy.

## What changes

A request for a screen's data that the host refuses (status 503) waits and
asks again by itself, up to five times: after about 3, 5, 8, 12 and 16
seconds, each lengthened by a random 0 to 4 seconds so that people who were
refused together come back apart. Meanwhile the screen's skeleton stays and a
notice says "The tool is busy: this screen is waiting for its turn and opens
by itself." After the last try the old behaviour follows.

- Reads only (`isScreenRead`): a save is never repeated here, because a
  refused save may have been recorded. The progress box has its own second
  try that checks first (plan 056).
- In the browser only (`src/lib/wait-turn.ts`, `WaitTurn` in the layout): the
  tool's own requests for screens pass through it; nothing changes on the
  server or in the database.
- A person who clicks elsewhere meanwhile is not held: the waiting request is
  given up.

## Checked

- Unit tests: asks again and hands the screen over; gives the refusal back
  after the last try; never repeats a save; leaves other answers alone; stops
  when the person has moved on.
- Screen test: the Help screen refused once shows the notice, then opens.

## Not covered

- The very first screen after typing the address or pressing reload: that
  request is the browser's own and cannot wait this way.
- The ceiling itself (about six screens a minute on the last test): the turns
  spread people out under it; they do not raise it.
