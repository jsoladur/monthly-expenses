import { AMOUNT_PATTERN } from "@/server/money";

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

export function classifyAmount(value: string, required: boolean): AmountValidity {
  if (value === "") return required ? "incomplete" : "ok";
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
export function sanitizeAmountInput(raw: string): string {
  if (raw.includes(".")) return raw;
  const first = raw.indexOf(",");
  if (first === -1 || first !== raw.lastIndexOf(",")) return raw;
  return raw.replace(",", ".");
}

// iOS decimal keypads have no minus key, yet amounts may be negative
// (PRD C9). The ± button next to the field flips the sign with this.
export function toggleAmountSign(value: string): string {
  return value.startsWith("-") ? value.slice(1) : `-${value}`;
}
