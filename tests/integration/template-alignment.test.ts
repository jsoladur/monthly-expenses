import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { createCategory } from "@/server/services/categories";
import { createTemplate, deactivateTemplate, deleteTemplate } from "@/server/services/templates";
import { createMonth } from "@/server/services/months";
import { addMonthOnlyLine } from "@/server/services/reserved-lines";
import { passToActual, undoPassToActual } from "@/server/services/pass-to-actual";
import {
  NothingToAlignError,
  TemplateInactiveError,
  TemplateNotFoundForAlignError,
  alignTemplate,
  getAlignmentOffer,
  getAlignmentOverview,
} from "@/server/services/template-alignment";
import { addMember, createSharedWorkspace } from "@/server/services/workspaces";
import { loadWorkspaceAccess } from "@/server/auth/workspace-access";
import { parseAllowlist } from "@/server/auth/allowlist";
import { WorkspaceForbiddenError, type WorkspaceAccess } from "@/lib/workspace-roles";
import { seedOwnerAccess } from "./_helpers/workspace";

// ============================================================================
// UC-34 align fixed expenses with months already created — integration
// (PRD §15 #114–#125, C34). "Today" is pinned to 2026-12-03 (UTC).
//
// Skipped (not failed) when Postgres is unreachable, like the other suites.
// ============================================================================

const reachable = await pingDatabase();
const suite = reachable ? describe : describe.skip;

const NOW = new Date("2026-12-03T10:00:00Z");

interface Ledger {
  access: WorkspaceAccess;
  streamingId: string;
  sportId: string;
  nov: string;
  dec: string;
  jan: string;
  feb: string;
}

async function seedLedger(sub: string, opts: { withGym?: boolean } = {}): Promise<Ledger> {
  const access = await seedOwnerAccess(sub);
  const streaming = await createCategory(access, { kind: "expense", name: "Streaming" });
  const sport = await createCategory(access, { kind: "expense", name: "Sport" });
  if (opts.withGym) {
    await createTemplate(access, { categoryId: sport.id, name: "Gym", amount: "40.00", kind: "committed" });
  }
  const nov = await createMonth(access, { year: 2026, month: 11 });
  const dec = await createMonth(access, { year: 2026, month: 12 });
  const jan = await createMonth(access, { year: 2027, month: 1 });
  const feb = await createMonth(access, { year: 2027, month: 2 });
  return {
    access,
    streamingId: streaming.id,
    sportId: sport.id,
    nov: nov.id,
    dec: dec.id,
    jan: jan.id,
    feb: feb.id,
  };
}

function hbo(l: Ledger, extra: Partial<Parameters<typeof createTemplate>[1]> = {}) {
  return createTemplate(l.access, {
    categoryId: l.streamingId,
    name: "HBO",
    amount: "15.99",
    kind: "committed",
    ...extra,
  });
}

suite("UC-34 align fixed expenses with created months", () => {
  beforeAll(async () => {
    await truncateAllTenantTables();
  });

  afterEach(async () => {
    await truncateAllTenantTables();
  });

  afterAll(async () => {
    await db.$client.end({ timeout: 1 });
  });

  it("#114 offers current and upcoming months and copies the fixed expense into the picked ones", async () => {
    const l = await seedLedger("uc34-offer");
    const tpl = await hbo(l);

    const offer = await getAlignmentOffer(l.access, tpl.id, NOW);
    expect(offer.map((m) => m.id)).toEqual([l.dec, l.jan, l.feb]);

    const result = await alignTemplate(l.access, { templateId: tpl.id, monthIds: offer.map((m) => m.id) }, NOW);
    expect(result.added).toHaveLength(3);
    expect(result.skipped).toBe(0);

    for (const monthId of [l.dec, l.jan, l.feb]) {
      expect(await linesOf(monthId)).toEqual([
        { name: "HBO", remaining_amount: "15.99", original_amount: "15.99", origin: "cloned", kind: "committed", template_id: tpl.id },
      ]);
    }
    expect(await linesOf(l.nov)).toEqual([]);
  });

  it("#115 nothing is added until the user aligns; then the offer is empty", async () => {
    const l = await seedLedger("uc34-not-now");
    const tpl = await hbo(l);
    expect(await linesOf(l.dec)).toEqual([]);
    const overview = await getAlignmentOverview(l.access, NOW);
    expect(overview.get(tpl.id)?.offered).toHaveLength(3);

    await alignTemplate(l.access, { templateId: tpl.id, monthIds: [l.dec, l.jan, l.feb] }, NOW);
    const after = await getAlignmentOverview(l.access, NOW);
    expect(after.get(tpl.id)?.offered).toEqual([]);
    expect(after.get(tpl.id)?.alreadyAdded.map((m) => m.id)).toEqual([l.dec, l.jan, l.feb]);
  });

  it("#116 respects the schedule and the last payment month", async () => {
    const l = await seedLedger("uc34-schedule");
    const scheduled = await hbo(l, { name: "Water", months: [1, 3] });
    const ending = await hbo(l, { name: "Loan", endMonth: { year: 2026, month: 12 } });

    expect((await getAlignmentOffer(l.access, scheduled.id, NOW)).map((m) => m.id)).toEqual([l.jan]);
    expect((await getAlignmentOffer(l.access, ending.id, NOW)).map((m) => m.id)).toEqual([l.dec]);

    // A month the fixed expense does not apply to is skipped server-side.
    const result = await alignTemplate(l.access, { templateId: scheduled.id, monthIds: [l.dec, l.jan] }, NOW);
    expect(result).toMatchObject({ skipped: 1 });
    expect(result.added.map((m) => m.id)).toEqual([l.jan]);
  });

  it("#117 a linked or same-name cloned line counts as present and is never duplicated", async () => {
    // Gym exists before the months, so each month has a cloned, linked copy.
    const l = await seedLedger("uc34-present", { withGym: true });
    const [gymRow] = await db.execute<{ id: string }>(sql`SELECT id FROM template WHERE name = 'Gym'`);
    // Simulate a pre-0010 row in January: drop its link and change case/spacing.
    await db.execute(sql`UPDATE month_fixed_line SET template_id = NULL, name = '  gym ' WHERE month_id = ${l.jan}`);

    const overview = await getAlignmentOverview(l.access, NOW);
    expect(overview.get(gymRow!.id)?.offered).toEqual([]);
    expect(overview.get(gymRow!.id)?.alreadyAdded.map((m) => m.id)).toEqual([l.dec, l.jan, l.feb]);

    await expect(
      alignTemplate(l.access, { templateId: gymRow!.id, monthIds: [l.dec, l.jan, l.feb] }, NOW),
    ).rejects.toBeInstanceOf(NothingToAlignError);
    expect(await countLines(l.jan)).toBe(1);
  });

  it("#118 a one-off line or a cloned line of another category or kind does not count", async () => {
    const l = await seedLedger("uc34-not-a-copy");
    await addMonthOnlyLine(l.access, { monthId: l.dec, categoryId: l.streamingId, name: "HBO", amount: "15.99", kind: "committed" });
    await db.execute(sql`
      INSERT INTO month_fixed_line (month_id, category_id, name, remaining_amount, original_amount, kind, origin)
      VALUES (${l.jan}, ${l.sportId}, 'HBO', '15.99', '15.99', 'committed', 'cloned'),
             (${l.feb}, ${l.streamingId}, 'HBO', '15.99', '15.99', 'estimated', 'cloned')
    `);
    const tpl = await hbo(l);
    expect((await getAlignmentOffer(l.access, tpl.id, NOW)).map((m) => m.id)).toEqual([l.dec, l.jan, l.feb]);
  });

  it("#119 concurrent aligns of the same month insert one line; past and foreign months are skipped", async () => {
    const l = await seedLedger("uc34-concurrent");
    const other = await seedLedger("uc34-concurrent-other");
    const tpl = await hbo(l);

    const results = await Promise.allSettled([
      alignTemplate(l.access, { templateId: tpl.id, monthIds: [l.dec] }, NOW),
      alignTemplate(l.access, { templateId: tpl.id, monthIds: [l.dec] }, NOW),
    ]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await countLines(l.dec)).toBe(1);

    const mixed = await alignTemplate(l.access, { templateId: tpl.id, monthIds: [l.nov, other.jan, l.jan] }, NOW);
    expect(mixed.added.map((m) => m.id)).toEqual([l.jan]);
    expect(mixed.skipped).toBe(2);
    expect(await countLines(l.nov)).toBe(0);
    expect(await countLines(other.jan)).toBe(0);
  });

  it("#120 deactivating removes the confirmed current/upcoming copies; past months keep theirs", async () => {
    const l = await seedLedger("uc34-deactivate", { withGym: true });
    const [gymRow] = await db.execute<{ id: string }>(sql`SELECT id FROM template WHERE name = 'Gym'`);
    const copies = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies;
    expect(copies.map((c) => c.monthId)).toEqual([l.dec, l.jan, l.feb]);

    const result = await deactivateTemplate(l.access, { id: gymRow!.id, removeLineIds: copies.map((c) => c.lineId), now: NOW });
    expect(result.active).toBe(false);
    expect(result.removedFrom.map((m) => m.id)).toEqual([l.dec, l.jan, l.feb]);
    expect(await countLines(l.nov)).toBe(1);
    for (const m of [l.dec, l.jan, l.feb]) expect(await countLines(m)).toBe(0);
  });

  it("#121 unchecked copies stay; zero checked deletes only the fixed expense and clears links", async () => {
    const l = await seedLedger("uc34-partial", { withGym: true });
    const [gymRow] = await db.execute<{ id: string }>(sql`SELECT id FROM template WHERE name = 'Gym'`);
    const copies = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies;
    const decCopy = copies.find((c) => c.monthId === l.dec)!;

    const partial = await deactivateTemplate(l.access, { id: gymRow!.id, removeLineIds: [decCopy.lineId], now: NOW });
    expect(partial.removedFrom.map((m) => m.id)).toEqual([l.dec]);
    expect(await countLines(l.jan)).toBe(1);
    expect(await countLines(l.feb)).toBe(1);

    const deleted = await deleteTemplate(l.access, { id: gymRow!.id, now: NOW });
    expect(deleted.removedFrom).toEqual([]);
    const [links] = await db.execute<{ linked: number; total: number }>(sql`
      SELECT count(template_id)::int AS linked, count(*)::int AS total FROM month_fixed_line
    `);
    // #124: the hard delete keeps the copies and clears their link.
    expect(links).toEqual({ linked: 0, total: 3 });
  });

  it("#122 a copy passed to actual is not listed and its ticket survives the removal", async () => {
    const l = await seedLedger("uc34-passed", { withGym: true });
    const [gymRow] = await db.execute<{ id: string }>(sql`SELECT id FROM template WHERE name = 'Gym'`);
    const before = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies;
    const decCopy = before.find((c) => c.monthId === l.dec)!;
    const ticket = await passToActual(l.access, { lineId: decCopy.lineId });

    const copies = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies;
    expect(copies.map((c) => c.monthId)).toEqual([l.jan, l.feb]);

    // A stale id for the passed line is ignored.
    const result = await deleteTemplate(l.access, {
      id: gymRow!.id,
      removeLineIds: [decCopy.lineId, ...copies.map((c) => c.lineId)],
      now: NOW,
    });
    expect(result.removedFrom.map((m) => m.id)).toEqual([l.jan, l.feb]);
    const [kept] = await db.execute<{ n: number }>(sql`SELECT count(*)::int AS n FROM month_actual_expense WHERE id = ${ticket.id}`);
    expect(kept?.n).toBe(1);
  });

  it("#123 Editor and Reader are forbidden; another workspace's ids are ignored", async () => {
    const allow = parseAllowlist("owner34@example.com, editor34@example.com, reader34@example.com");
    const ownerPriv = await seedOwnerAccess("uc34-owner", { email: "owner34@example.com" });
    const editorPriv = await seedOwnerAccess("uc34-editor", { email: "editor34@example.com" });
    const readerPriv = await seedOwnerAccess("uc34-reader", { email: "reader34@example.com" });
    const ws = await createSharedWorkspace(ownerPriv.userId, { name: "Home", currency: "EUR" });
    const owner = await loadWorkspaceAccess(ownerPriv.userId, ws.id);
    await addMember(owner, { email: "editor34@example.com", role: "editor" }, allow);
    await addMember(owner, { email: "reader34@example.com", role: "reader" }, allow);
    const editor = await loadWorkspaceAccess(editorPriv.userId, ws.id);
    const reader = await loadWorkspaceAccess(readerPriv.userId, ws.id);
    const cat = await createCategory(owner, { kind: "expense", name: "Streaming" });
    const dec = await createMonth(owner, { year: 2026, month: 12 });
    const tpl = await createTemplate(owner, { categoryId: cat.id, name: "HBO", amount: "15.99", kind: "committed" });

    for (const who of [editor, reader]) {
      await expect(alignTemplate(who, { templateId: tpl.id, monthIds: [dec.id] }, NOW)).rejects.toBeInstanceOf(WorkspaceForbiddenError);
      await expect(getAlignmentOverview(who, NOW)).rejects.toBeInstanceOf(WorkspaceForbiddenError);
    }

    // The editor's private ledger cannot reach the shared fixed expense or month.
    await expect(
      alignTemplate(editorPriv, { templateId: tpl.id, monthIds: [dec.id] }, NOW),
    ).rejects.toBeInstanceOf(TemplateNotFoundForAlignError);

    await alignTemplate(owner, { templateId: tpl.id, monthIds: [dec.id] }, NOW);
    const [line] = await db.execute<{ id: string }>(sql`SELECT id FROM month_fixed_line WHERE month_id = ${dec.id}`);
    const privCat = await createCategory(editorPriv, { kind: "expense", name: "Streaming" });
    const privTpl = await createTemplate(editorPriv, { categoryId: privCat.id, name: "HBO", amount: "15.99", kind: "committed" });
    const res = await deleteTemplate(editorPriv, { id: privTpl.id, removeLineIds: [line!.id], now: NOW });
    expect(res.removedFrom).toEqual([]);
    expect(await countLines(dec.id)).toBe(1);
  });

  it("#124 new clones carry the link; undo of pass-to-actual drops it but the name match still finds the line", async () => {
    const l = await seedLedger("uc34-link", { withGym: true });
    const [gymRow] = await db.execute<{ id: string }>(sql`SELECT id FROM template WHERE name = 'Gym'`);
    expect((await linesOf(l.dec))[0]?.template_id).toBe(gymRow!.id);

    const decLine = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies[0]!;
    const ticket = await passToActual(l.access, { lineId: decLine.lineId });
    await undoPassToActual(l.access, { actualId: ticket.id });
    expect((await linesOf(l.dec))[0]?.template_id).toBeNull();

    const copies = (await getAlignmentOverview(l.access, NOW)).get(gymRow!.id)!.copies;
    expect(copies.find((c) => c.monthId === l.dec)?.matchedBy).toBe("name");
  });

  it("#125 inactive fixed expenses cannot be aligned and a failed align writes nothing", async () => {
    const l = await seedLedger("uc34-atomic");
    const tpl = await hbo(l);
    await deactivateTemplate(l.access, { id: tpl.id });
    await expect(
      alignTemplate(l.access, { templateId: tpl.id, monthIds: [l.dec] }, NOW),
    ).rejects.toBeInstanceOf(TemplateInactiveError);
    expect(await getAlignmentOffer(l.access, tpl.id, NOW)).toEqual([]);

    const active = await hbo(l, { name: "Netflix" });
    // Simulate a failure mid-transaction: the second month id hits a bad uuid cast.
    await expect(
      alignTemplate(l.access, { templateId: active.id, monthIds: [l.dec, "not-a-uuid"] }, NOW),
    ).rejects.toThrow();
    expect(await countLines(l.dec)).toBe(0);
  });
});

async function linesOf(monthId: string) {
  return db.execute<{
    name: string;
    remaining_amount: string;
    original_amount: string;
    origin: string;
    kind: string;
    template_id: string | null;
  }>(sql`
    SELECT name, remaining_amount, original_amount, origin, kind, template_id
    FROM month_fixed_line WHERE month_id = ${monthId} ORDER BY name
  `).then((rows) => rows.map((r) => ({ ...r })));
}

async function countLines(monthId: string): Promise<number> {
  const [row] = await db.execute<{ n: number }>(
    sql`SELECT count(*)::int AS n FROM month_fixed_line WHERE month_id = ${monthId}`,
  );
  return row?.n ?? 0;
}

async function pingDatabase(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch (err) {
    process.stderr.write(
      `[integration] Postgres unreachable, skipping UC-34 suite: ${(err as Error).message}\n`,
    );
    return false;
  }
}

async function truncateAllTenantTables(): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE app_user CASCADE`);
}
