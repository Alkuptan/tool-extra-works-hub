# CLAUDE.md

**Tool:** Extra Works Hub — the register of every extra-works case in El Gouna (one case = one paid invoice for extra works on a unit), across the two finance systems (Gouna Services and OD Real Estate). Admins import iGouna reports and assign cases; each project manager sees only their own cases and records cumulative progress (POC); viewers read everything except margin and dry cost. Version 1 is the core register — later features are listed in `brief/ROADMAP.md`.

This project was scaffolded from `internal-tool-template` (see
`TEMPLATE_VERSION`). It is an Orascom internal tool, driven day-to-day by a
non-developer through Claude Code, on the org-standard stack.

@AGENTS.md
@docs/template/RULES.md
@docs/PROJECT.md

## Current focus

<!-- Maintained across sessions. At session start, read docs/SPEC.md and
docs/PROGRESS.md. After completing work, update this section and append to
docs/PROGRESS.md. -->

Version 1 (core register) is live at
https://tool-extra-works-hub.pmoteam.workers.dev — cloud Supabase project
`wcfdnnkavbdtyklpadcm` (Town Team's Org), Cloudflare account pmoteam.
**Deploys run from GitHub Actions only** (`gh workflow run deploy`): a
Windows-built bundle fails at runtime (DECISIONS 0010). Never `pnpm run deploy`
from this PC. Roadmap items 1–8 are live (plans 002–009). Monthly: the owner uploads the
finance files, enters the monthly figures and issues targets; the unit source
workbooks are uploaded whenever they change (Units → Update from source files).
Roadmap item 9 (newsletter module, plan 010) is built on `feature/newsletter`,
not yet live; the old tool's data moves with `pnpm migrate-newsletters`
(needs `.env.newsletter-source`, read access to the old project). The roadmap
is then complete.

## The five commands

| Skill          | When                                                                      |
| -------------- | ------------------------------------------------------------------------- |
| `/kickoff`     | START HERE — describe your idea; interview → spec → first working version |
| `/go-live`     | put it on the internet (sign-ins, cloud project, deploy) — and re-deploys |
| `/new-feature` | add a capability after kickoff                                            |
| `/fix-it`      | anything is broken, or a fresh machine where nothing runs yet             |
| `/handover`    | audit + package the project for the dev team                              |
