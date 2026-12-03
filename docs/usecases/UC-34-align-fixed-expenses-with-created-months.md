# UC-34 — Align fixed expenses with months already created

> **Database:** **adds one column** — `month_fixed_line.template_id uuid NULL` (FK → `template.id` `ON DELETE SET NULL`) + index, via migration **0010**. Existing rows stay `NULL` (no backfill). Product Owner decision 2026-12-03.
> **PRD refs:** **UC-36** / **C34** (amends C17, §6.6, §7.8, §16); §6.3; §7.5; §7.7; §13. Screen 7 (PRD §10). Role matrix: slice UC-31 §3.
> **ARCH refs:** §4 (data model), §5 (layering), ADR-5 (money), ADR-12 (workspace access).

## 0. Why this exists

A month copies the fixed expenses once, when it is created (C17, §7.8). Users often create the next months ahead of time. Example, today 2026-12-03:

1. Fixed expenses exist (Mortgage, Gym, …).
2. The user creates December 2026, January 2027 and February 2027 in advance. Each copies the fixed expenses that exist at that moment.
3. During December the user subscribes to HBO and adds it as a new fixed expense.
4. HBO is **not** in December, January or February, because those months already exist. The user has to add a one-off line to each month by hand.

The reverse happens too: the user cancels the gym in December and deactivates or deletes the fixed expense. December, January and February still hold the Gym copy, so the reserve is wrong until the user deletes each copy by hand.

## 1. Goal

Two explicit, user-confirmed actions on the Fixed expenses screen. Neither runs on its own:

1. **Add to months already created** ("Align with created months"). Copies one fixed expense into the current and later months the user picks, among those that already exist and do not hold it yet.
2. **Remove copies on deactivate / delete.** When a fixed expense is deactivated or deleted and the current or later months hold a copy of it, the confirmation lists those months and offers to delete the copies in the same step.

Past months are never touched. Months are still never created by the app (C6). Months still never sync with fixed expenses on their own: each action is one explicit write the user confirmed.

## 2. Product Owner decisions (2026-12-03)

- **Link plus name fallback.** A new nullable `month_fixed_line.template_id` records which fixed expense a line was copied from. It is set by month creation and by this slice's action from now on. Rows that exist already (production data) stay `NULL`: **no backfill**. To find copies made before the column existed, the app falls back to a name match (§3.2). The link is the first priority; the name match applies only when no linked copy of that fixed expense exists in the month.
- **Entry points.** A row action on every active fixed expense, **plus** an offer right after a fixed expense is created, when at least one month would take it.
- **Removal list.** All current/upcoming copies are listed, **none checked** (PO correction 2026-12-03: removing copies is opt-in; only the after-create offer starts with everything checked). Each shows its remaining amount. A copy whose remaining no longer equals its original amount is flagged as edited. The user checks the copies to remove.

## 3. Rules

### 3.1 Which months count ("current or upcoming")

- A month is **eligible** when it already exists in the **active workspace** and its period is the **current calendar month or later**: `year * 12 + month >= currentYear * 12 + currentMonth`.
- "Current" uses the server clock in **UTC**, the same as the past-month warning (`summary.ts`) and the estimate check (`estimate-check.ts`). The pure helper takes `now` as an argument so it can be tested.
- Months before the current month are never listed and never changed by this slice, even if they lack the copy or still hold it.

### 3.2 What counts as "a copy of fixed expense T in month M"

A `month_fixed_line` row L of month M is a copy of T when:

1. **Linked:** `L.template_id = T.id`. Or, only when M has **no** linked copy of T:
2. **Name match:** `L.template_id IS NULL` **and** `L.origin = 'cloned'` **and** `L.category_id = T.category_id` **and** `L.kind = T.kind` **and** `fold(L.name) = fold(T.name)`.

- `fold` = the annual-match fold (`foldAnnualName` in `src/lib/annual-match.ts`: accent fold + lower case + trim + collapsed spaces). It is an **exact** equality after folding, not a prefix match.
- Only `cloned` lines match by name. One-off lines (`month_only`), including estimates carried over with "Pass to upcoming month" (UC-18), never match by name.
- A line that was passed to actual (UC-10) no longer exists as a line, so it is never a copy: tickets are never touched by this slice.
- If two fixed expenses share category, kind and folded name, one unlinked line can match both. Then:
  - Align treats it as present for both (it never adds a duplicate).
  - Removal lists it for whichever one is being removed.
  - This is accepted: the user sees the line in the list and can uncheck it.
- Matching runs at read time. Nothing is written to `template_id` when a name match is found.

### 3.3 Add to months already created (align)

- **Who:** Admin and Owner. The `manageTemplates` action of the UC-31 §3 matrix covers both the template and reserved-line writes. Editor and Reader do not see the action. Calling the action anyway gets the forbidden answer. Non-members get not-found.
- **Which fixed expenses:** **active** ones only. Inactive rows offer no align action.
- **Months offered for T:** every eligible month (§3.1) where:
  - T **applies**: the schedule includes the month-number (C23), and for a committed fixed expense with a last payment month, the month is not after it (C29);
  - **and** M does not already hold a copy of T (§3.2).
- Eligible months where T applies and a copy already exists are shown **disabled**, labelled "Already added", so the user sees the full picture. Months where T does not apply are not shown.
- **The row action is shown only when at least one month is offered.** Otherwise the row has no align action. Nothing to do, nothing to click.
- **What is written for each picked month:** one `month_fixed_line`:
  - `category_id`, `name`, `observations`, `kind` copied from T;
  - `original_amount = remaining_amount = T.amount` (cents in domain code, `numeric(14,2)` in the DB, ADR-5);
  - `origin = 'cloned'`, `template_id = T.id`.
  - The result is exactly what month creation would have written.
- **One transaction** for all picked months. For each month: lock the month row (`SELECT … FOR UPDATE`), re-check eligibility, that T applies, and that no copy exists, then insert. A month that fails the re-check is **skipped**, not an error: someone else may have added it, or the clock passed into a new month. The result reports `{ added: number, skipped: number }`. If nothing could be added, the answer is `nothingToAlign`.
- The fixed expense itself is never changed. No other month and no other fixed expense is touched.

### 3.4 Offer right after create

- After `createTemplateAction` succeeds, its result includes the **offered months** for the new fixed expense (§3.3). The add form no longer only closes:
  - **No month offered** (no upcoming months created, or the schedule excludes them all): the create sheet closes as it does today.
  - **At least one month offered:** the create sheet closes and the **align sheet opens** for the new fixed expense, with every offered month **pre-checked**. Its heading says the fixed expense was saved and asks whether to add it to the months already created. **Not now** closes it and adds nothing. The fixed expense stays saved either way.
- The inline edit form never offers alignment, and an edit never changes existing copies (§7.8 still holds for edits; see §8).

### 3.5 Remove copies on deactivate / delete

- **Who:** Admin and Owner, as today for deactivate and delete.
- When the user clicks **Deactivate** or **Delete** on T, the client already has T's **current copies**: every eligible month (§3.1) holding a copy of T (§3.2), loaded by the RSC.
  - **No current copies:** the flow is exactly today's. Deactivate runs at once. Delete asks the existing `window.confirm`.
  - **At least one copy:** a bottom sheet (`Drawer`, `src/components/ui/drawer.tsx`) opens instead of the browser confirm. It lists each month (`{Month} {year}`, newest last, i.e. chronological), with the copy's remaining amount. An **Edited** badge appears when `remaining_amount ≠ original_amount`, and a **Matched by name** hint when the copy has no link (§3.2 step 2). Every row starts **unchecked** (PO 2026-12-03). Buttons:
    - Primary, destructive for delete: **Deactivate and remove N copies** / **Delete and remove N copies**. N follows the checked count. With zero checked it reads **Deactivate only** / **Delete only**.
    - **Cancel**: nothing changes.
  - The delete sheet keeps today's warning that past months keep their copy.
- **Server:** `deactivateTemplateAction` / `deleteTemplateAction` gain an optional `removeLineIds: string[]` (default `[]`, max 60). In **one transaction**:
  1. Deactivate (soft) or hard-delete T, as today.
  2. For each id: the line must belong to a month of the active workspace whose period is eligible **at the time of the request**, and must still be a copy of T by §3.2. Line matching is evaluated **before** step 1 changes T. For delete, `ON DELETE SET NULL` clears the link when the row goes.
  3. Hard-delete the lines that pass (PRD §13: month lines are hard delete).
  4. Ids that fail are skipped silently: already deleted, passed to actual, another workspace, or a past month. Ids of another workspace behave like missing ids, never an error that reveals them.
  - The result reports `{ removed: number }`.
- Removing a copy never touches tickets (`month_actual_expense`), incomes, other lines or past months.
- **Reactivate** offers nothing. To put the copies back after reactivating, the user runs Align.
- **Automatic deactivation at month creation** (C29, last payment month reached) asks nothing and removes nothing: the copies up to and including the last payment month are correct by definition.

### 3.6 Who sees what

| Action | Reader | Editor | Admin | Owner |
| --- | --- | --- | --- | --- |
| See the align and remove-copies sheets | | | ✔ | ✔ |
| Align a fixed expense with created months | | | ✔ | ✔ |
| Remove current/upcoming copies when deactivating or deleting | | | ✔ | ✔ |

No new matrix action. Both writes use the existing `manageTemplates` action, because the Fixed screen's write controls are already Admin+.

## 4. Data model — migration 0010

```sql
ALTER TABLE month_fixed_line
  ADD COLUMN template_id uuid NULL REFERENCES template(id) ON DELETE SET NULL;
CREATE INDEX month_fixed_line_template_idx ON month_fixed_line (template_id);
```

- `NULL` = unknown origin: a one-off line, a line created before migration 0010, a carried-over estimate, or a line whose fixed expense was hard-deleted.
- **No backfill** (PO decision). The name fallback (§3.2) covers older rows.
- Drizzle: add `templateId` to the `monthFixedLine` table in the schema. Generate the migration with drizzle-kit, then check it by hand (the 0008 pattern).
- Workspace safety: the FK cannot enforce that T and M are in the same workspace. The service guarantees it: T is loaded with `workspaceId` and M is loaded with `workspaceId`, both from the same `WorkspaceAccess`.
- ARCH §4 "no FK references `template`" changes: one FK now references it, with `ON DELETE SET NULL`, so the UC-20 hard delete still never deletes or blocks month rows.

### Writers of `template_id`

| Writer | Value |
| --- | --- |
| UC-06 `createMonth` clone | `template.id` of the source template |
| UC-34 align | `T.id` |
| UC-09 add month-only line | `NULL` |
| UC-18 pass to upcoming month (target line) | `NULL` (it is a carry-over, `origin = month_only`) |
| UC-10 undo pass-to-actual (re-inserted line) | `NULL`: the actual keeps no snapshot of the link. The line keeps its `cloned` origin from the snapshot, so the name fallback still finds it. No extra column (PO keeps the schema change to one column). |
| UC-26 / UC-27 / UC-31 deletes | rows are deleted, unchanged rules |

## 5. Server-side work

### 5.1 Pure helpers — `src/lib/template-alignment.ts`

- `periodIndex(year, month) = year * 12 + month - 1` (same idea as `move-window.ts`).
- `isCurrentOrUpcoming({ year, month }, now: Date): boolean` (UTC).
- `findCopy(template, lines): Line | null`: §3.2 on the lines of one month. Linked first, then name match. Returns which rule matched (`"link" | "name"`).
- `alignmentPlan(template, months, linesByMonth, now)` → `{ offered: Period[], alreadyAdded: Period[] }`: uses `appliesToMonth` (UC-20) and the last-payment-month rule (`template-end.ts`, UC-29).
- `currentCopies(template, months, linesByMonth, now)` → `{ monthId, year, month, lineId, remaining, original, matchedBy }[]`.

All pure, unit-tested, shared by the RSC and the service (same pattern as `move-window.ts`).

### 5.2 Repositories (`workspaceId` first, every `WHERE` filters it)

- `month.ts`: `listMonthsFromPeriod(workspaceId, fromYear, fromMonth, tx?)`: eligible months, ascending. `lockMonth(workspaceId, monthId, tx)`: `SELECT … FOR UPDATE`.
- `reserved-line.ts`:
  - `listLinesForMonths(workspaceId, monthIds, tx?)`: joins `month`, filters `month.workspace_id`.
  - `insertMonthLine` accepts `templateId` (default `null`).
  - `deleteMonthLines(workspaceId, lineIds, tx)`: `DELETE … USING month WHERE month.workspace_id = $1 AND …`; returns the deleted ids.
- `template.ts`: the clone insert in `createMonth` passes `templateId`.

### 5.3 Service — `src/server/services/template-alignment.ts`

All functions take `access: WorkspaceAccess` resolved by `resolveActiveWorkspace()`, and authorize `manageTemplates`.

- `getAlignmentOverview(access, now)`: for the Fixed screen RSC. Per **active** template: `offered`, `alreadyAdded`. Per template (active or inactive): `currentCopies`. Three queries: eligible months, their lines, templates. No N+1.
- `alignTemplate(access, { templateId, monthIds }, now)`: §3.3. Throws `TemplateNotFoundError` (missing, other workspace, soft-deleted) and `TemplateInactiveError`. Returns `{ added, skipped }`.
- `templates.ts`: `deactivateTemplate` / `deleteTemplate` gain `removeLineIds` and run §3.5 in their existing transaction. `createTemplate` returns the created row. The action computes the offer with `alignmentPlan`.
- `months.ts` `createMonth`: writes `template_id` on cloned lines. No other change.

### 5.4 Actions — `src/actions/templates.ts`

- `alignTemplateAction({ templateId: uuid, monthIds: uuid[] (1–24) })`: Zod → `alignTemplate` → `revalidatePath` for the templates page and for each affected month page. Error codes: `notFound`, `inactive`, `nothingToAlign`, `forbidden`.
- `createTemplateAction`: result adds `alignOffer: { monthId, year, month }[]`.
- `deactivateTemplateAction` / `deleteTemplateAction`: input adds `removeLineIds?: uuid[]` (max 60). Result adds `removed`. Revalidate the affected month pages when `removed > 0`.

## 6. Routes / UI (screen 7, `/[locale]/templates`)

Follows `styles/STYLE-GUIDE.md` and the AGENTS.md UI rule: sheets for this flow, editing stays inline.

- **Row action:** a calendar-plus `IconButton` ("Add to created months"), placed before Deactivate / Delete on active rows that have at least one offered month. It has a visible tooltip and an `aria-label`. On phones it sits in the same action group as the other row icons (44px target).
- **Align sheet** (`src/app/[locale]/templates/align-months-drawer.tsx`, built on `Drawer` like `move-actual-drawer.tsx` and `pass-to-upcoming-month-drawer.tsx`):
  - Title: "Add {name} to months already created". Subtitle: the amount and kind ("Committed · 15.99 €"), so the user knows what will be written.
  - Body: one row per eligible month, ascending (current month first), showing the locale month name and year. The current month gets a "This month" tag.
  - Offered months are checkboxes (44px rows). From the row action they start **unchecked**; from the after-create offer they start **checked**. Already-added months are disabled rows with a check icon and "Already added".
  - "Select all" / "Clear" text buttons when more than three months are offered.
  - Footer: primary **Add to N months** (disabled at N = 0) and **Not now** / **Cancel**. While pending, the primary shows the spinner pattern already used by the other sheets.
  - On success: the sheet closes and an inline status line (`role="status"`, the app has no toast system) says "Added to N months" (plus "N skipped" when the server skipped some). On `nothingToAlign`, an inline message: "These months already have it."
- **Remove-copies sheet** (`remove-copies-drawer.tsx`): §3.5 layout. Each row shows the month, the amount (`Intl` currency of the workspace), and the **Edited** / **Matched by name** badges in the muted-chip style. Destructive styling only on the delete variant's primary button.
- Empty and Reader/Editor states: no new controls appear (UC-31 hides Fixed writes for them already).

## 7. i18n keys (`en` / `es`)

- `templates.align.{action, title, subtitle, thisMonth, alreadyAdded, selectAll, clear, submit, cancel, notNow, savedOffer, success, skipped, nothingToAlign}`
- `templates.removeCopies.{titleDeactivate, titleDelete, help, edited, matchedByName, submitDeactivate, submitDelete, deactivateOnly, deleteOnly, cancel, pastMonthsKept, removed}`
- `errors.template.{inactive, nothingToAlign}`

Month names come from `Intl` with the active locale, never hardcoded. Counts use ICU plurals.

## 8. Non-goals

- **No sync on edit.** Changing a fixed expense's amount, name, category, schedule or last payment month never offers to update existing copies (§7.8 unchanged). This could be a later slice ("update upcoming copies"); it is not this one.
- **No bulk align across fixed expenses.** The PO chose a row action. A page-level "align everything" button is out of scope.
- **No past months.** History is never rewritten by this slice.
- **No backfill of `template_id`**, and name matches are never persisted.
- **No auto-run.** Nothing aligns or removes without the sheet being confirmed.
- Annuals (UC-14) are unaffected.

## 9. Acceptance criteria

1. With Dec 2026, Jan 2027 and Feb 2027 created and today in Dec 2026, creating fixed expense "HBO 15.99" opens the align sheet with the three months pre-checked. Confirming adds one HBO line (remaining = original = 15.99, origin cloned, linked) to each. November 2026, if it exists, is untouched.
2. "Not now" on that sheet adds nothing; HBO stays in the catalog; the row then shows the align action.
3. A fixed expense scheduled for {1, 3} offers only Jan 2027 among Dec/Jan/Feb. A committed one ending Dec 2026 offers only Dec 2026.
4. A month that already holds a linked copy, or an unlinked cloned line with the same category, kind and folded name (`"hbo "` vs `"HBO"`), is shown as Already added and is never written twice.
5. A one-off line named "HBO" does not count as a copy. A cloned "HBO" in another category does not count either.
6. Deactivating Gym with copies in Dec/Jan/Feb opens the remove sheet with three unchecked rows. Checking all three and confirming deactivates Gym and deletes exactly those three lines; Nov 2026's copy stays.
7. With nothing checked the button reads "Deactivate only" and every copy stays; checking Dec and Feb only reads "Deactivate and remove 2 copies" and keeps Jan's copy.
8. A copy already passed to actual is not listed, and its ticket is untouched.
9. Deleting a fixed expense with no current/upcoming copies keeps today's confirm flow and changes no month.
10. Editor and Reader cannot align or remove copies (forbidden); a non-member gets not-found; ids of another workspace's lines are ignored.
11. The align and remove operations are each one transaction: a failure leaves the catalog and every month as before.

## 10. Tests (PRD §15 scenarios 114–125)

- **Unit** (`tests/unit/template-alignment.test.ts`): `isCurrentOrUpcoming` at year boundaries (Dec → Jan) in UTC. `findCopy` link-first precedence, name fold, origin and category/kind guards. `alignmentPlan` with schedule and last payment month. `currentCopies` edited flag.
- **Integration** (`tests/integration/template-alignment.test.ts`, real PostgreSQL):
  - scenarios 114–123;
  - migration 0010: existing lines stay `NULL`, new clones get the link;
  - hard delete sets copies' `template_id` to `NULL` (`ON DELETE SET NULL`);
  - concurrent align of the same month inserts one line (row lock).
- **E2E** (`tests/e2e/template-alignment.spec.ts`, Playwright, mobile + desktop):
  - create fixed expense → offer sheet → add to 2 months → lines visible on those month pages;
  - deactivate with copies → uncheck one → only the checked copies are gone.

Mapped scenarios: see PRD §15 #114–#125.

## 11. Decisions taken while drafting (PO to confirm)

1. **Eligible = current calendar month or later, in UTC**, matching the existing past-month warning. A user in Madrid just after midnight on the 1st still sees the previous month as "current" for one or two hours.
2. **Name fallback = exact folded equality** (not prefix, unlike annual reminders), restricted to `cloned` lines of the same category and kind, to keep false positives low on a destructive flow.
3. **Row action hidden when nothing can be aligned**, rather than shown disabled.
4. **Row action starts unchecked; the after-create offer starts pre-checked.** The offer exists precisely to add the new expense; the row action is a deliberate pick.
5. **Undo of pass-to-actual drops the link** (no extra snapshot column); the name fallback still finds the restored line.
6. **Limits:** at most 24 months per align call and 60 line ids per remove call (Zod), far above any real case.

## 12. Implementation notes (2026-12-03)

- Migration `drizzle/0010_month_line_template_link.sql` (drizzle-kit, header added by hand): column, FK `ON DELETE SET NULL`, index `month_fixed_line_template_idx`.
- Pure rules in `src/lib/template-alignment.ts` (`findCopy`, `alignmentPlan`, `currentCopies`, `isCurrentOrUpcoming`, `templateApplies`). Service `src/server/services/template-alignment.ts` (`getAlignmentOverview`, `getAlignmentOffer`, `alignTemplate`, `removeCurrentCopies`).
- `deactivateTemplate` / `deleteTemplate` now open their own transaction (or join the caller's `tx`), take `removeLineIds` and `now`, and return the row plus `removedFrom` (the months whose copy went). Their old single-statement behaviour is unchanged when `removeLineIds` is empty.
- `alignTemplate` raises `NothingToAlignError` only after the transaction commits with zero inserts. Its not-found error is `TemplateNotFoundForAlignError`, a separate class to avoid an import cycle with `templates.ts`; the action maps it to `notFound`.
- The page passes `today` (server UTC) so the client marks "This month" without trusting the device clock.
- The after-create offer lives in `templates-screen.tsx`. `AddTemplateForm.onCreated` now receives the created fixed expense and its `alignOffer`.
- Tests: `tests/unit/template-alignment.test.ts` (11), `tests/integration/template-alignment.test.ts` (#114–#125, 12), `tests/e2e/template-alignment.spec.ts` (2 flows × chromium + mobile-safari).

## 13. Depends on / unlocks

- Depends on: UC-05, UC-06, UC-09, UC-10, UC-20, UC-29, UC-31.
- Unlocks: —
