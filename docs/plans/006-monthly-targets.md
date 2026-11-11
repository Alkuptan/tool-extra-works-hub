# 006 — Monthly PM targets

Roadmap item 5. Spec: `docs/SPEC.md` → thing 11, screen 13, role table.

## Decisions taken with the owner (2026-11-12)

- PMs see their own issued targets on My cases (never others', the
  requirement or the gap).
- The requirement is typed before VAT.
- Actual revenue for a closed month = deferred at the previous month-end file
  minus deferred at this month-end file, converted to before VAT per case.

## Built (`0013_monthly_targets.sql`)

- `target_requirements` (finance-visible), `target_months` (draft / issued,
  a generation number), `case_targets` (deadline part, raised part, proposal,
  override + note, final — all as fractions; EGP = × amount before VAT).
- `generate_targets()`: deadline part (AD straight line to Max Planned; BD
  remainder spread to the delivery month), then raised per stream, nearest
  deadline first, up to 100%, until the requirement is met. Each Generate is
  a new generation; earlier ones stay (no deletes in migrations).
- `override_target()`, `issue_targets()`, `set_target_requirement()`; an
  issued month refuses all three.
- Views: `month_targets` (latest generation + case and PM), `finance_actuals`,
  `case_actuals`.
- Screens: Targets (admin edits; viewers read); My cases target column.

## Checked

`targets.test.sql` 21/21 (deadline maths both streams, raise, gap, override,
issue, PM/viewer visibility, actuals incl. a line that disappears and one that
appears); every other SQL file; 71 unit tests; e2e; build; browser: requirement,
generate (Nov 2026: AD deadlines 86.6M + raised 83.3M, gap 30.1M against 200M),
override, issue, the PM's My cases.

## Not now

Actuals need two consecutive months of finance files (from November's on).
