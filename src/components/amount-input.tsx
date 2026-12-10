"use client";

import { useId, useState, type ChangeEvent } from "react";
import { useTranslations } from "next-intl";
import { Button } from "@/components/ui/button";
import {
  appendSumOperator,
  classifyAmount,
  evaluateAmountSum,
  isAmountSum,
  normalizeAmount,
  sanitizeAmountInput,
  toggleAmountSign,
  type AmountValidity,
} from "@/components/amount-input-helpers";

// ============================================================================
// Amount input (UC-02, PRD C9, PRD §11, ADR-5, ARCH §8).
//
// The amount format is fixed: `^-?\d{1,12}\.\d{2}$`, dot decimal in BOTH
// locales. The locale only changes the display copy and the grouping
// separators elsewhere — never the input format. For phone keypads that
// only offer a comma, a single comma typed without a dot becomes the dot as
// the user types (`1,25` -> `1.25`), and the ± button flips the sign
// because iOS decimal keypads have no minus key (PRD C9 / §11).
//
// The component is fully controlled (`value` + `onChange`). Server actions
// receive the string and validate via `amountSchema` (Zod) so this client
// check is a UX hint, not the security boundary.
//
// `allowSum` (UC-35, PRD C35) — actual expenses only: the field also accepts
// amounts joined by `+` / `-` (`A+B`, `A-B`). A `= result` hint shows while the sum is
// complete, blur replaces the sum with its result, and `+` / `−` buttons append
// an operator (phone decimal keypads have no plus or minus key). After blur the hint
// line keeps showing the sum that produced the value (`A+B = result`). On a sum, ± flips the
// sign of the last amount. The form still submits one amount; callers run
// `resolveSubmittedAmount` before calling their action.
// ============================================================================

interface AmountInputProps {
  value: string;
  onChange: (next: string) => void;
  id?: string;
  name?: string;
  required?: boolean;
  disabled?: boolean;
  autoComplete?: string;
  placeholder?: string;
  ariaLabel?: string;
  inputClassName?: string;
  allowSum?: boolean;
}

export function AmountInput({
  value,
  onChange,
  id,
  name,
  required = false,
  disabled = false,
  autoComplete,
  placeholder = "1234.56",
  ariaLabel,
  inputClassName,
  allowSum = false,
}: AmountInputProps) {
  const t = useTranslations("validation");
  const tAmount = useTranslations("amountInput");
  const errorId = useId();
  const [touched, setTouched] = useState(false);
  const options = { allowSum };
  const validity: AmountValidity = classifyAmount(value, required, options);
  const sum = allowSum && isAmountSum(value) ? evaluateAmountSum(value) : null;
  // The sum that produced the current value. Its hint stays after blur so the
  // line under the field never disappears mid-tap (a layout shift would make
  // the tap on the submit button miss) and the user sees what was added up.
  const [appliedSum, setAppliedSum] = useState<{ expression: string; amount: string } | null>(
    null,
  );
  const shownSum = appliedSum && appliedSum.amount === value ? appliedSum : null;
  const showError = touched && validity === "invalid";
  const showHint = touched && validity === "incomplete";

  const handleChange = (event: ChangeEvent<HTMLInputElement>) => {
    onChange(sanitizeAmountInput(event.target.value, options));
  };

  const handleToggleSign = () => {
    onChange(toggleAmountSign(value, options));
  };

  const handleAppend = (operator: "+" | "-") => () => {
    onChange(appendSumOperator(value, operator));
  };

  return (
    <div className="flex flex-col gap-1">
      <div className="flex gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          id={id}
          autoComplete={autoComplete}
          name={name}
          value={value}
          disabled={disabled}
          required={required}
          placeholder={placeholder}
          aria-label={ariaLabel}
          aria-invalid={showError || undefined}
          aria-describedby={showError || showHint ? errorId : undefined}
          onChange={handleChange}
          onBlur={() => {
            setTouched(true);
            if (sum) {
              if (sum.ok) {
                setAppliedSum({ expression: value, amount: sum.amount });
                onChange(sum.amount);
              }
              return;
            }
            const normalized = normalizeAmount(value);
            if (normalized !== value) {
              onChange(normalized);
            }
          }}
          className={
            "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 h-9 w-full rounded-md border px-3 py-1 text-sm shadow-xs transition-colors focus-visible:ring-3 focus-visible:outline-none aria-invalid:border-destructive aria-invalid:ring-destructive/20 disabled:pointer-events-none disabled:opacity-50 " +
            (inputClassName ?? "")
          }
        />
        <Button
          type="button"
          variant="outline"
          size="icon"
          disabled={disabled}
          aria-label={tAmount("toggleSign")}
          title={tAmount("toggleSign")}
          // Keep focus (and the phone keyboard) on the field while tapping.
          onMouseDown={(event) => event.preventDefault()}
          onClick={handleToggleSign}
          className="shrink-0 cursor-pointer text-base"
        >
          ±
        </Button>
        {allowSum && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label={tAmount("addTerm")}
            title={tAmount("addTerm")}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleAppend("+")}
            className="shrink-0 cursor-pointer text-base"
          >
            +
          </Button>
        )}
        {allowSum && (
          <Button
            type="button"
            variant="outline"
            size="icon"
            disabled={disabled}
            aria-label={tAmount("subtractTerm")}
            title={tAmount("subtractTerm")}
            onMouseDown={(event) => event.preventDefault()}
            onClick={handleAppend("-")}
            className="shrink-0 cursor-pointer text-base"
          >
            −
          </Button>
        )}
      </div>
      {sum?.ok && !showError && (
        <p className="text-muted-foreground text-xs" aria-live="polite">
          {tAmount("sumResult", { amount: sum.amount })}
        </p>
      )}
      {!sum && shownSum && (
        <p className="text-muted-foreground text-xs">
          {tAmount("sumApplied", shownSum)}
        </p>
      )}
      {(showError || showHint) && (
        <p
          id={errorId}
          role={showError ? "alert" : undefined}
          className={
            showError
              ? "text-destructive text-xs"
              : "text-muted-foreground text-xs"
          }
        >
          {allowSum ? t("amountSumFormat") : t("amountFormat")}
        </p>
      )}
    </div>
  );
}
