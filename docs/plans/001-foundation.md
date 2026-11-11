# 001 — Foundation: the core register

Built on 2026-11-11 from `docs/SPEC.md`.

## Tables and policies

| Migration                       | What                                                                                                                                                                                                                                                                               |
| ------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `0005_project_manager_role.sql` | Adds `project_manager` to `app_role`, alone, so later files can use it                                                                                                                                                                                                             |
| `0006_register.sql`             | `project_managers`, `units`, `import_batches`, `cases`, `case_financials`, `assignments`, `agreements`, `poc_updates`, `change_log`; RLS on each; the reading views `case_overview`, `case_latest_poc`, `case_agreement_totals`, `case_current_pms`, `case_margins`, `pm_overview` |
| `0007_register_rules.sql`       | Every write: `record_poc`, `pm_update_case`, `admin_update_case_field`, `admin_update_unit_field`, `assign_case`, `bulk_handover`, `import_begin` / `import_preview` / `import_cases_chunk` / `import_agreements_chunk` / `import_finish`                                          |
| `0008_initial_load.sql`         | `seed_*` functions for the one-time load, service key only                                                                                                                                                                                                                         |

Read access: admins and viewers see every case; a PM sees a case only while
holding a current or shared assignment (`holds_case`). `case_financials`,
`change_log` and `import_batches` are admin-only. Nothing in the register can
be written directly.

## Screens

`/my-cases`, `/cases`, `/cases/[id]`, `/assignments`, `/import`,
`/import/history`, `/project-managers`, `/units`, `/units/[id]`,
`/admin/users`. `/` sends a PM to My cases and everyone else to All cases.

## Tests that prove the role table

- `tests/unit/cases-permissions.test.ts` — one positive and one negative case
  per capability, for the helpers that decide what the UI offers.
- `supabase/tests/register_rules.test.sql` — the same table against the
  database, as admin, PM and viewer: 50 checks, including a PM asking for
  another case by id, a PM reading margin, a PM writing the table directly,
  lowering progress, the change-note rule, handover history and the import
  rules.
- `tests/unit/imports-parse.test.ts` — the three report shapes.

## Deferred to batch two

Everything in `brief/ROADMAP.md`, plus the Lookups screen and the admin view
of cases not updated this week (see "As built" in `docs/SPEC.md`).
