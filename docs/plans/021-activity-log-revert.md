# 021 — Activity log; revert one change; history for the settings

Spec: `docs/SPEC.md` (Activity log, Revert, Settings keep their old values;
the role table). Asked by the owner 2026-11-16 ("is there a log, can I revert
one action and not what came after it").

## Why

The tool already recorded a lot (field changes with notes, progress entries,
assignments, requests, imports, emails) but in separate places, most of it
visible only case by case, and nothing could be put back except by retyping.
The settings (teams, CC list, monthly figures, wording) kept no old values.

## Built

- `0030_activity_log_revert.sql`
  - `change_log` gains `record_label`, `record_key`, `reverts`.
  - `audit_row()` trigger on teams, app_settings, monthly_finance,
    monthly_sales_targets, monthly_gross_profit, mail_settings,
    email_templates, project_managers, profiles, holidays; and on
    case_targets / contractor_targets when the hand-set figure changes.
  - `activity_log(from, to, person, kind, q, limit, offset)`: admin only.
  - `revert_change(change, note)` + `change_is_revertable(entry)`: admin
    only; see DECISIONS 0041 for the rule.
  - Fix found on the way: `admin_update_unit_field` failed on every call
    ("malformed array literal"), so a unit's field could not be changed by
    hand from the unit page. One cast.
- `src/features/activity/` (schema, labels, permissions, queries, actions,
  `components/revert-button.tsx`), `/activity` (admin menu: Activity log), and
  the Revert button on the case page's History tab.
- Help: a section in the admin guide.

## Not built

- Whole-tool restore to a date (dev team, with company accounts).
- Revert for assignments, holds, requests, added / removed rows, users,
  targets: each has its own screen; the log shows them without a button.
- History for the newsletter working data (ticks, photos, per-unit text):
  it changes constantly and the sent newsletter is already kept.

## Checked

- `supabase/tests/activity_log.test.sql` (34 checks): who may read and revert;
  revert of a case field, an amount, a unit date, a unit's client, a team
  leader, the CC list, a monthly figure; refusal when changed again, when
  already reverted, without a note, for an unassignment; filters and paging.
- 439 database checks in all; 506 unit tests; 15 screen tests (one opens the
  log, reverts a bulk edit and sees the old value back on All cases).
