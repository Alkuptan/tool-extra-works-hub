# 083 — A case whose scope is a fee becomes a fees case

**Asked (owner, 2026-12-21, with a picture of RE-1839):** "if a case was not
assigned scope then i assigned it to land utilization how to make it to
change to fees and remove the unassigned - team from it".

## Found

The import decides Works / Fees from iGouna's service text. A case that came
with no scope and no telling service is a works case; setting its scope later
changed nothing else. The admin could change Category on Details and money.

## What is built

Migration 0082: `fee_type_of_scope`, trigger `cases_fee_from_scope`
(DECISIONS 0086), and a one-time conversion of the cases already waiting.
No screen changes; Help and SPEC say it.

## Checks

`supabase/tests/fee_from_scope.test.sql` (9); the register, figures, case
page and due-actions tests still pass; in a browser on the test copy the
admin set a case's scope to Land Utilization: it showed Fees and left the
cases list. Live (read-only) before the change: three works cases with the
scope Land Utilization, all unassigned, no PM, no progress.
