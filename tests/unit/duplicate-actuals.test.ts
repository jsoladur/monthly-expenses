import { describe, expect, it } from "vitest";
import { findDuplicateGroups } from "@/lib/duplicate-actuals";

// UC-38 (PRD UC-39 / C37, scenarios #139–#143): possible duplicate tickets.

let seq = 0;
const t = (
  name: string,
  categoryId: string,
  amountCents: number,
  duplicateChecked = false,
) => ({ id: `t${++seq}`, name, categoryId, amountCents, duplicateChecked });

const ids = (groups: ReturnType<typeof findDuplicateGroups>) =>
  groups.map((g) => g.ids.slice().sort());

describe("findDuplicateGroups", () => {
  it("#139 same amount and same category form a group whatever the names", () => {
    const a = t("Mercadona", "food", 2599);
    const b = t("Super", "food", 2599);
    const groups = findDuplicateGroups([a, b]);
    expect(ids(groups)).toEqual([[a.id, b.id].sort()]);
    expect(groups[0]).toMatchObject({ amountCents: 2599, sameCategory: true, sameName: false });
  });

  it("#140 same amount and same folded name form a group whatever the categories", () => {
    const a = t("Frutería  López", "food", 1000);
    const b = t(" fruteria lópez", "home", 1000);
    const groups = findDuplicateGroups([a, b]);
    expect(ids(groups)).toEqual([[a.id, b.id].sort()]);
    expect(groups[0]).toMatchObject({ sameCategory: false, sameName: true });
  });

  it("reports both reasons when name and category match", () => {
    const groups = findDuplicateGroups([t("Kiabi", "c", 600), t("kiabi", "c", 600)]);
    expect(groups[0]).toMatchObject({ sameCategory: true, sameName: true });
  });

  it("#141 same amount alone is not a group; different amounts never are", () => {
    expect(findDuplicateGroups([t("A", "x", 500), t("B", "y", 500)])).toEqual([]);
    expect(findDuplicateGroups([t("A", "x", 500), t("A", "x", 501)])).toEqual([]);
    expect(findDuplicateGroups([t("A", "x", 500), t("A", "x", -500)])).toEqual([]);
  });

  it("#142 groups are transitive", () => {
    const a = t("Bar", "food", 150);
    const b = t("Café", "food", 150); // same category as a
    const c = t("cafe", "leisure", 150); // same name as b
    const d = t("Other", "home", 150); // matches nobody
    const groups = findDuplicateGroups([a, b, c, d]);
    expect(ids(groups)).toEqual([[a.id, b.id, c.id].sort()]);
  });

  it("#143 a group whose tickets are all checked is not flagged", () => {
    const a = t("A", "x", 700, true);
    const b = t("B", "x", 700, true);
    expect(findDuplicateGroups([a, b])).toEqual([]);
  });

  it("#143 a new unchecked ticket brings the checked group back", () => {
    const a = t("A", "x", 700, true);
    const b = t("B", "x", 700, true);
    const c = t("C", "x", 700, false);
    expect(ids(findDuplicateGroups([a, b, c]))).toEqual([[a.id, b.id, c.id].sort()]);
  });

  it("keeps the input order inside a group and orders groups by first ticket", () => {
    const a = t("Z", "x", 100);
    const b = t("Y", "y", 200);
    const c = t("Z", "q", 100);
    const d = t("W", "y", 200);
    const groups = findDuplicateGroups([a, b, c, d]);
    expect(groups.map((g) => g.ids)).toEqual([
      [a.id, c.id],
      [b.id, d.id],
    ]);
  });

  it("ignores tickets with an empty folded name for the name rule", () => {
    expect(findDuplicateGroups([t("  ", "x", 100), t("", "y", 100)])).toEqual([]);
  });
});
