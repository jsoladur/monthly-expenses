import { describe, expect, it } from "vitest";
import {
  alignmentPlan,
  currentCopies,
  findCopy,
  groupLinesByMonth,
  isCurrentOrUpcoming,
  templateApplies,
  type AlignLine,
  type AlignMonth,
  type AlignTemplate,
} from "@/lib/template-alignment";

// UC-34 (PRD C34, §15 #114–#118, #120) — pure alignment rules.

const STREAMING = "cat-streaming";
const SPORT = "cat-sport";
const DEC_3_2026 = new Date("2026-12-03T10:00:00Z");

const hbo: AlignTemplate = {
  id: "tpl-hbo",
  categoryId: STREAMING,
  name: "HBO",
  kind: "committed",
  months: null,
  endYear: null,
  endMonth: null,
};

const nov: AlignMonth = { id: "m-nov", year: 2026, month: 11 };
const dec: AlignMonth = { id: "m-dec", year: 2026, month: 12 };
const jan: AlignMonth = { id: "m-jan", year: 2027, month: 1 };
const feb: AlignMonth = { id: "m-feb", year: 2027, month: 2 };
const months = [feb, nov, jan, dec];

let seq = 0;
function line(monthId: string, patch: Partial<AlignLine> = {}): AlignLine {
  seq += 1;
  return {
    id: `line-${seq}`,
    monthId,
    categoryId: STREAMING,
    name: "HBO",
    kind: "committed",
    origin: "cloned",
    templateId: null,
    remainingAmount: "15.99",
    originalAmount: "15.99",
    ...patch,
  };
}

describe("isCurrentOrUpcoming (UTC)", () => {
  it("counts the current month and later, not earlier", () => {
    expect(isCurrentOrUpcoming(dec, DEC_3_2026)).toBe(true);
    expect(isCurrentOrUpcoming(jan, DEC_3_2026)).toBe(true);
    expect(isCurrentOrUpcoming(nov, DEC_3_2026)).toBe(false);
  });

  it("uses UTC across the year boundary", () => {
    // 23:30 on 31 Dec in UTC-1 is already 1 Jan in UTC.
    const newYearUtc = new Date("2027-01-01T00:30:00Z");
    expect(isCurrentOrUpcoming(dec, newYearUtc)).toBe(false);
    expect(isCurrentOrUpcoming(jan, newYearUtc)).toBe(true);
  });
});

describe("templateApplies", () => {
  it("respects the schedule and the last payment month (#116)", () => {
    expect(templateApplies({ ...hbo, months: [1, 3] }, jan)).toBe(true);
    expect(templateApplies({ ...hbo, months: [1, 3] }, feb)).toBe(false);
    const endsDec = { ...hbo, endYear: 2026, endMonth: 12 };
    expect(templateApplies(endsDec, dec)).toBe(true);
    expect(templateApplies(endsDec, jan)).toBe(false);
  });
});

describe("findCopy", () => {
  it("prefers the linked line over a name match", () => {
    const byName = line("m-dec");
    const linked = line("m-dec", { templateId: hbo.id, name: "Renamed" });
    expect(findCopy(hbo, [byName, linked])).toEqual({ line: linked, matchedBy: "link" });
  });

  it("falls back to an exact folded name (#117)", () => {
    const found = findCopy(hbo, [line("m-dec", { name: "  hbó  " })]);
    expect(found?.matchedBy).toBe("name");
    expect(findCopy(hbo, [line("m-dec", { name: "HBO Max" })])).toBeNull();
  });

  it("ignores one-offs, other categories, other kinds and lines linked elsewhere (#118)", () => {
    expect(findCopy(hbo, [line("m-dec", { origin: "month_only" })])).toBeNull();
    expect(findCopy(hbo, [line("m-dec", { categoryId: SPORT })])).toBeNull();
    expect(findCopy(hbo, [line("m-dec", { kind: "estimated" })])).toBeNull();
    expect(findCopy(hbo, [line("m-dec", { templateId: "tpl-other" })])).toBeNull();
  });
});

describe("alignmentPlan", () => {
  it("#114 offers current and upcoming months only, ascending", () => {
    const plan = alignmentPlan(hbo, months, new Map(), DEC_3_2026);
    expect(plan.offered.map((m) => m.id)).toEqual(["m-dec", "m-jan", "m-feb"]);
    expect(plan.alreadyAdded).toEqual([]);
  });

  it("#117 splits months that already hold the copy", () => {
    const lines = groupLinesByMonth([
      line("m-dec", { templateId: hbo.id }),
      line("m-jan", { name: "hbo" }),
    ]);
    const plan = alignmentPlan(hbo, months, lines, DEC_3_2026);
    expect(plan.offered.map((m) => m.id)).toEqual(["m-feb"]);
    expect(plan.alreadyAdded.map((m) => m.id)).toEqual(["m-dec", "m-jan"]);
  });

  it("#116 skips months the fixed expense does not apply to", () => {
    const plan = alignmentPlan({ ...hbo, months: [1, 3] }, months, new Map(), DEC_3_2026);
    expect(plan.offered.map((m) => m.id)).toEqual(["m-jan"]);
  });
});

describe("currentCopies (#120)", () => {
  it("lists current and upcoming copies with how they matched; past months stay out", () => {
    const edited = line("m-jan", { templateId: hbo.id, remainingAmount: "10.00" });
    const lines = groupLinesByMonth([
      line("m-nov", { templateId: hbo.id }),
      line("m-dec"),
      edited,
      line("m-feb", { origin: "month_only" }),
    ]);
    const copies = currentCopies(hbo, months, lines, DEC_3_2026);
    expect(copies.map((c) => [c.monthId, c.matchedBy])).toEqual([
      ["m-dec", "name"],
      ["m-jan", "link"],
    ]);
    expect(copies[1]).toMatchObject({ lineId: edited.id, remainingAmount: "10.00", originalAmount: "15.99" });
  });

  it("lists copies whatever the schedule says", () => {
    const lines = groupLinesByMonth([line("m-feb", { templateId: hbo.id })]);
    const copies = currentCopies({ ...hbo, months: [1] }, months, lines, DEC_3_2026);
    expect(copies.map((c) => c.monthId)).toEqual(["m-feb"]);
  });
});
