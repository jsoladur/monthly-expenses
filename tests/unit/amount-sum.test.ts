import { describe, expect, it } from "vitest";
import {
  appendSumOperator,
  classifyAmount,
  evaluateAmountSum,
  isAmountSum,
  resolveSubmittedAmount,
  sanitizeAmountInput,
  toggleAmountSign,
} from "@/components/amount-input-helpers";

// ============================================================================
// UC-35 — Sum several amounts into one actual expense (PRD C35 / UC-37,
// scenarios #126–#132). Pure helpers shared by `AmountInput` and the
// actual-expense forms. Integer cents only (ADR-5).
// ============================================================================

const sum = { allowSum: true };

describe("evaluateAmountSum", () => {
  it.each([
    ["15.14+17.00", "32.14"],
    ["15.14+17", "32.14"],
    ["15.14+17.0", "32.14"],
    ["0.10+0.20", "0.30"],
    ["0.1+0.2+0.3", "0.60"],
    ["17", "17.00"],
  ])("adds %s = %s (#126)", (value, expected) => {
    expect(evaluateAmountSum(value)).toEqual({ ok: true, amount: expected });
  });

  it.each([
    ["25-4", "21.00"],
    ["20.00-5.50", "14.50"],
    ["-5+2", "-3.00"],
    ["5.00-5.00", "0.00"],
    ["-1-1", "-2.00"],
  ])("subtracts %s = %s (#127)", (value, expected) => {
    expect(evaluateAmountSum(value)).toEqual({ ok: true, amount: expected });
  });

  it.each(["15.14+", "15.14+17.", "15.14-", "15.14+.", "-"])(
    "flags %s as incomplete (#129)",
    (value) => {
      expect(evaluateAmountSum(value)).toEqual({ ok: false, reason: "incomplete" });
    },
  );

  it.each(["15.14++2", "+3", "1.234+1", "abc+1", "1+abc", "15.+2", "1*2"])(
    "flags %s as invalid (#129)",
    (value) => {
      expect(evaluateAmountSum(value)).toEqual({ ok: false, reason: "invalid" });
    },
  );

  it("rejects a result outside the amount format (#129)", () => {
    expect(evaluateAmountSum("999999999999.99+0.01")).toEqual({
      ok: false,
      reason: "tooLarge",
    });
    expect(evaluateAmountSum("-999999999999.99-0.01")).toEqual({
      ok: false,
      reason: "tooLarge",
    });
    expect(evaluateAmountSum("999999999999.99+0.00")).toEqual({
      ok: true,
      amount: "999999999999.99",
    });
  });

  it("allows at most 20 amounts (#129)", () => {
    expect(evaluateAmountSum(Array(20).fill("1").join("+"))).toEqual({
      ok: true,
      amount: "20.00",
    });
    expect(evaluateAmountSum(Array(21).fill("1").join("+"))).toEqual({
      ok: false,
      reason: "tooManyTerms",
    });
  });
});

describe("isAmountSum", () => {
  it.each([
    ["15.14+17", true],
    ["-5+2", true],
    ["15.14-", true],
    ["-5", false],
    ["15.14", false],
    ["", false],
  ])("%s -> %s", (value, expected) => {
    expect(isAmountSum(value)).toBe(expected);
  });
});

describe("sanitizeAmountInput with sums (#128)", () => {
  it.each([
    ["15,14+17,00", "15.14+17.00"],
    ["15.14+17,5", "15.14+17.5"],
    ["1 5.14 + 2", "15.14+2"],
    ["-3,5-1,25", "-3.5-1.25"],
  ])("%s -> %s", (raw, expected) => {
    expect(sanitizeAmountInput(raw, sum)).toBe(expected);
  });

  it("leaves a term with both separators alone", () => {
    expect(sanitizeAmountInput("1,234.5+1", sum)).toBe("1,234.5+1");
  });
});

describe("toggleAmountSign with sums (#131)", () => {
  it("flips the sign of the last amount", () => {
    expect(toggleAmountSign("15.14+17", sum)).toBe("15.14-17");
    expect(toggleAmountSign("15.14-17", sum)).toBe("15.14+17");
    expect(toggleAmountSign("-1+2+3", sum)).toBe("-1+2-3");
  });

  it("keeps single-amount behavior", () => {
    expect(toggleAmountSign("15.14", sum)).toBe("-15.14");
    expect(toggleAmountSign("-15.14", sum)).toBe("15.14");
    expect(toggleAmountSign("", sum)).toBe("-");
  });
});

describe("appendSumOperator (#131)", () => {
  it.each(["", "15.", "-"])("leaves %s unchanged", (value) => {
    expect(appendSumOperator(value)).toBe(value);
    expect(appendSumOperator(value, "-")).toBe(value);
  });

  it("appends + after an amount", () => {
    expect(appendSumOperator("15.14")).toBe("15.14+");
    expect(appendSumOperator("20")).toBe("20+");
  });

  it("appends - after an amount, so a phone can type 25-4", () => {
    expect(appendSumOperator("25", "-")).toBe("25-");
    expect(evaluateAmountSum(`${appendSumOperator("25", "-")}4`)).toEqual({
      ok: true,
      amount: "21.00",
    });
  });

  it("replaces a trailing operator instead of doubling it", () => {
    expect(appendSumOperator("15.14+", "-")).toBe("15.14-");
    expect(appendSumOperator("15.14-")).toBe("15.14+");
    expect(appendSumOperator("15.14+")).toBe("15.14+");
  });
});

describe("classifyAmount with sums", () => {
  it("classifies sums when allowed", () => {
    expect(classifyAmount("15.14+17.00", true, sum)).toBe("ok");
    expect(classifyAmount("15.14+", true, sum)).toBe("incomplete");
    expect(classifyAmount("15.14++2", true, sum)).toBe("invalid");
    expect(classifyAmount("999999999999.99+1", true, sum)).toBe("invalid");
  });

  it("keeps single-amount classification when allowed", () => {
    expect(classifyAmount("15.14", true, sum)).toBe("ok");
    expect(classifyAmount("15.1", true, sum)).toBe("incomplete");
    expect(classifyAmount("", true, sum)).toBe("incomplete");
  });

  it("rejects sums on fields without allowSum (#132)", () => {
    expect(classifyAmount("15.14+17.00", true)).toBe("invalid");
    expect(classifyAmount("1+1", false)).toBe("invalid");
    expect(sanitizeAmountInput("1 + 1")).toBe("1 + 1");
    expect(toggleAmountSign("15.14+17")).toBe("-15.14+17");
  });
});

describe("resolveSubmittedAmount", () => {
  it("submits the result of a sum", () => {
    expect(resolveSubmittedAmount("15.14+17.00", sum)).toEqual({
      ok: true,
      amount: "32.14",
    });
  });

  it("refuses an unfinished sum", () => {
    expect(resolveSubmittedAmount("15.14+", sum)).toEqual({ ok: false });
  });

  it("passes a single amount through untouched for the server to validate", () => {
    expect(resolveSubmittedAmount(" 15.14 ", sum)).toEqual({ ok: true, amount: "15.14" });
    expect(resolveSubmittedAmount("15.1", sum)).toEqual({ ok: true, amount: "15.1" });
  });

  it("never evaluates without allowSum", () => {
    expect(resolveSubmittedAmount("1+1")).toEqual({ ok: true, amount: "1+1" });
  });
});
