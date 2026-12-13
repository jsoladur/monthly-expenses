# Monthly Expenses — Use-case index

> **App:** Monthly Expenses PWA (`https://expenses.jmsola.dev`)
> **Behavior source of truth:** `docs/prds/GLOBAL.md` · **Tech source of truth:** `docs/architecture/ARCHITECTURE.md`
> **Database:** defined in `docs/database/database.dbml`. UC-00 creates everything in one migration — EXCEPT `annual` (UC-14, migration 0002), `template.months` (UC-20, migration 0005), `category.counts_as_savings` (UC-24, migration 0006) and `template.end_year` / `template.end_month` (UC-29, migration 0007), the `workspace` tables and `workspace_id` columns (UC-31, migration 0008), `workspace_transfer` (UC-32, migration 0009), and `month_fixed_line.template_id` (UC-34, migration 0010).

## How to work with these files

- Implement **UC-00 first**: it scaffolds the repo and applies the database migration. Every other file assumes the schema exists.
- One file = one implementable slice: server actions + service + repository + screen, following the layering in ARCH §5 (RSC reads, server actions for mutations, Zod validation, services own domain rules and transactions, repositories own SQL).
- Definition of done per file (ARCH §10): typecheck + lint clean, mapped PRD §15 test scenarios green, no `userId`-less repository call.

## Global invariants (apply in EVERY file)

- **Tenancy:** every tenant repository function takes `workspaceId` as first argument and filters by it in every `WHERE`. Services receive a `WorkspaceAccess` that has passed the membership and role check (PRD §5.1, C30–C31 — a missing filter or check is a P0 bug; ARCH §5 rule 1, ADR-12).
- **Money:** amounts cross the wire as strings matching `^-?\d{1,12}\.\d{2}$`; domain code uses integer cents; DB uses `numeric(14,2)`; never floats (ADR-5, ARCH §8).
- **Deletes:** soft delete for catalogs (`category`, `template`, `annual`); `template` also allows an explicit hard delete (UC-20 / C23); hard delete for month-scoped money rows (PRD §13).
- **i18n:** every user-facing string is keyed (`en`/`es`), including errors and warnings (PRD §11).
- **No auto-months:** nothing creates a month implicitly, anywhere (PRD C6/C12). Annuals (UC-14) also never auto-create lines — they only remind. The only catalog change month creation makes is deactivating committed fixed expenses that reached their last payment month (UC-29 / C29).
- **Schema:** no slice changes the schema — the sole exception is UC-14, which adds the `annual` table via migration 0002. UC-15 (Global Stats), UC-16 (Search), UC-17 (actual name autocomplete), and UC-19 (Excel export) are read-only and add no tables. UC-18 (pass to upcoming month) mutates `month_fixed_line` only and adds no tables. UC-20 adds one nullable column, `template.months` (migration 0005, PO decision 2026-11-03). UC-21 (theme, shipped) added `profile_settings.theme` (migration 0001). UC-22 and UC-23 (shipped) add none. UC-24 adds `category.counts_as_savings` (migration 0006, PO decision 2026-11-03). UC-25…UC-28 add none. UC-29 adds two nullable columns, `template.end_year` / `template.end_month` (migration 0007, PO decision 2026-11-11). UC-30 (income name autocomplete) is read-only and adds none. UC-31 (collaborative workspaces, PO decision 2026-11-27) adds `workspace` and `workspace_member`, replaces `user_id` with `workspace_id` on `category`, `template`, `annual` and `month`, and adds `month_actual_expense.created_by_user_id` (migration 0008). UC-32 (ownership transfer) adds `workspace_transfer` (migration 0009). UC-33 (convert private ↔ shared) adds none. UC-34 (align fixed expenses with created months) adds one nullable column, `month_fixed_line.template_id` (migration 0010, PO decision 2026-12-03).

## Build order and dependencies

| File | Slice | PRD coverage | Depends on |
| --- | --- | --- | --- |
| UC-00 | Foundations & database bootstrap | C5, C9, §16 | — |
| UC-01 | Google sign-in, allowlist & tenancy | UC-01, UC-02, UC-17, C1–C3 | UC-00 |
| UC-02 | i18n shell (en/es) | UC-03, C4, §11 | UC-00 |
| UC-03 | Categories (expense & income) | UC-05, UC-06, C10 | UC-01, UC-02 |
| UC-04 | Profile settings (currency) | UC-15, C9 | UC-01 |
| UC-05 | Fixed/estimated templates | UC-07, §6.3 | UC-03 |
| UC-06 | Month creation, cloning & home | UC-08, UC-14, UC-19, C6, C7, C12, C17 | UC-01, UC-03, UC-05 |
| UC-07 | Month incomes | UC-09, §6.5 | UC-06 |
| UC-08 | Actual expenses | UC-10, UC-16, C13 | UC-06 |
| UC-09 | Reserved lines (remaining, month-only) | UC-11, UC-18, §7.3 | UC-06 |
| UC-10 | Pass to actual & undo | UC-12, §7.5 | UC-08, UC-09 |
| UC-11 | Summary, savings & warnings | UC-13, UC-14, §7.1, §7.4, C8, C18 | UC-07, UC-08, UC-09 |
| UC-12 | PWA install | UC-04, C11 | UC-00 (slot anywhere) |
| UC-13 | One-off month expenses (special occasions) | UC-18, §6.6, §7.8 | UC-09 (reuses its `addMonthOnlyLine`; no new backend) |
| UC-14 | Annuals (yearly expense reminders) | UC-20, C19, §6.8, §7.9 | UC-03, UC-06 (recommend after UC-11 + UC-13). **Adds `annual` table (migration 0002)** |
| UC-15 | Global Stats (multi-year household analysis) | PO decision 2026-09-01 — pending PRD merge; **is** C16 / §14 reports (year view, category totals, charts). THIS file is SoT until merged | UC-01, UC-02, UC-03, UC-04, UC-06, UC-07, UC-08, UC-11. **UC-14 is DONE** — Annuals is in nav and will move into **More**. **No schema change** |
| UC-16 | Search (find actual expenses across years) | PRD **UC-21** / C20. THIS file is the detailed slice | UC-01, UC-02, UC-03, UC-04, UC-06, UC-08. **No schema change** |
| UC-17 | Actual name autocomplete (add-ticket form) | PRD **UC-22** / C13. THIS file is the detailed slice | UC-01, UC-02, UC-06, UC-08. **No schema change** |
| UC-18 | Pass estimated line to an upcoming month | PRD **UC-23** / C21. THIS file is the detailed slice | UC-01, UC-02, UC-06, UC-09. **No schema change** |
| UC-19 | Excel export of month expenses | PRD **UC-24** / C22. THIS file is the detailed slice | UC-01, UC-02, UC-04, UC-06, UC-07, UC-08, UC-09, UC-11. **No schema change** |
| UC-20 | Fixed expense hard delete & month schedule | PRD **UC-25** / C23. THIS file is the detailed slice | UC-05, UC-06, UC-11. **Adds `template.months` (migration 0005)** — PO decision 2026-11-03 |
| UC-21 | Theme preference (auto / light / dark) | Not in PRD (post-MVP). Retroactive slice of shipped work | UC-01, UC-04. **Added `profile_settings.theme` (migration 0001)** |
| UC-22 | Month Stats data tables & category details | Not in PRD. Retroactive slice of shipped work (0.9.0–0.9.1) | UC-08, UC-09, UC-11. **No schema change** |
| UC-23 | Swipe gestures on month rows | Not in PRD. Retroactive slice of shipped work (0.3.7–0.3.10) | UC-07, UC-08, UC-09, UC-10. **No schema change** |
| UC-24 | Savings categories (investments are not spending) | PRD **UC-26** / C24 (amends §6.2, §7.1, §7.4). THIS file is the detailed slice | UC-03, UC-11, UC-15, UC-19. **Adds `category.counts_as_savings` (migration 0006)** — PO decision 2026-11-03 |
| UC-25 | Estimate check (reconcile envelopes with tickets) | PRD **UC-27** / C25 (builds on §7.3). THIS file is the detailed slice | UC-08, UC-09, UC-11. **No schema change** |
| UC-26 | Move an actual expense to another month | PRD **UC-28** / C26 (any later created month, or up to 3 months back). THIS file is the detailed slice | UC-06, UC-08, UC-10, UC-11, UC-23. **No schema change** |
| UC-27 | Delete a month | PRD **UC-29** / C27 (fulfils §13 month header). THIS file is the detailed slice | UC-06. **No schema change** (cascade FKs exist) |
| UC-28 | Annual reminder "already added" state | PRD **UC-30** / C28 (amends §7.9 presentation). THIS file is the detailed slice | UC-14, UC-16. **No schema change** |
| UC-29 | Last payment month for committed fixed expenses (loans & instalments) | PRD **UC-31** / C29 (amends §6.3, §7.4, §7.8). THIS file is the detailed slice | UC-05, UC-06, UC-11, UC-20. **Adds `template.end_year` / `template.end_month` (migration 0007)** — PO decision 2026-11-11 |
| UC-30 | Income name autocomplete (add-income form) | PRD **UC-32** / C13 (extends UC-22 to incomes). THIS file is the detailed slice | UC-07, UC-17. **No schema change** — PO decision 2026-11-23 |
| UC-31 | Collaborative workspaces (private by default, shared with roles) | PRD **UC-33** / **C30**, **C31** (amends C1, C9, C10, §3, §5.1, §6, §13, §14). THIS file is the detailed slice. **Tenancy change**: adds `workspace` + `workspace_member`; `workspace_id` replaces `user_id` on `category`, `template`, `annual`, `month`; adds `month_actual_expense.created_by_user_id` (migration 0008) — PO decision 2026-11-27 | UC-00 … UC-30 (every tenant slice) |
| UC-32 | Workspace ownership transfer | PRD **UC-34** / **C32**. THIS file is the detailed slice. **Adds `workspace_transfer`** (migration 0009) — PO decision 2026-11-27 | UC-31 |
| UC-33 | Convert private workspace into shared (and back) | PRD **UC-35** / **C33**. THIS file is the detailed slice. **No schema change** — re-labels `workspace` rows; PO request 2026-11-27 | UC-31 (interacts with UC-32, either order) |
| UC-34 | Align fixed expenses with months already created (add to upcoming months; remove copies on deactivate/delete) | PRD **UC-36** / **C34** (amends C17, §6.6, §7.8, §13, §16). THIS file is the detailed slice. **Adds `month_fixed_line.template_id`** (migration 0010, no backfill) — PO decision 2026-12-03 | UC-05, UC-06, UC-09, UC-10, UC-20, UC-29, UC-31 |
| UC-35 | Sum several amounts into one actual expense (amounts joined by `+` / `-`, add and edit; only the result is saved) | PRD **UC-37** / **C35** (amends C9, §6.7, §11). THIS file is the detailed slice. **No schema change**, no server change — client-side amount input only; PO request 2026-12-09 | UC-08, UC-23 |
| UC-36 | Liquid Glass UI: re-implement the visual layer with the Liquid Glass UI kit, behavior unchanged (sub-slices 36a–36j) | `docs/plans/UI-LIQUID-GLASS-PLAN.md` is the slice file. **No PRD change, no schema change**; adds ADR-13 (`@ui-sdk` beta, vendored kit); PO decisions D1–D6 2026-12-12 | All DONE slices (UI only) |
| UC-37 | Quick filter on the month's actual expenses (name, notes, amount prefix) | PRD **UC-38** / **C36**. THIS file is the detailed slice. **No schema change**, no server change — browser-only filter; PO request 2026-12-13 | UC-08 |
| UC-38 | Possible duplicate tickets in the month Review tab ("Not a duplicate" mark, badge, row tag) | PRD **UC-39** / **C37**. THIS file is the detailed slice. **Schema change approved by the PO**: migration 0011 adds `month_actual_expense.duplicate_checked`; PO request 2026-12-13 | UC-08, UC-25, UC-31 |

```mermaid
flowchart TD
    UC00 --> UC01 --> UC03 --> UC05 --> UC06
    UC00 --> UC02 --> UC03
    UC01 --> UC04
    UC06 --> UC07 & UC08 & UC09
    UC08 & UC09 --> UC10
    UC07 & UC08 & UC09 --> UC11
    UC09 --> UC13
    UC03 & UC06 --> UC14
    UC13 --> UC14
    UC00 --> UC12
    UC04 & UC07 & UC08 & UC11 & UC14 --> UC15
    UC01 & UC02 & UC08 --> UC16
    UC01 & UC02 & UC08 --> UC17
    UC06 & UC09 --> UC18
    UC04 & UC07 & UC08 & UC11 --> UC19
    UC05 & UC06 & UC11 --> UC20
    UC01 & UC04 --> UC21
    UC08 & UC09 & UC11 --> UC22
    UC07 & UC08 & UC09 & UC10 --> UC23
    UC03 & UC11 & UC15 & UC19 --> UC24
    UC08 & UC09 & UC11 --> UC25
    UC06 & UC08 & UC10 & UC11 & UC23 --> UC26
    UC06 --> UC27
    UC14 & UC16 --> UC28
    UC05 & UC06 & UC11 & UC20 --> UC29
    UC07 & UC17 --> UC30
    UC30 --> UC31 --> UC32
    UC31 --> UC33
    UC20 & UC29 & UC31 --> UC34
    UC08 & UC23 --> UC35
```

## PRD §15 test-scenario map

| Scenario | File(s) |
| --- | --- |
| 1 Allowlist hit/miss (403, no leak) | UC-01 |
| 2 Two users isolated | UC-01 |
| 3 Create Aug 2026 twice → second fails | UC-06 |
| 4 App never creates a month by itself | UC-06 |
| 5 Clone mortgage 800 + groceries 400 + income 2000 → savings 800 | UC-06 + UC-07 + UC-11 |
| 6 Grocery ticket 50, remaining untouched → savings 750 | UC-08 + UC-11 |
| 7 Groceries remaining 350 → savings 800 | UC-09 + UC-11 |
| 8 Pass mortgage to actual → savings 800, only in actuals | UC-10 + UC-11 |
| 9 Undo pass (unedited) → back in fixed | UC-10 |
| 10 Edit actual after pass → no undo | UC-10 |
| 11 Inactive category blocked on new ticket; old ticket visible | UC-03 + UC-08 |
| 12 Estimated line can pass to actual (extended) | UC-10 |
| 13 Edit July in August → warning + persist | UC-11 |
| 14 Actual −20 increases savings by 20 | UC-08 + UC-11 |
| 15 Hard-delete actual → gone from sums | UC-08 |
| 16 Soft-delete category → hidden from pickers; history intact | UC-03 |
| 17 One-off August 30 → September has no 30 | UC-09 + UC-06 (E2E flow in UC-13) |
| 18 August remaining 100 → September remaining is template 400 | UC-09 + UC-06 |
| 19 Overspend: templates 400+50, actuals 500 → warning | UC-11 |
| 20 Annual charge_month=9 reminds in Sep any year, not Oct | UC-14 |
| 21 Soft-delete annual → no reminder; reactivate → reminder returns | UC-14 |
| 22 Quick-add prefills; no line until confirm | UC-14 |
| 23 Search is tenant-scoped (user B never sees user A’s tickets) | UC-16 |
| 24 Search matches name OR observations after accent-fold; Spanish shell | UC-16 |
| 25 Hard-deleted actual disappears from Search | UC-16 |
| 26 Add-actual name `ca` suggests prefix matches from this month + 2 prior; older months excluded | UC-17 |
| 27 Autocomplete corpus is tenant-scoped (user B never sees user A’s names) | UC-17 |
| 28 One character → no list; picking a suggestion fills the name only | UC-17 |
| 29 Pass September estimate to existing October → gone from Sep Estimated, present on Oct Estimated | UC-18 |
| 30 No later month this year, or History / other year → no Pass to upcoming month button | UC-18 |
| 31 Pass-to-upcoming is tenant-scoped (user B cannot move user A’s line) | UC-18 |
| 32 Export All is tenant-scoped; one sheet per owned month, newest first | UC-19 |
| 33 Select by year lists only years with months (desc); multiple years can be checked | UC-19 |
| 34 Select specific months lists owned months (desc); only checked months appear; totals match §7.1 | UC-19 |
| 35 Hard-delete template → gone from catalog + next clone; earlier month keeps its line | UC-20 |
| 36 Scheduled template cloned only into its month-numbers | UC-20 + UC-06 |
| 37 Schedule normalization (12 → none, 0 rejected, dedupe, 13 rejected) | UC-20 |
| 38 Overspend plan counts only templates applying to the open month | UC-20 + UC-11 |
| 39 User B cannot delete or reschedule User A's template | UC-20 |
| 40 Rescheduling/deleting a template never changes existing months | UC-20 |
| 41–46 Savings categories: split summary, retroactive reclassification, no overspend, Stats excludes investments from spend, income rejected, tenancy | UC-24 |
| 47–51 Estimate check: suggestion, multi-line distribution, release, no auto-reduce, tenancy | UC-25 |
| 52–57 Move actual: move keeps the row, 3-months-back window, any later month, same month rejected, pass-to-actual loses undo, tenancy | UC-26 |
| 58–61 Delete month: cascade, re-create clones current templates, cookie cleared, tenancy | UC-27 |
| 62–65 Annual reminder matched by category + folded name prefix; un-matched after delete | UC-28 |
| 66–73 Last payment month: copied up to and including it, deactivated when reached or skipped, back-fill keeps it active, committed only, reactivate clears it, overspend plan, tenancy, schedule interplay | UC-29 + UC-06 + UC-11 |
| 74–76 Add-income name autocomplete: 3-month window, income-only source, tenant-scoped, name-only fill | UC-30 |
| 78–93 Collaborative workspaces: backfill, private workspace per user, role matrix, membership and not-found answers, active workspace, single-workspace mode, cookie resume, currency per workspace | UC-31 |
| 94–103 Ownership transfer: offer, accept, decline, cancel, one offer, automatic invalidation, former Owner becomes Admin, data untouched, private workspace not transferable | UC-32 |
| 104–113 Convert private ↔ shared: share keeps data and ids and creates an empty private workspace, make-private replaces the private workspace and removes members, Owner only, confirmations enforced on the server, round trip, atomicity | UC-33 |
| 114–125 Align with created months: offer after create, current/upcoming only, schedule and last payment month, link-first then folded-name match, no duplicates, remove copies on deactivate/delete (opt-in, unchecked, past kept, tickets untouched), roles, link lifecycle, atomicity | UC-34 (+ UC-06 for the clone link) |
| 126–132 Sum amounts into one actual: add and edit, `+`/`-`, integer cents, comma per amount, invalid sums save nothing, phone + / ± buttons, other amount fields unchanged | UC-35 |
| 133–138 Quick filter on the month's tickets: name/notes folded contains, amount prefix, N of M and total, clear, browser-only | UC-37 |
| 139–147 Possible duplicates: same amount + category or folded name, transitive groups per month, Not a duplicate mark and its reset, badge and row tag, Reader, tenancy | UC-38 |

UC-15 has no PRD §15 scenario (it **is** the C16 reports feature, PO 2026-09-01); its acceptance tests live in the UC-15 file.
