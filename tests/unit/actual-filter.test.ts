import { describe, expect, it } from "vitest";
import { filterActuals, matchesActualFilter } from "@/lib/actual-filter";

// UC-37 (PRD UC-38 / C36, scenarios #133–#137): the quick filter on the
// month's ticket list.

const row = (name: string, amountCents: number, observations: string | null = null) => ({
  name,
  observations,
  amountCents,
});

describe("matchesActualFilter — text (#133, #134)", () => {
  it("matches part of the name, ignoring case and accents", () => {
    expect(matchesActualFilter(row("Regaló cumpleaños", 1000), "regalo")).toBe(true);
    expect(matchesActualFilter(row("Regaló cumpleaños", 1000), "CUMPLE")).toBe(true);
    expect(matchesActualFilter(row("Mercadona", 1000), "regalo")).toBe(false);
  });

  it("matches the notes", () => {
    expect(matchesActualFilter(row("Kiabi", 600, "Calcetines niños"), "calcetines")).toBe(true);
    expect(matchesActualFilter(row("Kiabi", 600, null), "calcetines")).toBe(false);
  });

  it("trims and collapses spaces in the query", () => {
    expect(matchesActualFilter(row("Sfera - Abrigo", 2599), "  sfera   -  ")).toBe(true);
  });
});

describe("matchesActualFilter — amount (#135)", () => {
  it("matches amounts that start with the typed number", () => {
    expect(matchesActualFilter(row("A", 2599), "25")).toBe(true);
    expect(matchesActualFilter(row("B", 25000), "25")).toBe(true);
    expect(matchesActualFilter(row("C", 12500), "25")).toBe(false);
  });

  it("treats a comma as the decimal dot", () => {
    expect(matchesActualFilter(row("A", 2599), "25,9")).toBe(true);
    expect(matchesActualFilter(row("A", 2599), "25.9")).toBe(true);
    expect(matchesActualFilter(row("A", 2509), "25,9")).toBe(false);
  });

  it("ignores the sign on both sides", () => {
    expect(matchesActualFilter(row("Refund", -2599), "25.99")).toBe(true);
    expect(matchesActualFilter(row("A", 2599), "-25")).toBe(true);
  });

  it("matches the full amount with two decimals", () => {
    expect(matchesActualFilter(row("A", 6000), "60.00")).toBe(true);
    expect(matchesActualFilter(row("A", 6000), "60.01")).toBe(false);
  });

  it("matches a name containing the digits even when the amount does not", () => {
    expect(matchesActualFilter(row("Partido 16.15", 26000), "16")).toBe(true);
  });
});

describe("filterActuals (#136, #137)", () => {
  const rows = [row("Mercadona", 9240), row("Frutería", 2315), row("Repsol", 6220, "Gasolina")];

  it("returns every row and no active filter for a blank query", () => {
    const r = filterActuals(rows, "   ");
    expect(r.active).toBe(false);
    expect(r.rows).toHaveLength(3);
  });

  it("returns the matching rows and their total in integer cents", () => {
    const r = filterActuals(rows, "a");
    expect(r.active).toBe(true);
    expect(r.rows.map((x) => x.name)).toEqual(["Mercadona", "Frutería", "Repsol"]);
    expect(r.totalCents).toBe(9240 + 2315 + 6220);
    const g = filterActuals(rows, "gasol");
    expect(g.rows.map((x) => x.name)).toEqual(["Repsol"]);
    expect(g.totalCents).toBe(6220);
  });

  it("returns an empty list when nothing matches", () => {
    const r = filterActuals(rows, "zzz");
    expect(r.active).toBe(true);
    expect(r.rows).toEqual([]);
    expect(r.totalCents).toBe(0);
  });
});
