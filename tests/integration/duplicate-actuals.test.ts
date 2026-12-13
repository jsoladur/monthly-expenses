import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import { sql } from "drizzle-orm";
import { db } from "@/server/db/client";
import { createCategory } from "@/server/services/categories";
import { createMonth } from "@/server/services/months";
import { addActual, editActual } from "@/server/services/actuals";
import { moveActualToMonth } from "@/server/services/move-actual";
import {
  DuplicateGroupNotFoundError,
  listDuplicateGroups,
  markNotDuplicate,
} from "@/server/services/duplicate-actuals";
import { WorkspaceForbiddenError, type WorkspaceAccess } from "@/lib/workspace-roles";
import { seedOwnerAccess } from "./_helpers/workspace";

// ============================================================================
// UC-38 possible duplicate tickets (PRD UC-39 / C37, §15 #143, #144, #146, #147).
// The grouping rule itself (#139–#142) is unit-tested in
// tests/unit/duplicate-actuals.test.ts.
// ============================================================================

const reachable = await pingDatabase();
const suite = reachable ? describe : describe.skip;

suite("UC-38 possible duplicate tickets", () => {
  beforeAll(async () => {
    await truncateAllTenantTables();
  });

  afterEach(async () => {
    await truncateAllTenantTables();
  });

  afterAll(async () => {
    await db.$client.end({ timeout: 1 });
  });

  async function setup(sub: string) {
    const access = await seedOwnerAccess(sub);
    const food = await createCategory(access, { kind: "expense", name: "Food" });
    const home = await createCategory(access, { kind: "expense", name: "Home" });
    const dec = await createMonth(access, { year: 2026, month: 12 });
    const add = (name: string, categoryId: string, amount: string, monthId = dec.id) =>
      addActual(access, { monthId, categoryId, name, amount });
    return { access, food, home, dec, add };
  }

  it("Not a duplicate hides the group; a new matching ticket shows it again (#143)", async () => {
    const { access, food, dec, add } = await setup("uc38-mark");
    const a = await add("Mercadona", food.id, "25.99");
    const b = await add("Super", food.id, "25.99");
    expect((await listDuplicateGroups(access, dec.id)).map((g) => g.ids)).toEqual([[a.id, b.id]]);

    await markNotDuplicate(access, { monthId: dec.id, actualIds: [b.id, a.id] });
    expect(await listDuplicateGroups(access, dec.id)).toEqual([]);

    const c = await add("Mercadona", food.id, "25.99");
    expect((await listDuplicateGroups(access, dec.id)).map((g) => g.ids)).toEqual([
      [a.id, b.id, c.id],
    ]);
  });

  it("refuses ids that are not exactly one current group", async () => {
    const { access, food, dec, add } = await setup("uc38-stale");
    const a = await add("A", food.id, "10.00");
    const b = await add("B", food.id, "10.00");
    const other = await add("C", food.id, "11.00");
    await expect(
      markNotDuplicate(access, { monthId: dec.id, actualIds: [a.id, other.id] }),
    ).rejects.toBeInstanceOf(DuplicateGroupNotFoundError);
    await expect(
      markNotDuplicate(access, { monthId: dec.id, actualIds: [a.id] }),
    ).rejects.toBeInstanceOf(DuplicateGroupNotFoundError);
    expect((await listDuplicateGroups(access, dec.id)).map((g) => g.ids)).toEqual([[a.id, b.id]]);
  });

  it("a notes-only edit keeps the mark; amount, category or name changes clear it (#144)", async () => {
    const { access, food, home, dec, add } = await setup("uc38-edit");
    const a = await add("Kiabi", food.id, "6.00");
    const b = await add("Kiabi", food.id, "6.00");
    const mark = () => markNotDuplicate(access, { monthId: dec.id, actualIds: [a.id, b.id] });
    const edit = (patch: Partial<{ name: string; categoryId: string; amount: string; observations: string }>) =>
      editActual(access, {
        id: a.id,
        name: patch.name ?? "Kiabi",
        categoryId: patch.categoryId ?? food.id,
        amount: patch.amount ?? "6.00",
        observations: patch.observations ?? null,
      });

    await mark();
    await edit({ observations: "Calcetines" });
    expect(await listDuplicateGroups(access, dec.id)).toEqual([]);

    // Category change: still the same name, so still a group, and unchecked.
    await edit({ categoryId: home.id });
    expect(await listDuplicateGroups(access, dec.id)).toHaveLength(1);
    await mark();
    // Back to the old values is a change too.
    await edit({ categoryId: food.id, name: "Kiabi " });
    expect(await listDuplicateGroups(access, dec.id)).toHaveLength(1);
    await edit({ name: "Kiabi" });
    await mark();
    // Amount change then back.
    await edit({ amount: "7.00" });
    expect(await listDuplicateGroups(access, dec.id)).toEqual([]);
    await edit({ amount: "6.00" });
    expect(await listDuplicateGroups(access, dec.id)).toHaveLength(1);
  });

  it("moving a checked ticket clears its mark (#144)", async () => {
    const { access, food, dec, add } = await setup("uc38-move");
    const nov = await createMonth(access, { year: 2026, month: 11 });
    const a = await add("Bar", food.id, "1.50");
    const b = await add("Bar", food.id, "1.50");
    const n1 = await add("Bar", food.id, "1.50", nov.id);
    await markNotDuplicate(access, { monthId: dec.id, actualIds: [a.id, b.id] });
    await moveActualToMonth(access, { actualId: b.id, targetMonthId: nov.id });
    expect(await listDuplicateGroups(access, dec.id)).toEqual([]);
    expect((await listDuplicateGroups(access, nov.id)).map((g) => g.ids.slice().sort())).toEqual([
      [b.id, n1.id].sort(),
    ]);
  });

  it("a Reader cannot mark; an Editor can (#146)", async () => {
    const { access, food, dec, add } = await setup("uc38-roles");
    const a = await add("A", food.id, "3.00");
    const b = await add("B", food.id, "3.00");
    const reader: WorkspaceAccess = { ...access, role: "reader" };
    await expect(
      markNotDuplicate(reader, { monthId: dec.id, actualIds: [a.id, b.id] }),
    ).rejects.toBeInstanceOf(WorkspaceForbiddenError);
    expect(await listDuplicateGroups(reader, dec.id)).toHaveLength(1);
    const editor: WorkspaceAccess = { ...access, role: "editor" };
    await markNotDuplicate(editor, { monthId: dec.id, actualIds: [a.id, b.id] });
    expect(await listDuplicateGroups(access, dec.id)).toEqual([]);
  });

  it("ids of another workspace mark nothing (#147)", async () => {
    const one = await setup("uc38-tenant-a");
    const two = await setup("uc38-tenant-b");
    const a = await one.add("A", one.food.id, "4.00");
    const b = await one.add("B", one.food.id, "4.00");
    await expect(
      markNotDuplicate(two.access, { monthId: one.dec.id, actualIds: [a.id, b.id] }),
    ).rejects.toThrow();
    await expect(
      markNotDuplicate(two.access, { monthId: two.dec.id, actualIds: [a.id, b.id] }),
    ).rejects.toBeInstanceOf(DuplicateGroupNotFoundError);
    expect(await listDuplicateGroups(one.access, one.dec.id)).toHaveLength(1);
  });
});

async function pingDatabase(): Promise<boolean> {
  try {
    await db.execute(sql`SELECT 1`);
    return true;
  } catch (err) {
    process.stderr.write(
      `[integration] Postgres unreachable, skipping UC-38 suite: ${(err as Error).message}\n`,
    );
    return false;
  }
}

async function truncateAllTenantTables(): Promise<void> {
  await db.execute(sql`TRUNCATE TABLE app_user CASCADE`);
}
