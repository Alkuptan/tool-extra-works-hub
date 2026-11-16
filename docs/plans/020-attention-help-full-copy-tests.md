# 020 — Needs attention; Help; a full copy; automatic screen tests

Spec: `docs/SPEC.md` (Needs attention, Help, A full copy; the role table).
Asked by the owner 2026-11-16, after a review of the live system.

## Why

The review found the software sound and the gaps elsewhere: no PM had a
sign-in, 373 of 619 open cases had no contractual duration, 485 no client
email, 128 of 286 in-progress cases had progress older than 30 days — and
the only automatic screen test was sign-in.

## Built

- **Needs attention** (`/attention`, every role): `features/attention/checks.ts`
  holds the ten rules (pure, unit-tested); the page reads the open works
  cases once (RLS decides whose) and sorts them. No database change.
- **Help** (`/help`, every role): `features/help/guides.ts`, one guide per
  role; an admin can read all three. A unit test checks every guide only
  points at screens in that role's menu.
- **A full copy**: `0029_full_copy_download.sql` (`admin_backup_csv_raw`,
  `rows_to_csv`), the existing workbook route and button extended. Admin only.
- **Automatic tests**: `tests/e2e/register.spec.ts` (10 screen tests that make
  their own case); `scripts/run-sql-tests.sh` / `pnpm db:test`; a CI job
  `database-and-screens` that starts Supabase on the runner and runs the 405
  database checks and the 14 screen tests on every pull request and push.
  Two checks in `register_rules.test.sql` assumed the loaded data
  (`count > 12000`) and now compare with the real total.

## Backups: what was and was not done

A scheduled backup was asked for and not built: RULES.md keeps backups out of
the self-serve path ("not a DIY cron"). What exists instead is the full copy
above, made by hand, and the Help guide tells the admin to take it weekly.
Real backups come with the move to company accounts (DECISIONS 0003).

## Tests

`supabase/tests/full_copy.test.sql` (10 checks); `tests/unit/attention.test.ts`,
`help-guides.test.ts`; the screen tests above.
