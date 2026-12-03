import { foldAnnualName } from "@/lib/annual-match";
import { appliesToMonth } from "@/lib/template-schedule";
import { isCopiedInto, type EndMonth } from "@/lib/template-end";

// ============================================================================
// Align fixed expenses with months already created (UC-34, PRD C34).
//
// Pure helpers shared by the Fixed expenses RSC (what to offer) and the
// service (re-checks inside the transaction). Nothing here touches the DB.
//
// - "Eligible" month: already created, current calendar month (UTC, like the
//   past-month warning) or later.
// - "Copy" of fixed expense T in month M: the line linked to T
//   (`template_id`); only when M has no linked copy, an unlinked CLONED line
//   with T's category and kind and the same folded name (exact, not prefix).
// ============================================================================

export type Period = { year: number; month: number };

export interface AlignTemplate {
  id: string;
  categoryId: string;
  name: string;
  kind: "committed" | "estimated";
  months: readonly number[] | null;
  endYear: number | null;
  endMonth: number | null;
}

export interface AlignLine {
  id: string;
  monthId: string;
  categoryId: string;
  name: string;
  kind: "committed" | "estimated";
  origin: "cloned" | "month_only";
  templateId: string | null;
  remainingAmount: string;
  originalAmount: string;
}

export interface AlignMonth extends Period {
  id: string;
}

export type MatchedBy = "link" | "name";

export interface CopyRef extends Period {
  monthId: string;
  lineId: string;
  remainingAmount: string;
  originalAmount: string;
  matchedBy: MatchedBy;
}

export function periodIndex({ year, month }: Period): number {
  return year * 12 + (month - 1);
}

export function currentPeriod(now: Date): Period {
  return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 };
}

export function isCurrentOrUpcoming(period: Period, now: Date): boolean {
  return periodIndex(period) >= periodIndex(currentPeriod(now));
}

/** Does the fixed expense get copied into a month of this period (C23, C29)? */
export function templateApplies(template: AlignTemplate, period: Period): boolean {
  const end: EndMonth | null =
    template.endYear !== null && template.endMonth !== null
      ? { year: template.endYear, month: template.endMonth }
      : null;
  return appliesToMonth(template.months, period.month) && isCopiedInto(end, period);
}

/** The copy of `template` among the lines of ONE month, link first. */
export function findCopy(
  template: AlignTemplate,
  lines: readonly AlignLine[],
): { line: AlignLine; matchedBy: MatchedBy } | null {
  const linked = lines.find((line) => line.templateId === template.id);
  if (linked) return { line: linked, matchedBy: "link" };
  const folded = foldAnnualName(template.name);
  const byName = lines.find(
    (line) =>
      line.templateId === null &&
      line.origin === "cloned" &&
      line.categoryId === template.categoryId &&
      line.kind === template.kind &&
      foldAnnualName(line.name) === folded,
  );
  return byName ? { line: byName, matchedBy: "name" } : null;
}

function eligibleAscending(months: readonly AlignMonth[], now: Date): AlignMonth[] {
  return months
    .filter((m) => isCurrentOrUpcoming(m, now))
    .sort((a, b) => periodIndex(a) - periodIndex(b));
}

/** Months that would take the fixed expense, and those that already have it. */
export function alignmentPlan(
  template: AlignTemplate,
  months: readonly AlignMonth[],
  linesByMonth: ReadonlyMap<string, readonly AlignLine[]>,
  now: Date,
): { offered: AlignMonth[]; alreadyAdded: AlignMonth[] } {
  const offered: AlignMonth[] = [];
  const alreadyAdded: AlignMonth[] = [];
  for (const m of eligibleAscending(months, now)) {
    if (!templateApplies(template, m)) continue;
    if (findCopy(template, linesByMonth.get(m.id) ?? [])) alreadyAdded.push(m);
    else offered.push(m);
  }
  return { offered, alreadyAdded };
}

/** Current/upcoming copies of the fixed expense (for deactivate / delete). */
export function currentCopies(
  template: AlignTemplate,
  months: readonly AlignMonth[],
  linesByMonth: ReadonlyMap<string, readonly AlignLine[]>,
  now: Date,
): CopyRef[] {
  const copies: CopyRef[] = [];
  for (const m of eligibleAscending(months, now)) {
    const found = findCopy(template, linesByMonth.get(m.id) ?? []);
    if (!found) continue;
    copies.push({
      monthId: m.id,
      year: m.year,
      month: m.month,
      lineId: found.line.id,
      remainingAmount: found.line.remainingAmount,
      originalAmount: found.line.originalAmount,
      matchedBy: found.matchedBy,
    });
  }
  return copies;
}

export function groupLinesByMonth(lines: readonly AlignLine[]): Map<string, AlignLine[]> {
  const map = new Map<string, AlignLine[]>();
  for (const line of lines) {
    const list = map.get(line.monthId);
    if (list) list.push(line);
    else map.set(line.monthId, [line]);
  }
  return map;
}
