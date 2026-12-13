import { foldAccents } from "@/server/search/sanitize";

// ============================================================================
// Quick filter on the month's tickets (UC-37, PRD UC-38 / C36).
//
// Pure and browser-side: the Actuals tab filters the tickets the page already
// holds. A ticket shows when its name or notes contain the typed text (case
// and accents ignored) or, when the text is a number, when its amount —
// written without sign as `1234.56` — starts with that number (comma = dot).
// ============================================================================

export interface FilterableActual {
  name: string;
  observations: string | null;
  amountCents: number;
}

const NUMBER_QUERY = /^-?\d+(?:[.,]\d*)?$/;

function foldText(raw: string): string {
  return foldAccents(raw).trim().replace(/\s+/g, " ");
}

/** `2599` → `25.99`, `-500` → `5.00`: the unsigned amount as the filter compares it. */
function unsignedAmount(cents: number): string {
  const abs = Math.abs(cents);
  const whole = Math.floor(abs / 100);
  const frac = abs % 100;
  return `${whole}.${frac.toString().padStart(2, "0")}`;
}

/** The typed number as an unsigned amount prefix, or null when the query is not a number. */
function amountPrefix(query: string): string | null {
  const q = query.trim();
  if (!NUMBER_QUERY.test(q)) return null;
  return q.replace(/^-/, "").replace(",", ".");
}

export function matchesActualFilter(row: FilterableActual, query: string): boolean {
  const folded = foldText(query);
  if (folded.length === 0) return true;
  if (foldText(row.name).includes(folded)) return true;
  if (row.observations && foldText(row.observations).includes(folded)) return true;
  const prefix = amountPrefix(query);
  return prefix !== null && unsignedAmount(row.amountCents).startsWith(prefix);
}

export interface ActualFilterResult<T> {
  /** False for a blank query: every row is shown and no result line is needed. */
  active: boolean;
  rows: T[];
  /** Sum of the shown rows, integer cents (ADR-5). */
  totalCents: number;
}

export function filterActuals<T extends FilterableActual>(
  rows: readonly T[],
  query: string,
): ActualFilterResult<T> {
  const active = foldText(query).length > 0;
  const shown = active ? rows.filter((r) => matchesActualFilter(r, query)) : rows.slice();
  return {
    active,
    rows: shown,
    totalCents: shown.reduce((sum, r) => sum + r.amountCents, 0),
  };
}
