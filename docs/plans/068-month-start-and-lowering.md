# 068 — The start of the month is kept; a PM lowers a figure down to it

**Asked (owner, 2026-12-20):** "dont add new targets after the run at the
first of the month, but calculate the actual on any case that have poc during
the month, take a snap shot for the first of the month and allow pms to change
the poc down but not down to what before the start of the month, also i want
these actuals and gap and list to reflect the actual poc even if it was not
inside the target list at start of month, the admin approval to be if the poc
is less than what was start of the month".

Asked back, the owner chose: "Reset and recalculate" stays as it is; the gap
itself changes to requirement minus achieved; going below the start of the
month is a request on the Requests screen.

## Step 1 (this pull request, migration 0077, DECISIONS 0082)

- `month_poc_start`: every works case's progress on the 1st, taken once by the
  job that already runs every 10 minutes (no second job). December is filled
  by the migration with the figures its targets were worked out from.
- Targets (`target_recalc`), the month's gain (`case_month_progress`) and
  progress with no target (`month_extra_progress` and its twin) start from it.
- `record_poc`: a PM lowers a figure, with a reason, down to the start of the
  month; the admin anywhere, as before. The progress box asks for the reason.
- Targets: "Gap to the requirement" = requirement minus achieved so far.

Already so, unchanged: no case gets a target by itself after the run; any
case with progress in the month counts as achieved (plan 067).

## Step 2 (its own pull request, migration 0078, DECISIONS 0083)

- `case_requests` takes a fourth kind, `lower_progress`, with `new_poc`.
- `request_lower_poc`: the PM of the case, a reason, a figure below both the
  progress now and the month's start; one waiting request per case.
- `decide_case_request`: approving records the figure through `record_poc`
  ("Approved request: " + the PM's reason); refused when the case is already
  at or below the figure.
- The progress box: a save refused as below the month's start (`detail =
below_month_start`) offers "Send for approval" (`requestLowerPoc`).
- Requests and the case's history show "Lower progress", now → asked.

## Not done

The snapshot is not a sheet of "Download a full copy": it can be worked out
again from the progress history, which is in the copy.

## Checks

`month_start.test.sql` (21 checks), all database checks, `pnpm verify`; the
case page and the cases list as a PM and Targets as the admin on the test copy.
