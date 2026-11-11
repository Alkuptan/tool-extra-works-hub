# Extra Works Hub

The register of every extra-works case in El Gouna: one case is one paid
invoice for extra works on a unit, across the two finance systems (Gouna
Services and OD Real Estate). Built on the organisation's internal-tool
template (Next.js, Supabase with RLS, Cloudflare Workers).

- **Admins** import iGouna reports, assign cases to project managers, and can
  correct any figure with a note.
- **Project managers** see only their own cases and type the current
  cumulative progress of each one.
- **Viewers** (management) read everything except margin and dry cost.

The business contract is `docs/SPEC.md`. What comes after version 1 is in
`brief/ROADMAP.md`.

> **Status, 2026-11-11:** built and checked against a plain PostgreSQL, but
> **never yet run against a real Supabase or opened in a browser**. Do the
> first-run check in `docs/PROGRESS.md` before relying on it.

## Run it locally

Needs Docker Desktop, Node 20+ and pnpm.

```
pnpm install
pnpm exec supabase start        # first run downloads images: several minutes
# write .env.local from `pnpm exec supabase status -o env` (see .env.example)
pnpm db:reset                   # migrations + sample rows + dev logins
pnpm db:types:local
pnpm verify                     # lint + typecheck + unit tests
pnpm dev                        # http://localhost:3000
```

Dev logins (local only), password `devpassword123`:

| Login              | Role                                | First screen |
| ------------------ | ----------------------------------- | ------------ |
| `admin@dev.local`  | Admin                               | All cases    |
| `pm@dev.local`     | Project manager, linked to "Dev PM" | My cases     |
| `member@dev.local` | Viewer                              | All cases    |

The sample rows are invented. They include `GS-900001` and `RE-900001`: the
same invoice number in both finance systems, side by side.

## Load the real data

The prepared data (12,160 cases, 15,785 agreements, 5,919 units, 28 PMs, 2026
progress history) is **not** in this repository: it holds client names and
money. Copy the build package's `data` folder to `brief/data` (git-ignored),
then:

```
pnpm load-data:local            # into local Supabase
pnpm load-data                  # into the cloud project (.env.production.local)
```

It can be re-run safely; rows already present are skipped. Column meanings are
in `brief/DATA-DICTIONARY.md`.

## Check the rules against the database

```
psql "<database url>" -v ON_ERROR_STOP=1 -f supabase/tests/register_rules.test.sql
```

Fifty checks, as admin, PM and viewer, all inside one transaction that is
rolled back. Run it with the real data loaded.

## Where things are

```
docs/SPEC.md                    the contract: roles, things, screens, rules
docs/DECISIONS.md               why it is built the way it is
docs/PROGRESS.md                what was done, what was and was not checked
docs/PROJECT.md                 gotchas and items for the dev team
brief/ROADMAP.md                the nine features after version 1
supabase/migrations/0006…0008   tables + RLS, the write rules, the data load
supabase/tests/                 the role table, proven in SQL
src/features/cases/             register, progress, assignments
src/features/imports/           iGouna report parser and import screen
src/features/project-managers/  PM list and login linking
src/features/units/             units and manual date corrections
scripts/load-initial-data.ts    the one-time load
```

## Deliberately not in version 1

Schedule calculations and date-change requests, Before Delivery status, the
finance deferred comparison, monthly PM targets, the management dashboard,
welcome and handover emails, the newsletter module, and a managed Lookups
screen. See `brief/ROADMAP.md`. The tool sends no email and connects to no
company system; iGouna data arrives by uploading a downloaded report.

## Working on it

Open the folder in Claude Code. `/new-feature` adds one roadmap item at a
time, `/fix-it` repairs, `/go-live` publishes, `/handover` packages it for the
dev team. The rules are in `docs/template/RULES.md`.
