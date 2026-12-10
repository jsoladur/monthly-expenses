# UC-35 — Sum several amounts into one actual expense

> **PRD status:** Product Owner request 2026-12-09. Merged into `docs/prds/GLOBAL.md` as **UC-37** / **C35** (amends C9, §6.7, §11). This file is the detailed implementation slice.
> **No schema change.** Only the result is stored, in the existing `month_actual_expense.amount`. The typed expression is never sent to the server and never stored.
> **PRD refs:** C9 (amount input), C15, §6.7 (actual expense), §7.6 (negative amounts), §11 (i18n), UC-10 (add actual), UC-16 (negative amounts).
> **ARCH refs:** ADR-5 and §8 (money: integer cents, never floats), §5 (layering — this slice adds **no** server action, service or repository change), ADR-9 (i18n).
> **Reuse first:** the shared `AmountInput` (`src/components/amount-input.tsx`) and its helpers (`src/components/amount-input-helpers.ts`). Everything C9 says about dot decimals, the comma-to-dot rule and the ± button still applies to each amount in the expression.

Notation: in this file `A`, `B`, `C` stand for amounts in the C9 input format.

---

## 0. Why this exists

Several receipts often make up one household expense, and a receipt sometimes needs a discount or refund taken off. Without this feature the user works out the total elsewhere and types it.

> **Type the amounts joined by `+` and `-` in the amount field; the app saves the result.**

---

## 1. Goal

On the month workspace **Actual expenses** tab, the amount field of the **add-ticket form** (`#new-actual-amount`) and of the **inline edit form** of an existing ticket (`#edit-actual-amount-{id}`) accept an expression of amounts joined by `+` and `-` (`A+B`, `A-B`, `A+B-C`, …). When the user leaves the field or saves, the field shows the result and that result is what is saved.

What you can do with it:

- **Add several receipts into one ticket** — type `A+B` instead of the total.
- **Take something off** — a discount, coupon or refund: `A-B`.
- **Top up an existing ticket** — edit it, append `+B` (or `-B`) to the stored amount, save. The same ticket keeps its id; no second ticket is created.
- **Mix both** in one expression, up to 20 amounts.

---

## 2. Rules — decided

| Rule | Value |
| --- | --- |
| Where | Add-ticket and edit-ticket amount fields of **actual expenses** only (§3 lists what is out). |
| Operators | `+` and `-` between amounts. No `×`, `÷`, `%`, parentheses or spaces kept (spaces are removed as typed). |
| Each amount | The C9 format without the two-decimal requirement: `^\d{1,12}(\.\d{1,2})?$`. A whole number or one decimal digit is padded to two decimals. A single comma in an amount that has no dot becomes a dot as typed, applied to each amount on its own. |
| Leading sign | The first amount may start with `-`. |
| Size | At most **20** amounts in one expression. |
| Arithmetic | Each amount is parsed to **integer cents** from its digits (no `parseFloat`, no `Number` on the decimal string), summed as integers, formatted back with exactly two decimals (ADR-5). Results are exact to the cent. |
| Result | Must match the wire format `^-?\d{1,12}\.\d{2}$`. A result that does not fit is invalid. Zero and negative results are allowed, exactly as for a typed amount (§7.6). |
| When it is computed | On **blur** and on **submit** (Save button or Enter). While typing, a hint under the field shows the running result (`= result`) once the expression is complete. |
| After computing | The field holds only the result. Until the user changes it, the hint line under the field keeps showing the expression and its result (`expression = result`). That line must not disappear on blur: a layout shift between press and release makes the tap on Save / Add miss on phones. The expression itself is never stored. |
| Invalid expression | A trailing operator or trailing dot (incomplete), two operators in a row, a leading `+`, an amount with more than two decimals, or non-numeric text — the field is not replaced; the format hint shows (incomplete while typing, invalid after blur) and the form does not submit. |
| Server | Unchanged. The action still receives one amount string validated by `amountSchema` (`^-?\d{1,12}\.\d{2}$`). A request carrying an expression is rejected as `amountFormat`, as today. |
| Pass-to-actual tickets | Unchanged: saving a different amount on a converted ticket marks it edited after conversion and removes the undo, exactly as typing the new amount would (UC-10). |

### 2.1 Phone keypads

`inputMode="decimal"` keypads (iOS in particular) have **no `+` key and no `-` key**. Next to the existing ± button, the field gets a **+** and a **−** button (PO 2026-12-10: subtraction must be typeable on a phone):

- **+** / **−** append `+` / `-` after an amount. Right after another operator they replace it, so a mistaken tap is fixed with the other button. Nothing happens on an empty value, a lone `-` or a trailing dot. Focus and the keyboard stay on the field (same `onMouseDown` prevent-default as ±).
- **±**, when the value is an expression, flips the sign of the **last** amount (`A+B` ↔ `A-B`). With a single amount it keeps its current behavior (flip the whole value).

Desktop keyboards can type `+` and `-` directly.

---

## 3. Out of scope

- Expressions in any other amount field (incomes, reserved lines, one-off lines, templates, annuals, estimate check). The `AmountInput` gets an opt-in prop; only the two actual-expense fields turn it on. Extending it is a separate PO decision.
- Storing the expression, the individual amounts or a "made of N receipts" note. If the user wants that, they write it in observations.
- Multiplication, division, percentages, parentheses, memory, a calculator sheet.
- Splitting one ticket into several (the opposite operation).
- Locale-specific decimal commas beyond the existing per-amount comma-to-dot rule.

---

## 4. Pure helper contract

New pure functions in `src/components/amount-input-helpers.ts` (next to `classifyAmount`, shared by the component and the unit tests):

| Function | Contract |
| --- | --- |
| `isAmountExpression(value)` | `true` when the value contains an operator after its first character (a leading `-` alone is not an expression). |
| `evaluateAmountExpression(value)` | Returns `{ ok: true, amount }` (wire format) or `{ ok: false, reason: "incomplete" \| "invalid" \| "tooLarge" \| "tooManyTerms" }`. Integer cents only. `incomplete` = would become valid with more typing (trailing operator, trailing dot). |
| `sanitizeAmountInput(raw, { allowExpression })` | Extended: strips spaces; applies the existing comma-to-dot rule **per amount** when expressions are allowed. |
| `toggleAmountSign(value, { allowExpression })` | Extended: flips the last amount's operator when the value is an expression (§2.1). |
| `appendAmountOperator(value, operator = "+")` | Appends `+` or `-` after an amount; replaces a trailing operator; returns the value unchanged when it is empty, a lone `-` or ends with `.`. |
| `classifyAmount(value, required, { allowExpression })` | With `allowExpression`, a complete valid expression is `"ok"`, a partial one `"incomplete"`, anything else `"invalid"`. Without it, behavior is unchanged. |
| `resolveSubmittedAmount(value, { allowExpression })` | The amount a form submits: an expression is evaluated to its result; a single amount passes through for the server to validate. |

No helper ever converts an amount through floating point.

---

## 5. Layering

| Layer | Responsibility |
| --- | --- |
| `AmountInput` | New optional prop `allowExpression?: boolean` (default `false`). When on: renders the **+** and **−** buttons, shows the `= result` hint while the expression is complete, replaces the value with the result on blur. When off, the component behaves exactly as before. |
| `actuals-screen.tsx` | Passes `allowExpression` to the add and edit `AmountInput`. Both submit handlers call `resolveSubmittedAmount` on `draftAmount` before building the payload; on success they send (and set) the result; on failure they keep the form open and show the format hint. |
| Server action / service / repository | **No change.** |

---

## 6. i18n

| Key | Meaning (en / es copy in `src/i18n/messages/*.json`) |
| --- | --- |
| `amountInput.addTerm` | Label of the **+** button ("Sum another amount" / "Sumar otro importe"). Must not start with "Add", so it never matches the form's "Add" button by name. |
| `amountInput.subtractTerm` | Label of the **−** button ("Subtract an amount" / "Restar un importe"). |
| `amountInput.expressionResult` | Running result while typing: `= {amount}`. |
| `amountInput.expressionApplied` | Hint kept after blur: `{expression} = {amount}`. |
| `validation.amountExpressionFormat` | Format hint for expression fields: amounts joined by `+` / `-`, dot decimal, at most 20 amounts. |

`validation.amountExpressionFormat` replaces `validation.amountFormat` as the hint only on fields with `allowExpression`. `{amount}` is the plain dot-decimal result (the input format), not the locale-formatted currency.

---

## 7. Acceptance criteria / tests

Mapped PRD §15 scenarios: **#126 – #132**. Concrete values live in the test files.

### Unit (Vitest) — `tests/unit/amount-expression.test.ts`

1. `A+B` and longer additions give the exact sum; amounts without decimals or with one decimal are padded; results that would drift in floating point are exact to the cent (**#126**).
2. `A-B`, a negative first amount, and an expression whose result is zero (**#127**).
3. Comma decimals are fixed per amount; spaces are dropped (**#128**).
4. Trailing operator / trailing dot → `incomplete`; double operator, leading `+`, three decimals, text → `invalid` (**#129**).
5. A result past the largest amount is `tooLarge`; 21 amounts is `tooManyTerms`; 20 is accepted (**#129**).
6. `toggleAmountSign` flips the last operator of an expression and keeps single-amount behavior (**#131**).
7. `appendAmountOperator` appends `+` / `-`, replaces a trailing operator, and leaves empty, lone `-` and trailing-dot values unchanged (**#131**).
8. Without `allowExpression`, an expression is `invalid` and every existing amount-input test stays green (**#132**).

### E2E (Playwright) — `tests/e2e/actual-amount-expression.spec.ts`

9. Add a ticket typed as `A+B` → one ticket with the sum; the month summary moves by the sum; the running hint and the kept hint show (**#126**).
10. Submitting with Enter, without leaving the field, still sends the result (**#126**).
11. Edit an existing ticket by appending `+B` → the same row (same id) holds the new total (**#130**).
12. Subtraction typed on the keyboard works on add (`A-B`) and on edit (append `-B`) (**#127**).
13. An unfinished expression saves nothing and shows the format hint (**#129**).
14. Phone viewport: the **+**, **−** and **±** buttons build an expression without a keyboard, keep focus on the field, and the result is saved (**#131**).
15. The income amount field shows no **+** / **−** buttons (**#132**).
16. Spanish locale: the **+** / **−** button labels are translated.

### Quality

Typecheck + lint clean; i18n parity (`en` / `es`); no server-side change; existing amount-input, actuals and UC-10 tests stay green.

---

## Depends on

- **UC-08** (actual expenses add/edit), **UC-23** (row edit toggles — edit stays inline), and the C9 amount-input work (comma-to-dot, ± button, shipped in 0.20.1).
- **No schema change.**
