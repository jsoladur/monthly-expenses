# Documentation — Monthly Expenses

> **Audience:** coding agents first, humans second. Read this file BEFORE touching any code.
> **App:** Monthly Expenses PWA (`https://expenses.jmsola.dev`) — Next.js + PostgreSQL, Docker Compose.

## What this folder is

The single source of truth for WHAT to build and HOW to build it. Code that contradicts these documents is a bug — fix the code, not the docs (unless the Product Owner changes a doc).

## File map

| Path | Role | When to read |
| --- | --- | --- |
| `prds/GLOBAL.md` | **PRD — source of truth for BEHAVIOR.** Constraints C1–C35, money rules §7, use cases UC-01…UC-37, test scenarios §15 (1–132), copy snippets §19. | Before ANY feature work. |
| `architecture/ARCHITECTURE.md` | **Source of truth for TECH.** ADR-1…ADR-10, auth flow §3, data model §4, layering §5, project structure §6, money handling §8, scaffolding §10. | Before ANY feature work. |
| `database/database.dbml` | Physical schema (dbdiagram.io DBML): 9 tables, singular names, PostgreSQL 16. Tenancy is per **workspace** from UC-31 (migration 0008, `workspace` + `workspace_member`, `workspace_id` on tenant tables) UC-32 adds `workspace_transfer` (migration 0009), UC-34 adds `month_fixed_line.template_id` (migration 0010), and UC-38 adds `month_actual_expense.duplicate_checked` (migration 0011). UC-00 migrates everything except `annual` (UC-14, migration 0002), `template.months` (UC-20, migration 0005), `category.counts_as_savings` (UC-24, migration 0006) and `template.end_year` / `template.end_month` (UC-29, migration 0007). | When writing repositories or migrations. |
| `database/seed-ui-evaluation.sql` | Fake demo rows for UI evaluation. | When seeding a local DB for screenshots. |
| `database/prod/` (gitignored) | Local tenant dump for restoring a private DB. Not committed. | Local restore only. |
| `styles/STYLE-GUIDE.md` | **Visual system:** brand palette from the logo, mandated typography, shadcn/Tailwind v4 tokens (light + dark), layout rules (mobile-first, adaptive), component recipes, accessibility, minimalism rules. | Before ANY UI/styling work (every slice with a screen). |
| `usecases/UC-INDEX.md` | **Map of the implementation slices** (see below). | At the start of every work session. |
| `usecases/UC-XX-*.md` | One implementable slice each: server actions, services, routes, i18n keys, acceptance criteria, mapped tests. | When implementing that slice. |
| `IMPLEMENTATION-STATUS.md` | Live tracker of which slices are PENDING / IN_PROGRESS / DONE. | FIRST file to read every session; update it when finishing a slice. |

## Precedence rules

1. Behavior conflict → `prds/GLOBAL.md` (PRD) wins.
2. Tech conflict → `architecture/ARCHITECTURE.md` wins.
3. Visual conflict → `style/STYLE-GUIDE.md` wins.
4. No doc covers it → do NOT invent frameworks, libraries, vendors, behavior, or visual styles. Ask the Product Owner (PRD scope rule, §1).
5. Docs vs code → docs win.

## What UC-INDEX.md means

The PRD is split into implementation slices, `UC-00` … `UC-29`, so the app can be built in steps. `UC-INDEX.md` is the entry point that ties them together:

- **Build order & dependency table** — a slice is implementable ONLY when every slice in its "Depends on" column is DONE in `IMPLEMENTATION-STATUS.md`.
- **Dependency graph** (mermaid) — the same information visually.
- **Global invariants** — rules that apply to EVERY slice (tenancy, money, deletes, i18n, no auto-months).
- **PRD §15 test-scenario map** — which of the 25 normative test scenarios each slice must turn into green tests.
- **Key architectural fact:** UC-00 creates the database in one migration. Slices contain NO schema work — the sole exception is **UC-14**, which adds the `annual` table via migration 0002. Annuals are in the PRD as **UC-20** / C19. **UC-15 (Global Stats)** is a Product Owner decision (2026-09-01) that delivers PRD C16 reports; until merged, `docs/usecases/UC-15-global-stats.md` is the behavior source of truth. UC-15 adds **no** tables. **UC-16 (Search)** is PRD **UC-21** / C20; it adds **no** tables. **UC-17 (actual name autocomplete)** is PRD **UC-22** / C13; it adds **no** tables. **UC-18 (pass estimated line to an upcoming month)** is PRD **UC-23** / C21; it adds **no** tables. **UC-19 (Excel export)** is PRD **UC-24** / C22; it adds **no** tables. **UC-20 (fixed expense delete & month schedule)** is PRD **UC-25** / C23; it adds the nullable column `template.months` (migration 0005). **UC-21 … UC-23** are retroactive slices of shipped work outside the PRD (theme preference — `profile_settings.theme`, migration 0001; month Stats data tables & category details; swipe gestures on month rows). **UC-24 … UC-28** come from the PO feature review of 2026-11-03 (savings categories, estimate check, move actual expense, delete month, annual reminder added state); they are merged into the PRD as **UC-26 … UC-30** / C24–C28 (2026-11-04). Of those, only **UC-24** changes the schema (`category.counts_as_savings`, migration 0006). **UC-29** (last payment month for committed fixed expenses, PO decision 2026-11-11) is PRD **UC-31** / C29; it adds `template.end_year` / `template.end_month` (migration 0007). **UC-30** (income name autocomplete) is PRD **UC-32** / C13. **UC-31** (collaborative workspaces, PO request 2026-11-27) is PRD **UC-33** / C30–C31; it changes tenancy from user to workspace (migration 0008). **UC-32** (ownership transfer) is PRD **UC-34** / C32; it adds `workspace_transfer` (migration 0009). **UC-33** (convert private ↔ shared) is PRD **UC-35** / C33; it adds no tables. **UC-34** (align fixed expenses with months already created, PO request 2026-12-03) is PRD **UC-36** / C34; it adds the nullable column `month_fixed_line.template_id` (migration 0010). **UC-35** (sum several amounts into one actual expense, PO request 2026-12-09) is PRD **UC-37** / C35; it adds no tables and no server change.

## Standard work loop (agents)

1. Read `IMPLEMENTATION-STATUS.md` → pick the first PENDING slice whose dependencies are all DONE.
2. Read the slice file, then the PRD and architecture sections it references. If the slice renders UI, also read `style/STYLE-GUIDE.md`.
3. TDD: translate the slice's mapped PRD §15 scenarios into Vitest/Playwright specs FIRST (ARCH §10).
4. Implement following the layering in ARCH §5: RSC for reads, thin server actions (Zod → service → revalidate), services own domain rules and transactions and receive a `WorkspaceAccess`, repositories own SQL and take `workspaceId` first (UC-31, ADR-12).
5. **Definition of done:** typecheck + lint clean · the slice's PRD §15 scenarios green · no tenant repository call without `workspaceId` exists.
6. Mark the slice DONE in `IMPLEMENTATION-STATUS.md` (ISO date + notes).
7. Add a `CHANGELOG.md` entry under `[Unreleased]` in the same commit (rules in `AGENTS.md`).

## Global invariants (never violate)

- **Tenancy:** every tenant query/mutation filters by `workspace_id`, and the session user must be a member with a role that allows the action (PRD §5.1, C30–C31). A missing filter or check is a P0 bug.
- **Money:** `numeric(14,2)` in DB, integer cents in domain code, `"1234.56"` strings on the wire. Never floats (ADR-5).
- **Deletes:** soft for catalogs (`category`, `template`, `annual`); `template` also offers an explicit hard delete (UC-20); hard for month-scoped money rows (PRD §13).
- **i18n:** every user-facing string keyed, `en`/`es`; month names from locale; amount input always dot-decimal (PRD §11).
- **Months:** never auto-created; cloned once from active templates that apply to that month-number at creation (and are not past their last payment month, C29); independent afterwards except the explicit, confirmed align / remove-copies actions on current or later months (PRD C6/C17/C23/C34/§7.8). Month creation deactivates committed templates that reached their last payment month — its only catalog side effect.
- **Schema:** table names are singular; the users table is `app_user` because `user` is reserved in PostgreSQL. Only UC-14 adds a table (`annual`) before the workspace slices. UC-31 adds `workspace` and `workspace_member`, moves tenant rows to `workspace_id`, and adds `month_actual_expense.created_by_user_id` (migration 0008). UC-32 adds `workspace_transfer` (migration 0009). UC-16 (Search), UC-17 (actual name autocomplete), UC-18 (pass to upcoming month), and UC-19 (Excel export) add none. UC-20 adds the `template.months` column. UC-21 (theme) added `profile_settings.theme`. UC-24 adds `category.counts_as_savings`. UC-29 adds `template.end_year` / `template.end_month`. UC-31 adds the workspace tables (0008), UC-32 `workspace_transfer` (0009), UC-34 `month_fixed_line.template_id` (0010).
- **Styling:** all UI follows `style/STYLE-GUIDE.md` — no colors, fonts, or radii outside its tokens.
