# UC-37 — Quick filter on the month's actual expenses

> **PRD status:** Product Owner request 2026-12-13. Merged into `docs/prds/GLOBAL.md` as **UC-38** / **C36**. This file is the detailed implementation slice.
> **No schema change, no server change.** The filter runs in the browser over the tickets the month page already loaded.
> **PRD refs:** §6.7 (actual expense), §10 (month workspace), §11 (i18n). **ARCH refs:** §5 (reads in RSC; this slice adds no action, service or repository), ADR-5 (money in integer cents), ADR-9 (i18n).

---

## 1. Goal

A month can hold dozens of tickets (65 in the PO's December). On the month workspace **Data → Actuals** tab ("Gastos"), a search field filters the ticket list as the user types, so a ticket is found by its **name**, its **notes** or its **amount** without scrolling.

## 2. Rules — decided (PO 2026-12-13)

| Rule | Value |
| --- | --- |
| Where | Data → Actuals tab only, between the "New expense ticket" button and the list. Shown when the month has at least one ticket. |
| Text match | The ticket's name or notes **contain** the typed text, ignoring case and accents (`regalo` finds `Regaló`), with surrounding spaces trimmed and inner runs of spaces collapsed. |
| Amount match | When the typed text is a number (`25`, `25.9`, `25,99`, `-25`), a ticket also matches when its amount, written without sign and thousands separators with two decimals (`1234.56`), **starts with** that number. A comma counts as the decimal dot. `25` finds 25.99 and 250.00; `25.9` finds 25.99. The sign is ignored. |
| Either | A ticket is shown when the text match **or** the amount match holds. |
| Empty | An empty or blank field shows every ticket. |
| Result line | While a filter is active: "**N of M** · total" (the shown tickets' amounts summed in integer cents). With no match: "No tickets match". |
| Clear | An ✕ button inside the field clears it. |
| State | Not stored and not in the URL: reloading the page clears it. The month summary, the Committed list under the tickets, and the other tabs are not filtered. |
| Rows | The shown rows keep all their actions (edit, move, delete, swipe, undo pass). |

## 3. Out of scope

Filtering incomes, reserved lines or other months (Search, UC-16, covers every month); category-name matching (the PO chose name, notes and amount only).

## 4. Acceptance (PRD §15 #133–#138)

133. Typing part of a ticket name, in any case and without accents, shows only the tickets whose name or notes contain it.
134. A note's text finds its ticket.
135. `25` shows the tickets whose amount starts with 25 (25.99, 250.00) and hides 125.00; `25,9` behaves as `25.9`.
136. The result line shows "N of M" and the shown tickets' total; no match shows "No tickets match".
137. Clearing the field (✕ or deleting the text) shows every ticket again.
138. The filter changes nothing on the server: the month summary and the other tabs stay the same.

Unit tests cover the pure matcher (`src/lib/actual-filter.ts`); Playwright covers #133–#137 in `tests/e2e/actuals-filter.spec.ts`.
