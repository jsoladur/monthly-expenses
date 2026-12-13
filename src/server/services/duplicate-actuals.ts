import "server-only";
import { db } from "@/server/db/client";
import { parseAmount } from "@/server/money";
import { findMonthById, listMonthActuals } from "@/server/repositories/month";
import { markActualsDuplicateChecked } from "@/server/repositories/actual";
import type { Tx } from "@/server/repositories/user";
import { MonthNotFoundError } from "@/server/services/months";
import { findDuplicateGroups, type DuplicateGroup } from "@/lib/duplicate-actuals";
import { authorize, type WorkspaceAccess } from "@/lib/workspace-roles";

// ============================================================================
// Possible duplicate tickets (UC-38, PRD UC-39 / C37).
//
// The rule is pure (`src/lib/duplicate-actuals.ts`). This service owns the
// one write: "Not a duplicate" marks every ticket of a CURRENT group as
// checked. Editor+ (`reviewDuplicates`); the ids must be exactly one flagged
// group of the month, so a stale page or a forged id list marks nothing.
// ============================================================================

export class DuplicateGroupNotFoundError extends Error {
  readonly code = "duplicate_group_not_found" as const;
  constructor() {
    super("These tickets are not a possible-duplicate group of this month");
    this.name = "DuplicateGroupNotFoundError";
  }
}

export async function listDuplicateGroups(
  access: WorkspaceAccess,
  monthId: string,
  tx: Tx | typeof db = db,
): Promise<DuplicateGroup[]> {
  const workspaceId = authorize(access, "read");
  const actuals = await listMonthActuals(workspaceId, monthId, tx);
  return findDuplicateGroups(
    actuals.map((a) => ({
      id: a.id,
      name: a.name,
      categoryId: a.categoryId,
      amountCents: parseAmount(a.amount),
      duplicateChecked: a.duplicateChecked,
    })),
  );
}

export async function markNotDuplicate(
  access: WorkspaceAccess,
  input: { monthId: string; actualIds: readonly string[] },
): Promise<void> {
  const workspaceId = authorize(access, "reviewDuplicates");
  await db.transaction(async (tx) => {
    const found = await findMonthById(workspaceId, input.monthId, tx);
    if (!found) throw new MonthNotFoundError();
    const wanted = [...new Set(input.actualIds)].sort();
    const groups = await listDuplicateGroups(access, input.monthId, tx);
    const match = groups.find((g) => {
      const ids = [...g.ids].sort();
      return ids.length === wanted.length && ids.every((id, i) => id === wanted[i]);
    });
    if (!match) throw new DuplicateGroupNotFoundError();
    await markActualsDuplicateChecked(workspaceId, input.monthId, match.ids, tx);
  });
}
