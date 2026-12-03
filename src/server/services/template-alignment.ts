import "server-only";
import { db } from "@/server/db/client";
import type { MonthFixedLine, Template } from "@/server/db/schema";
import { listMonthsFromPeriod, lockMonth } from "@/server/repositories/month";
import {
  deleteMonthLines,
  insertMonthLine,
  listLinesForMonths,
} from "@/server/repositories/reserved-line";
import { findTemplateById, listTemplates } from "@/server/repositories/template";
import type { Tx } from "@/server/repositories/user";
import {
  alignmentPlan,
  currentCopies,
  currentPeriod,
  findCopy,
  groupLinesByMonth,
  isCurrentOrUpcoming,
  templateApplies,
  type AlignLine,
  type AlignMonth,
  type AlignTemplate,
  type CopyRef,
} from "@/lib/template-alignment";
import { authorize, type WorkspaceAccess } from "@/lib/workspace-roles";

// ============================================================================
// Align fixed expenses with months already created (UC-34, PRD C34).
//
// - `getAlignmentOverview`: for the Fixed expenses screen — per fixed expense,
//   the current/upcoming months that would take it, those that already have
//   it, and its current/upcoming copies (for deactivate / delete).
// - `alignTemplate`: copies one ACTIVE fixed expense into the picked months,
//   in ONE transaction. Each month is locked and re-checked; a month that no
//   longer qualifies is skipped, never an error.
// - `removeCurrentCopies`: used by deactivate / delete inside their
//   transaction; deletes only the ids that are still current/upcoming copies.
//
// Both writes need `manageTemplates` (Admin+, UC-31 §3). Past months are never
// read or written. Tickets are never touched. Months are never created.
// ============================================================================

export class TemplateNotFoundForAlignError extends Error {
  readonly code = "template_not_found" as const;
  constructor() {
    super("Template not found for this workspace");
    this.name = "TemplateNotFoundForAlignError";
  }
}

export class TemplateInactiveError extends Error {
  readonly code = "template_inactive" as const;
  constructor() {
    super("Only active fixed expenses can be added to months");
    this.name = "TemplateInactiveError";
  }
}

export class NothingToAlignError extends Error {
  readonly code = "nothing_to_align" as const;
  constructor() {
    super("None of the picked months can take this fixed expense");
    this.name = "NothingToAlignError";
  }
}

export interface TemplateAlignment {
  offered: AlignMonth[];
  alreadyAdded: AlignMonth[];
  copies: CopyRef[];
}

export function toAlignTemplate(row: Template): AlignTemplate {
  return {
    id: row.id,
    categoryId: row.categoryId,
    name: row.name,
    kind: row.kind,
    months: row.months ?? null,
    endYear: row.endYear,
    endMonth: row.endMonth,
  };
}

function toAlignLine(row: MonthFixedLine): AlignLine {
  return {
    id: row.id,
    monthId: row.monthId,
    categoryId: row.categoryId,
    name: row.name,
    kind: row.kind,
    origin: row.origin,
    templateId: row.templateId,
    remainingAmount: row.remainingAmount,
    originalAmount: row.originalAmount,
  };
}

async function loadUpcoming(
  workspaceId: string,
  now: Date,
  tx: Tx | typeof db,
): Promise<{ months: AlignMonth[]; linesByMonth: Map<string, AlignLine[]> }> {
  const months = await listMonthsFromPeriod(workspaceId, currentPeriod(now), tx);
  const lines = await listLinesForMonths(
    workspaceId,
    months.map((m) => m.id),
    tx,
  );
  return {
    months: months.map((m) => ({ id: m.id, year: m.year, month: m.month })),
    linesByMonth: groupLinesByMonth(lines.map(toAlignLine)),
  };
}

// ----------------------------------------------------------------------------
// Reads
// ----------------------------------------------------------------------------

/** Per fixed expense id: what to offer, what is already there, current copies. */
export async function getAlignmentOverview(
  access: WorkspaceAccess,
  now: Date = new Date(),
): Promise<Map<string, TemplateAlignment>> {
  const workspaceId = authorize(access, "manageTemplates");
  const [templates, upcoming] = await Promise.all([
    listTemplates(workspaceId, { includeInactive: true }),
    loadUpcoming(workspaceId, now, db),
  ]);
  const overview = new Map<string, TemplateAlignment>();
  for (const row of templates) {
    const t = toAlignTemplate(row);
    const plan = row.active
      ? alignmentPlan(t, upcoming.months, upcoming.linesByMonth, now)
      : { offered: [], alreadyAdded: [] };
    overview.set(row.id, {
      ...plan,
      copies: currentCopies(t, upcoming.months, upcoming.linesByMonth, now),
    });
  }
  return overview;
}

/** Months that would take one fixed expense right now (the after-create offer). */
export async function getAlignmentOffer(
  access: WorkspaceAccess,
  templateId: string,
  now: Date = new Date(),
): Promise<AlignMonth[]> {
  const workspaceId = authorize(access, "manageTemplates");
  const row = await findTemplateById(workspaceId, templateId);
  if (!row || !row.active) return [];
  const upcoming = await loadUpcoming(workspaceId, now, db);
  return alignmentPlan(toAlignTemplate(row), upcoming.months, upcoming.linesByMonth, now).offered;
}

// ----------------------------------------------------------------------------
// Mutations
// ----------------------------------------------------------------------------

export interface AlignResult {
  added: AlignMonth[];
  skipped: number;
}

export async function alignTemplate(
  access: WorkspaceAccess,
  input: { templateId: string; monthIds: readonly string[] },
  now: Date = new Date(),
): Promise<AlignResult> {
  const workspaceId = authorize(access, "manageTemplates");
  const monthIds = Array.from(new Set(input.monthIds));

  const result = await db.transaction(async (tx) => {
    const row = await findTemplateById(workspaceId, input.templateId, tx);
    if (!row) throw new TemplateNotFoundForAlignError();
    if (!row.active) throw new TemplateInactiveError();
    const t = toAlignTemplate(row);

    const added: AlignMonth[] = [];
    let skipped = 0;
    for (const monthId of monthIds) {
      // Lock the month so two concurrent aligns cannot both insert a copy.
      const m = await lockMonth(workspaceId, monthId, tx);
      if (!m || !isCurrentOrUpcoming(m, now) || !templateApplies(t, m)) {
        skipped += 1;
        continue;
      }
      const lines = (await listLinesForMonths(workspaceId, [m.id], tx)).map(toAlignLine);
      if (findCopy(t, lines)) {
        skipped += 1;
        continue;
      }
      // Exactly what month creation writes (UC-06), plus the link.
      await insertMonthLine(
        {
          monthId: m.id,
          categoryId: row.categoryId,
          name: row.name,
          observations: row.observations,
          remainingAmount: row.amount,
          originalAmount: row.amount,
          kind: row.kind,
          origin: "cloned",
          templateId: row.id,
        },
        tx,
      );
      added.push({ id: m.id, year: m.year, month: m.month });
    }
    return { added, skipped };
  });

  if (result.added.length === 0) throw new NothingToAlignError();
  return result;
}

/**
 * Deletes the requested lines that are STILL current/upcoming copies of the
 * fixed expense. Runs inside the caller's transaction, BEFORE the fixed
 * expense is deactivated or deleted. Ids that fail the check are ignored.
 */
export async function removeCurrentCopies(
  workspaceId: string,
  row: Template,
  lineIds: readonly string[],
  now: Date,
  tx: Tx,
): Promise<AlignMonth[]> {
  if (lineIds.length === 0) return [];
  const upcoming = await loadUpcoming(workspaceId, now, tx);
  const copies = currentCopies(toAlignTemplate(row), upcoming.months, upcoming.linesByMonth, now);
  const wanted = new Set(lineIds);
  const targets = copies.filter((c) => wanted.has(c.lineId));
  const deleted = new Set(
    await deleteMonthLines(
      workspaceId,
      targets.map((c) => c.lineId),
      tx,
    ),
  );
  return targets
    .filter((c) => deleted.has(c.lineId))
    .map((c) => ({ id: c.monthId, year: c.year, month: c.month }));
}
