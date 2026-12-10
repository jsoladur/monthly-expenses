# UC-35 — Sum several amounts into one actual expense

> **PRD status:** Product Owner request 2026-12-09. Merged into `docs/prds/GLOBAL.md` as **UC-37** / **C35** (amends C9, §6.7, §11). This file is the detailed implementation slice.
> **No schema change.** Only the result is stored, in the existing `month_actual_expense.amount`. The typed sum is never sent to the server and never stored.
> **PRD refs:** C9 (amount input), C15, §6.7 (actual expense), §7.6 (negative amounts), §11 (i18n), UC-10 (add actual), UC-16 (negative amounts).
> **ARCH refs:** ADR-5 and §8 (money: integer cents, never floats), §5 (layering — this slice adds **no** server action, service or repository change), ADR-9 (i18n).
> **Reuse first:** the shared `AmountInput` (`src/components/amount-input.tsx`) and its helpers (`src/components/amount-input-helpers.ts`). Everything C9 says about dot decimals, the comma-to-dot rule and the ± button still applies to each amount in the sum.

---

## 0. Why this exists

Two grocery tickets from the same shop on the same day are one expense for the household. Today the user adds them up in their head (or in another app) and types the total.

> **Type `15.14+17.00` in the amount and keep `32.14`.**

---

## 1. Goal

On the month workspace **Actual expenses** tab, the amount field of the **add-ticket form** (`#new-actual-amount`) and of the **inline edit form** of an existing ticket (`#edit-actual-amount-{id}`) accept a sum of amounts such as `15.14+17.00`. When the user leaves the field or saves, the field shows the result (`32.14`) and that result is what is saved.

Editing an existing ticket is the main case: the field starts with the stored amount (`15.14`); the user appends `+17.00`; the ticket is saved as `32.14`.

---

## 2. Rules — decided

| Rule | Value |
| --- | --- |
| Where | Add-ticket and edit-ticket amount fields of **actual expenses** only (§3 lists what is out). |
| Operators | `+` and `-` between amounts. No `×`, `÷`, `%`, parentheses or spaces kept (spaces are removed as typed). |
| Each amount | The C9 format without the two-decimal requirement: `^\d{1,12}(\.\d{1,2})?$`. `17` and `17.0` mean `17.00`. A single comma in an amount that has no dot becomes a dot as typed (`15,14+17` → `15.14+17`), applied per amount. |
| Leading sign | The first amount may start with `-` (`-5.00+2.00` = `-3.00`). |
| Size | At most **20** amounts in one sum. |
| Arithmetic | Each amount is parsed to **integer cents** from its digits (no `parseFloat`, no `Number` on the decimal string), summed as integers, formatted back with exactly two decimals (ADR-5). |
| Result | Must match the wire format `^-?\d{1,12}\.\d{2}$`. A result that does not fit is invalid. Zero and negative results are allowed, exactly as for a typed amount (§7.6). |
| When it is computed | On **blur** and on **submit** (Save button or Enter). While typing, a hint under the field shows the running result (`= 32.14`) once the sum is complete. |
| After computing | The field holds only the result. Until the user changes it, the hint line under the field keeps showing what was added up (`15.14+17 = 32.14`). That line must not disappear on blur: a layout shift between press and release makes the tap on Save / Add miss on phones. The sum itself is never stored. |
| Invalid sum | `15.14+`, `15.14++2`, `+3`, `1.234+1`, `abc` — the field is not replaced; the existing format hint shows (incomplete while typing, invalid after blur) and the form does not submit. |
| Server | Unchanged. The action still receives one amount string validated by `amountSchema` (`^-?\d{1,12}\.\d{2}$`). A request carrying `15.14+17.00` is rejected as `amountFormat`, as today. |
| Pass-to-actual tickets | Unchanged: saving a different amount on a converted ticket marks it edited after conversion and removes the undo, exactly as typing the new amount would (UC-10). |

### 2.1 Phone keypads

`inputMode="decimal"` keypads (iOS in particular) have **no `+` key and no `-` key**. Next to the existing ± button, the field gets a **+** and a **−** button (PO 2026-12-10: `25-4` must be typeable on a phone and save `21.00`):

- **+** / **−** append `+` / `-` after an amount. Right after another operator they replace it (`15.14+` → tap − → `15.14-`), so a mistaken tap is fixed with the other button. Nothing happens on an empty value, a lone `-` or a trailing dot. Focus and the keyboard stay on the field (same `onMouseDown` prevent-default as ±).
- **±**, when the value is a sum, flips the sign of the **last** amount: `15.14+17` → `15.14-17` → `15.14+17`. With a single amount it keeps its current behavior (flip the whole value).

Desktop keyboards can type `+` and `-` directly.

---

## 3. Out of scope

- Sums in any other amount field (incomes, reserved lines, one-off lines, templates, annuals, estimate check). The `AmountInput` gets an opt-in prop; only the two actual-expense fields turn it on. Extending it is a separate PO decision.
- Storing the sum, the individual amounts or a "made of N tickets" note. If the user wants that, they write it in observations.
- Multiplication, division, percentages, parentheses, memory, a calculator sheet.
- Splitting one ticket into several (the opposite operation).
- Locale-specific decimal commas beyond the existing per-amount comma-to-dot rule.

---

## 4. Pure helper contract

New pure functions in `src/components/amount-input-helpers.ts` (next to `classifyAmount`, shared by the component and the unit tests):

| Function | Contract |
| --- | --- |
| `isAmountSum(value)` | `true` when the value contains an operator after its first character (a leading `-` alone is not a sum). |
| `evaluateAmountSum(value)` | Returns `{ ok: true, amount: "32.14" }` or `{ ok: false, reason: "incomplete" \| "invalid" \| "tooLarge" \| "tooManyTerms" }`. Integer cents only. `incomplete` = would become valid with more typing (trailing operator, trailing dot). |
| `sanitizeAmountInput(raw)` | Extended: strips spaces; applies the existing comma-to-dot rule **per amount** when sums are allowed. |
| `toggleAmountSign(value)` | Extended: flips the last amount's operator when the value is a sum (§2.1). |
| `appendSumOperator(value, operator = "+")` | Appends `+` or `-` after an amount; replaces a trailing operator; returns the value unchanged when it is empty, a lone `-` or ends with `.`. |
| `classifyAmount(value, required, { allowSum })` | With `allowSum`, a complete valid sum is `"ok"`, a partial one `"incomplete"`, anything else `"invalid"`. Without it, behavior is unchanged. |

No helper ever converts an amount through floating point.

---

## 5. Layering

| Layer | Responsibility |
| --- | --- |
| `AmountInput` | New optional prop `allowSum?: boolean` (default `false`). When on: renders the **+** and **−** buttons, shows the `= result` hint while the sum is complete, replaces the value with the result on blur. When off, the component is byte-for-byte the current behavior. |
| `actuals-screen.tsx` | Passes `allowSum` to the add and edit `AmountInput`. Both submit handlers call `evaluateAmountSum` on `draftAmount` before building the payload; on success they send (and set) the result; on failure they keep the form open and show the format hint. |
| Server action / service / repository | **No change.** |

---

## 6. i18n

| Key | en | es |
| --- | --- | --- |
| `amountInput.addTerm` | Sum another amount | Sumar otro importe |
| `amountInput.subtractTerm` | Subtract an amount | Restar un importe |
| `amountInput.sumResult` | = {amount} | = {amount} |
| `amountInput.sumApplied` | {expression} = {amount} | {expression} = {amount} |
| `validation.amountSumFormat` | Use amounts like 15.14+17.00 (dot decimal, at most 20 amounts). | Usa importes como 15.14+17.00 (punto decimal, 20 importes como máximo). |

`validation.amountSumFormat` replaces `validation.amountFormat` as the hint only on fields with `allowSum`. `{amount}` is the plain dot-decimal result (the input format), not the locale-formatted currency.

---

## 7. Acceptance criteria / tests

Mapped PRD §15 scenarios: **#126 – #132**.

### Unit (Vitest) — `tests/unit/amount-sum.test.ts`

1. `15.14+17.00` → `32.14`; `15.14+17` → `32.14`; `0.10+0.20` → `0.30` (no float drift) (**#126**).
2. `20.00-5.50` → `14.50`; `-5+2` → `-3.00`; `5.00-5.00` → `0.00` (**#127**).
3. `15,14+17,00` sanitizes to `15.14+17.00`; `1 5.14 + 2` sanitizes to `15.14+2` (**#128**).
4. `15.14+` and `15.14+17.` are `incomplete`; `15.14++2`, `+3`, `1.234+1`, `abc+1` are `invalid` (**#129**).
5. `999999999999.99+0.01` is `tooLarge`; 21 amounts is `tooManyTerms` (**#129**).
6. `toggleAmountSign('15.14+17')` → `15.14-17` → `15.14+17`; on `15.14` → `-15.14` (unchanged single-amount behavior) (**#131**).
7. `appendSumOperator` on `''`, `-`, `15.` returns the value unchanged; on `15.14` returns `15.14+`; with `-` on `25` returns `25-`; on `15.14+` with `-` returns `15.14-` (**#131**).
8. Without `allowSum`, `classifyAmount('15.14+17.00', true)` is `invalid` and every existing amount-input test stays green (**#132**).

### E2E (Playwright) — `tests/e2e/actual-amount-sum.spec.ts`

9. Open a month, add a ticket with amount `15.14+17.00` → the list shows one ticket of `32.14`; the month summary moves by `32.14` (**#126**).
10. Edit an existing ticket of `15.14`: append `+17.00`, save → the same row (same id) shows `32.14`; no second row (**#130**).
11. Type `15.14+17` → while typing, the hint shows `= 32.14`; tab out → the field shows `32.14` (**#126**).
12. Type `15.14+` and press Save → nothing is saved; the sum hint shows (**#129**).
13. On a phone viewport: type `20`, tap **+**, type `5.5`, tap **±** → field `20-5.5`; save → `14.50`. Type `25`, tap **−**, type `4` → `= 21.00`; save → `21.00` (**#131**). On a keyboard, typing `25-4` saves `21.00` on add and `10.00-4` saves `6.00` on edit (**#127**).
14. The income, reserved-line and template amount fields show no **+** / **−** buttons and reject `1+1` as before (**#132**).
15. Spanish locale: the **+** / **−** button labels are "Sumar otro importe" / "Restar un importe".

### Quality

Typecheck + lint clean; i18n parity (`en` / `es`); no server-side change; existing amount-input, actuals and UC-10 tests stay green.

---

## Depends on

- **UC-08** (actual expenses add/edit), **UC-23** (row edit toggles — edit stays inline), and the C9 amount-input work (comma-to-dot, ± button, shipped in 0.20.1).
- **No schema change.**
