# UC-38 — Possible duplicate tickets in the month review

> **PRD status:** Product Owner request 2026-12-13. Merged into `docs/prds/GLOBAL.md` as **UC-39** / **C37**. This file is the detailed implementation slice.
> **Schema change approved by the PO (2026-12-13):** migration **0011** adds `month_actual_expense.duplicate_checked boolean NOT NULL DEFAULT false`, the "not a duplicate" mark.
> **PRD refs:** §6.7 (actual expense), C31 (roles), §10 (month workspace), §11. **ARCH refs:** §5 layering (thin action → service → repository), ADR-5, ADR-9, ADR-12 (workspace access).

---

## 1. Goal

A ticket typed twice (the same receipt entered on the phone and again later) silently doubles the spend. The month's **Review** tab ("Revisión", formerly only the estimate check of UC-25) lists **possible duplicates** so the user can delete the extra ticket or mark the group as not a duplicate.

## 2. Rules — decided (PO 2026-12-13)

| Rule | Value |
| --- | --- |
| Scope | Actual expenses of the **same month** only. Incomes and reserved lines are never compared. |
| Pair | Two tickets are a possible duplicate when they have the **same amount** (to the cent, sign included) **and** either the **same category** or the **same name** (folded: case and accents ignored, spaces trimmed and collapsed). |
| Group | Pairs join into groups (if A pairs with B and B with C, A, B and C are one group). A group has at least two tickets. |
| Flagged | A group is shown while at least one of its tickets is **not** marked as checked. |
| Not a duplicate | A button on each group marks all its tickets as checked (`duplicate_checked = true`); the group disappears. A ticket added later that joins the group is unchecked, so the group shows again. |
| Mark is reset | When a ticket's **amount, category or name** changes, or it is **moved** to another month, its mark is cleared. Editing only the notes keeps it. |
| Who | Every member sees the groups. **Editor, Admin and Owner** may mark a group as not a duplicate (it is a review mark, not a money change). Readers see no button. The server checks the role and that every ticket belongs to the month of the active workspace. |
| Review tab | Two sub-tabs (PO 2026-12-13, v0.24.2): **Duplicates** ("Duplicados") and **Estimates** ("Estimaciones", the UC-25 estimate check), each with a red count when it has flagged items. The tab opens on Duplicates unless it is empty and Estimates is not. The Duplicates sub-tab shows a "Possible duplicates" section: one card per group: the shared amount and why it matched (same category, same name or both), then the tickets with their usual edit, move and delete actions (the same row as on the Actuals tab, with the same role rules), and the **Not a duplicate** button. When no group is flagged the section stays and shows a green "No possible duplicates this month." note (PO 2026-12-13, v0.24.1). The estimate check (UC-25) follows unchanged. |
| Badge | The Review tab's red badge counts flagged estimate categories **plus** duplicate groups. |
| Actuals list | Each ticket in a flagged group shows a small orange **Possible duplicate** tag. |
| Labels | The tab is "Review" in English (was "Estimate check"); Spanish keeps "Revisión". |

## 3. Implementation notes

- Pure rule in `src/lib/duplicate-actuals.ts` (`findDuplicateGroups`), unit-tested; the month page (RSC) applies it to the tickets it already loads.
- Repository: `markActualsDuplicateChecked(workspaceId, monthId, ids)` updates only rows of that month whose month belongs to the workspace; `updateActual` clears the mark in SQL when amount, category or name differ; `moveActual` clears it.
- Service: `markNotDuplicate(access, { monthId, actualIds })` authorizes `reviewDuplicates` (Editor+), checks the month, rejects ids that are not all in it, and requires the ids to form a current group.
- Action: `markNotDuplicateAction` (Zod → service → revalidate the month).

## 4. Acceptance (PRD §15 #139–#147)

139. Two tickets with the same amount and category are one group, whatever their names.
140. Two tickets with the same amount and the same folded name are one group, whatever their categories.
141. Same amount alone (different category and name) is not a group; different amounts never are.
142. Groups are transitive and stay inside one month.
143. "Not a duplicate" hides the group and lowers the badge; adding a matching ticket shows it again.
144. Changing a checked ticket's amount, category or name, or moving it, clears its mark; editing only its notes does not.
145. Flagged tickets show "Possible duplicate" on the Actuals tab; the Review badge counts the groups.
146. A Reader sees the groups without the button; the action refuses a Reader.
147. Tenancy: ids of another workspace or another month mark nothing.
