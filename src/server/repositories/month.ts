import "server-only";
import { and, desc, eq, gt, inArray, or, sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import {
  month,
  monthActualExpense,
  monthFixedLine,
  monthIncome,
  type Month,
  type MonthActualExpense,
  type MonthFixedLine,
  type MonthIncome,
  type NewMonth,
  type NewMonthFixedLine,
} from "@/server/db/schema";
import type { Tx } from "@/server/repositories/user";

// ============================================================================
// Month repository (UC-06, PRD §6.3 / §7.8, ARCH §4 / §5).
//
// The single entry point for SQL on the month-scoped money rows. Every
// function takes `workspaceId` as its FIRST argument and applies it in every WHERE
// clause (PRD §5.1, ARCH §5 rule 1). Money columns live as `numeric(14,2)`
// strings end-to-end (ADR-5, ARCH §8) — this repository NEVER converts them.
//
// `Tx` is the Drizzle transaction handle so the service layer can compose
// insert + clone inside one transaction (ARCH §5 rule: services own
// transactions). The same `Tx` type is used by every other repo so callers
// don't have to think about which repo is in-transaction vs not.
// ============================================================================

export async function findMonthByPeriod(
  workspaceId: string,
  year: number,
  monthValue: number,
  tx: Tx | typeof db = db,
): Promise<Month | null> {
  const rows = await tx
    .select()
    .from(month)
    .where(
      and(
        eq(month.workspaceId, workspaceId),
        eq(month.year, year),
        eq(month.month, monthValue),
      ),
    )
    .limit(1);
  return rows[0] ?? null;
}

export async function findMonthById(
  workspaceId: string,
  id: string,
  tx: Tx | typeof db = db,
): Promise<Month | null> {
  const rows = await tx
    .select()
    .from(month)
    .where(and(eq(month.workspaceId, workspaceId), eq(month.id, id)))
    .limit(1);
  return rows[0] ?? null;
}

export async function insertMonth(
  row: NewMonth,
  tx: Tx | typeof db = db,
): Promise<Month> {
  const [created] = await tx.insert(month).values(row).returning();
  if (!created) {
    throw new Error("insertMonth returned no rows");
  }
  return created;
}

// UC-27: hard delete of the month row; `month_income`, `month_fixed_line` and
// `month_actual_expense` go by `ON DELETE CASCADE` (migration 0000). Returns
// the deleted period, or `null` when the id is not owned by this tenant.
export async function deleteMonth(
  workspaceId: string,
  monthId: string,
  tx: Tx | typeof db = db,
): Promise<{ year: number; month: number } | null> {
  const rows = await tx
    .delete(month)
    .where(and(eq(month.workspaceId, workspaceId), eq(month.id, monthId)))
    .returning({ year: month.year, month: month.month });
  return rows[0] ?? null;
}

export async function listMonths(
  workspaceId: string,
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  return tx
    .select()
    .from(month)
    .where(eq(month.workspaceId, workspaceId))
    .orderBy(desc(month.year), desc(month.month));
}

export async function listMonthYears(
  workspaceId: string,
  tx: Tx | typeof db = db,
): Promise<number[]> {
  const rows = await tx
    .select({ year: month.year })
    .from(month)
    .where(eq(month.workspaceId, workspaceId))
    .groupBy(month.year)
    .orderBy(desc(month.year));
  return rows.map((r) => r.year);
}

export async function listMonthsByYear(
  workspaceId: string,
  year: number,
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  return tx
    .select()
    .from(month)
    .where(and(eq(month.workspaceId, workspaceId), eq(month.year, year)))
    .orderBy(desc(month.month));
}

export async function listMonthsByYears(
  workspaceId: string,
  years: readonly number[],
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  if (years.length === 0) return [];
  return tx
    .select()
    .from(month)
    .where(and(eq(month.workspaceId, workspaceId), inArray(month.year, [...years])))
    .orderBy(desc(month.year), desc(month.month));
}

export async function listMonthsByPeriods(
  workspaceId: string,
  periods: ReadonlyArray<{ year: number; month: number }>,
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  if (periods.length === 0) return [];
  const periodMatch = or(
    ...periods.map((period) =>
      and(eq(month.year, period.year), eq(month.month, period.month)),
    ),
  );
  if (!periodMatch) return [];
  return tx
    .select()
    .from(month)
    .where(and(eq(month.workspaceId, workspaceId), periodMatch))
    .orderBy(desc(month.year), desc(month.month));
}

export async function listUpcomingMonthsInYear(
  workspaceId: string,
  year: number,
  afterMonth: number,
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  return tx
    .select()
    .from(month)
    .where(
      and(
        eq(month.workspaceId, workspaceId),
        eq(month.year, year),
        gt(month.month, afterMonth),
      ),
    )
    .orderBy(month.month);
}

export async function insertClonedLines(
  rows: NewMonthFixedLine[],
  tx: Tx | typeof db = db,
): Promise<MonthFixedLine[]> {
  if (rows.length === 0) return [];
  const inserted = await tx.insert(monthFixedLine).values(rows).returning();
  return inserted;
}

// The three month-row reads join `month` and filter `month.workspace_id`, so a
// month id of another workspace yields nothing (PRD §5.1, ARCH §5 rule 1).
const inMonthOf = (workspaceId: string, monthId: string) =>
  sql`IN (SELECT id FROM ${month} WHERE id = ${monthId} AND workspace_id = ${workspaceId})`;

export async function listMonthFixedLines(
  workspaceId: string,
  monthId: string,
  tx: Tx | typeof db = db,
): Promise<MonthFixedLine[]> {
  return tx
    .select()
    .from(monthFixedLine)
    .where(sql`${monthFixedLine.monthId} ${inMonthOf(workspaceId, monthId)}`)
    .orderBy(monthFixedLine.kind, monthFixedLine.createdAt);
}

export async function listMonthIncomes(
  workspaceId: string,
  monthId: string,
  tx: Tx | typeof db = db,
): Promise<MonthIncome[]> {
  return tx
    .select()
    .from(monthIncome)
    .where(sql`${monthIncome.monthId} ${inMonthOf(workspaceId, monthId)}`)
    .orderBy(monthIncome.createdAt);
}

export async function listMonthActuals(
  workspaceId: string,
  monthId: string,
  tx: Tx | typeof db = db,
): Promise<MonthActualExpense[]> {
  return tx
    .select()
    .from(monthActualExpense)
    .where(sql`${monthActualExpense.monthId} ${inMonthOf(workspaceId, monthId)}`)
    .orderBy(monthActualExpense.createdAt);
}

// ----------------------------------------------------------------------------
// UC-34 — months already created from a period on (current or upcoming).
// ----------------------------------------------------------------------------

/** Months of the workspace whose period is `from` or later, ascending. */
export async function listMonthsFromPeriod(
  workspaceId: string,
  from: { year: number; month: number },
  tx: Tx | typeof db = db,
): Promise<Month[]> {
  const fromIndex = from.year * 12 + (from.month - 1);
  return tx
    .select()
    .from(month)
    .where(
      and(
        eq(month.workspaceId, workspaceId),
        sql`${month.year} * 12 + (${month.month} - 1) >= ${fromIndex}`,
      ),
    )
    .orderBy(month.year, month.month);
}

/** `SELECT … FOR UPDATE` on one month of the workspace (null when not found). */
export async function lockMonth(
  workspaceId: string,
  monthId: string,
  tx: Tx,
): Promise<Month | null> {
  const rows = await tx
    .select()
    .from(month)
    .where(and(eq(month.workspaceId, workspaceId), eq(month.id, monthId)))
    .for("update");
  return rows[0] ?? null;
}
