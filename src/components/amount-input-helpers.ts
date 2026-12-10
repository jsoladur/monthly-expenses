import { AMOUNT_PATTERN, formatCents } from "@/server/money";

// ============================================================================
// Amount input validation (UC-02, PRD C9, PRD §11).
//
// `1234.56` is the only accepted format — dot decimal in BOTH locales.
// Exported separately so the component, the tests, and (later) the Zod
// schema all share one source of truth.
//
// `classify` returns three states so the UI can give appropriate feedback:
//   - "ok"         — the value matches the wire regex exactly
//   - "incomplete" — the user is still typing (e.g. `1234.5`); do NOT shout
//                    an error until they leave the field
//   - "invalid"    — the value can never become valid (e.g. `1234,56`,
//                    `1234.567`, `abc`); show the localized error message
// ============================================================================

const AMOUNT_RE = new RegExp(`^${AMOUNT_PATTERN}$`);
const INTEGER_RE = /^-?\d{1,12}$/;
const PARTIAL_RE = /^-?\d{0,12}(\.\d{0,2})?$/;

export type AmountValidity = "ok" | "incomplete" | "invalid";

export interface AmountInputOptions {
  /** UC-35 / C35: accept amounts joined by `+` / `-` (actual expenses only). */
  allowExpression?: boolean;
}

export function classifyAmount(
  value: string,
  required: boolean,
  options: AmountInputOptions = {},
): AmountValidity {
  if (value === "") return required ? "incomplete" : "ok";
  if (options.allowExpression && isAmountExpression(value)) {
    const result = evaluateAmountExpression(value);
    if (result.ok) return "ok";
    return result.reason === "incomplete" ? "incomplete" : "invalid";
  }
  if (AMOUNT_RE.test(value)) return "ok";
  if (value.includes(",")) return "invalid";
  if (PARTIAL_RE.test(value)) return "incomplete";
  return "invalid";
}

export function normalizeAmount(value: string): string {
  if (value === "") return value;
  if (INTEGER_RE.test(value)) return `${value}.00`;
  if (/^-?\d{1,12}\.\d$/.test(value)) return `${value}0`;
  return value;
}

// Phone decimal keypads show the REGION's decimal key — a comma on a
// Spanish-region iPhone, which also has no dot key (PRD C9 / §11). A single
// comma typed while the value has no dot is the decimal point, so it becomes
// a dot as the user types. Anything with both separators or several commas
// is ambiguous and stays as typed, so the format hint shows instead of a
// silent guess about money. The wire format is unchanged.
export function sanitizeAmountInput(
  raw: string,
  options: AmountInputOptions = {},
): string {
  if (!options.allowExpression) return sanitizeSingleAmount(raw);
  // UC-35: spaces are dropped and the comma rule applies to each amount of
  // the expression on its own (each `A,BC` becomes `A.BC`).
  return raw
    .replace(/\s+/g, "")
    .split(/([+-])/)
    .map((part) => (part === "+" || part === "-" ? part : sanitizeSingleAmount(part)))
    .join("");
}

function sanitizeSingleAmount(raw: string): string {
  if (raw.includes(".")) return raw;
  const first = raw.indexOf(",");
  if (first === -1 || first !== raw.lastIndexOf(",")) return raw;
  return raw.replace(",", ".");
}

// iOS decimal keypads have no minus key, yet amounts may be negative
// (PRD C9). The ± button next to the field flips the sign with this.
// On an expression (UC-35) it flips the operator before the LAST amount instead, so a
// phone can subtract without a minus key: `A+B` -> `A-B`.
export function toggleAmountSign(
  value: string,
  options: AmountInputOptions = {},
): string {
  if (options.allowExpression && isAmountExpression(value)) {
    const index = Math.max(value.lastIndexOf("+"), value.lastIndexOf("-"));
    const flipped = value[index] === "+" ? "-" : "+";
    return `${value.slice(0, index)}${flipped}${value.slice(index + 1)}`;
  }
  return value.startsWith("-") ? value.slice(1) : `-${value}`;
}

// ============================================================================
// Amount expressions: sums and subtractions (UC-35, PRD C35 / UC-37).
//
// The actual-expense amount fields accept amounts joined by `+` / `-`; only the result is
// sent and stored (the server keeps accepting a single amount). Each amount
// is parsed to INTEGER CENTS from its digits and summed as integers — never
// through floating point (ADR-5, ARCH §8).
// ============================================================================

export const MAX_EXPRESSION_TERMS = 20;
const MAX_AMOUNT_CENTS = 99_999_999_999_999; // 999999999999.99
const TERM_RE = /^(\d{1,12})(?:\.(\d{1,2}))?$/;
const PARTIAL_TERM_RE = /^\d{0,12}(?:\.\d{0,2})?$/;

export type AmountExpressionResult =
  | { ok: true; amount: string }
  | { ok: false; reason: "incomplete" | "invalid" | "tooLarge" | "tooManyTerms" };

/** True when the value has an operator after its first character. */
export function isAmountExpression(value: string): boolean {
  return /[+-]/.test(value.slice(1));
}

export function evaluateAmountExpression(value: string): AmountExpressionResult {
  if (value === "" || value.startsWith("+")) {
    return { ok: false, reason: value === "" ? "incomplete" : "invalid" };
  }
  const negativeFirst = value.startsWith("-");
  const body = negativeFirst ? value.slice(1) : value;
  const parts = body.split(/([+-])/);
  const terms: string[] = [];
  const signs: number[] = [negativeFirst ? -1 : 1];
  parts.forEach((part, i) => {
    if (i % 2 === 0) terms.push(part);
    else signs.push(part === "-" ? -1 : 1);
  });

  let total = 0;
  for (let i = 0; i < terms.length; i++) {
    const term = terms[i]!;
    const last = i === terms.length - 1;
    const match = TERM_RE.exec(term);
    if (!match) {
      const stillTyping = last && PARTIAL_TERM_RE.test(term);
      return { ok: false, reason: stillTyping ? "incomplete" : "invalid" };
    }
    const cents = Number(match[1]) * 100 + Number((match[2] ?? "").padEnd(2, "0"));
    total += signs[i]! * cents;
  }
  if (terms.length > MAX_EXPRESSION_TERMS) return { ok: false, reason: "tooManyTerms" };
  if (Math.abs(total) > MAX_AMOUNT_CENTS) return { ok: false, reason: "tooLarge" };
  return { ok: true, amount: formatCents(total) };
}

/**
 * The `+` and `−` buttons (phone decimal keypads have neither key). Appends the
 * operator after an amount; right after another operator it replaces it (a
 * mistaken tap is fixed by tapping the other button). Nothing happens on an
 * empty value, a lone `-` or a trailing dot.
 */
export function appendAmountOperator(value: string, operator: "+" | "-" = "+"): string {
  if (value === "" || value === "-" || value.endsWith(".")) return value;
  if (/[+-]$/.test(value)) return `${value.slice(0, -1)}${operator}`;
  return `${value}${operator}`;
}

/**
 * The amount a form submits. An expression is evaluated to its result; a single amount
 * passes through untouched (the server validates it, as before UC-35).
 */
export function resolveSubmittedAmount(
  value: string,
  options: AmountInputOptions = {},
): { ok: true; amount: string } | { ok: false } {
  const trimmed = value.trim();
  if (!options.allowExpression || !isAmountExpression(trimmed)) return { ok: true, amount: trimmed };
  const result = evaluateAmountExpression(trimmed);
  return result.ok ? { ok: true, amount: result.amount } : { ok: false };
}
