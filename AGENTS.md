<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- Everything BELOW this line is project-owned. The block above is managed by
     `next dev` (Next.js 16.3+): do not edit inside its markers; it is upserted
     automatically and content outside the markers is preserved. -->

# AGENTS.md — Monthly Expenses

> Conventions for coding agents working in this repository. Read `docs/README.md` first — it explains the documentation layout, precedence rules, and the standard work loop.

## 1. Sources of truth

- `docs/prds/GLOBAL.md` — behavior (PRD). Constraints C1–C28 and money rules §7 are normative.
- `docs/architecture/ARCHITECTURE.md` — tech. ADR-1…ADR-11 are binding; do not deviate without asking the Product Owner (ARCH §10).
- `docs/usecases/UC-INDEX.md` + `docs/IMPLEMENTATION-STATUS.md` — the work plan and its live state.
- Conflicts: the PRD wins for behavior, the architecture wins for tech. Gaps: ask — never invent libraries, vendors, or behavior.
- Next.js APIs and conventions: trust the bundled docs in `node_modules/next/dist/docs/` (see the managed block above), not training data.

## 2. Non-negotiable technical rules

- **Tenancy (P0):** every tenant repository function takes `workspaceId` as its first argument and applies it in every `WHERE`. A missing `workspace_id` filter, or a service that skips the membership and role check, is a P0 bug (PRD §5.1, C30–C31). Services receive a `WorkspaceAccess` from `requireWorkspaceAccess()` in the data-access layer, which calls `requireUserId()`; it is not only in middleware (ARCH §3.2, ADR-12).
- **Money:** `numeric(14,2)` in the DB, integer cents in domain code, strings matching `^-?\d{1,12}\.\d{2}$` on the wire. Never `float`/`number` arithmetic on amounts (ADR-5, ARCH §8).
- **Layering (ARCH §5):** reads in React Server Components; mutations as thin server actions (Zod parse → service call → revalidate); UC-19 Excel export is a read-shaped action that returns file bytes (no revalidate); services own ALL domain rules and transactions (`cloneMonth`, `passToActual`, `undoPassToActual`, summaries, export); repositories are the only place SQL lives.
- **Deletes (PRD §13):** soft delete for catalogs (`category`, `template`); `template` also has an explicit hard delete (UC-20 / C23); hard delete for month-scoped money rows (`month_income`, `month_fixed_line`, `month_actual_expense`).
- **Months:** never auto-created; templates that apply to the month-number (`template.months`, UC-20) and are not past their last payment month (`template.end_year` / `end_month`, UC-29) cloned ONCE at creation; creating a month soft-deactivates committed templates that reached their last payment month (C29); months never sync with templates or each other afterwards — only the explicit, confirmed align / remove-copies actions of UC-34 touch current or later months; no rollover (PRD C6/C7/C17/C34/§7.8).
- **i18n:** every user-facing string keyed (`en`/`es`); month names from locale; amount input stays dot-decimal in both locales (PRD §11).
- **Schema:** the entire database is created in UC-00's single migration. Later slices NEVER add tables or columns unless the Product Owner decides so (exceptions so far: `annual` UC-14, theme UC-21, `template.months` UC-20, `category.counts_as_savings` UC-24, `template.end_year` / `template.end_month` UC-29, `workspace` / `workspace_member` and the `workspace_id` columns UC-31 with `month_actual_expense.created_by_user_id` (migration 0008), `workspace_transfer` UC-32 (migration 0009), `month_fixed_line.template_id` UC-34 (migration 0010), `month_actual_expense.duplicate_checked` UC-38 (migration 0011)). Table names are singular; the users table is `app_user` (`user` is reserved in PostgreSQL).
- **UI — "Create new" vs. edit (PO decision 2026-11-27):** a screen that creates something shows ONE "New …" button (`<CreateDrawer>` in `src/components/create-drawer.tsx`) at the top of its section, aligned right; the create form lives in the mobile-first bottom sheet it opens (same `Drawer` as move-an-expense) and closes on success via `onCreated`. **The button reads only "+ Add" / "+ Añadir" (PO decision 2026-12-14, v0.24.4):** the full "New …" text is the sheet's title and the button's accessible name; `compact={false}` keeps the full text where it is clearer ("Create month", "Transfer ownership"). Never render a create form inline on the page. When there is nothing to create yet (e.g. no active category), show the form's hint inline instead of the button. **Editing opens a sheet too (PO decision 2026-12-13, replaces "editing stays inline"):** a row's Edit action opens its edit form in a bottom sheet (`<EditSheet>` in `src/components/edit-sheet.tsx`), rendered next to the row, never inside the swipeable row; Save and Cancel are full-width at the bottom. **Confirmations** use `useConfirm()` from `src/components/confirm-sheet.tsx` (an iOS action sheet), never `window.confirm`.

## 3. Workflow per use case

1. Open `docs/IMPLEMENTATION-STATUS.md` → pick the first `PENDING` slice whose dependencies (per `docs/usecases/UC-INDEX.md`) are all `DONE`. Flip it to `IN_PROGRESS`.
2. Read the slice file in `docs/usecases/`, then the PRD and architecture sections it references.
3. TDD: translate the slice's mapped PRD §15 test scenarios into Vitest/Playwright specs BEFORE implementing (ARCH §10).
4. Implement per the layering rules above.
5. **Definition of done:** typecheck + lint clean · the slice's PRD §15 scenarios green · no `userId`-less repository call.
6. Flip the slice to `DONE` in `docs/IMPLEMENTATION-STATUS.md` with the ISO date and notes (see §4).
7. Add a `CHANGELOG.md` entry under `[Unreleased]` in the SAME commit (see §5).

## 4. Implementation-status tracking (mandatory)

`docs/IMPLEMENTATION-STATUS.md` is the live tracker of implemented use cases.

- Update it EVERY time a use case is finished — the `DONE` flip, the completion date (`YYYY-MM-DD`), and any notes for the next agent.
- Also update the **Progress** line (slices DONE counter + next-up slice).
- Only one slice `IN_PROGRESS` at a time; if work is abandoned, flip it back to `PENDING` with a note explaining why.
- The `DONE` flip and its changelog entry land in the same commit as the implementation.
- Never rewrite a `DONE` row except to correct a factual error.

## 5. Changelog (mandatory)

`CHANGELOG.md` at the repo root follows [Keep a Changelog 1.0.0](https://keepachangelog.com/en/1.0.0/) exactly.

- Keep the header (title, "All notable changes…", the Keep a Changelog + Semantic Versioning lines) intact forever.
- `[Unreleased]` is always the top section. Add every notable change there.
- Group entries under these types, omitting empty ones: `Added` (new features), `Changed` (changes in existing functionality), `Deprecated`, `Removed`, `Fixed` (bug fixes), `Security`.
- One bullet per notable change, written for humans, referencing the use-case id — e.g. `- Month creation with one-time clone of active templates (UC-06).`
- Every `DONE` flip in `docs/IMPLEMENTATION-STATUS.md` requires at least one entry in the same commit. Fixes and changes between slices also get entries.
- Do NOT dump git logs into the changelog — curate entries that describe the noteworthy difference, not each commit.
- **Releases:** only the Product Owner cuts a release. When asked, move the `[Unreleased]` entries under a new `## [x.y.z] - YYYY-MM-DD` heading (Semantic Versioning, ISO 8601 date), newest version first, and leave an empty `[Unreleased]` on top. Never create a version section on your own. The full release procedure is §6.

## 6. Releasing a new version (only when the Product Owner asks)

Releases are cut from `main` by pushing a `vX.Y.Z` tag. The CI workflow `.github/workflows/main.yml` (`monthly-expenses-ci (main)`) runs on every push to `main` and on `v*` tags: it runs the tests, builds the Docker image and pushes it to Docker Hub as `latest` and `<version>`. Every tag also gets a GitHub release whose notes are that version's changelog section.

1. **Pick the version** (Semantic Versioning): a patch (`x.y.Z`) for fixes and small adjustments, a minor (`x.Y.0`) for a new use case or feature. A major needs the Product Owner's say-so. A test build for the Product Owner's own server is a prerelease (`x.y.z-beta`, tag `vx.y.z-beta`, `package.json` set to the same version): CI pushes the image under that tag only and never as `latest`.
2. **Check the change.** Run `npx tsc --noEmit -p .` and `npx eslint .`, plus the Vitest and Playwright specs the change touches. Let the Product Owner try it on localhost first when they ask to.
3. **Changelog.** In `CHANGELOG.md`, add a `## [x.y.z] - YYYY-MM-DD` section right under `## [Unreleased]`. Either move the `[Unreleased]` entries into it or write the entries for this change, grouped per §5. Leave `[Unreleased]` empty on top.
4. **Bump** `"version"` in `package.json` to `x.y.z` (for example `npm version x.y.z --no-git-tag-version`). The lockfile is `pnpm-lock.yaml`, which does not store the app version, so leave it alone.
5. **Commit on `main`:** stage only the release's files. Never stage `.claude/` or local helpers. Use one of these messages:
   - `chore: release vX.Y.Z` when the release only carries work already on `main`;
   - `fix: <what>, bump to vX.Y.Z` (or `feat: …`) when the fix ships in the same commit.

   End the message with the usual `Co-Authored-By` line.
6. **Tag and push:** use a lightweight tag on that commit. Push the branch first, then the tag:
   ```bash
   git tag vX.Y.Z
   git push origin main
   git push origin vX.Y.Z
   ```
7. **Watch CI** for the tag until the image is pushed:
   ```bash
   gh run list --workflow main.yml --branch vX.Y.Z --limit 1
   gh run watch <run-id> --exit-status
   ```
   If it fails, read `gh run view <run-id> --log-failed`, fix it on `main` and release a new patch version. Never move or re-push a tag that is already published.
8. **Create the GitHub release.** Name it `vX.Y.Z`, point it at the tag, and use the changelog section as the notes, without its `## [x.y.z]` heading. It becomes the latest release:
   ```bash
   awk -v want="## [X.Y.Z]" 'index($0, want) == 1 { on = 1; next } on && /^## \[/ { exit } on { print }' CHANGELOG.md > /tmp/notes.md
   gh release create vX.Y.Z --title vX.Y.Z --notes-file /tmp/notes.md --verify-tag --latest
   ```
9. **Report back:** give the version, the commit, the CI run result, the Docker tags pushed and the release URL.
