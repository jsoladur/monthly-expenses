import { describe, expect, it } from "vitest";
import {
  appendAmountOperator,
  classifyAmount,
  evaluateAmountExpression,
  isAmountExpression,
  resolveSubmittedAmount,
  sanitizeAmountInput,
  toggleAmountSign,
} from "@/components/amount-input-helpers";

// ============================================================================
// UC-35 — Sum several amounts into one actual expense (PRD C35 / UC-37,
// scenarios #126–#132). Pure helpers shared by `AmountInput` and the
// actual-expense forms. Integer cents only (ADR-5).
// ============================================================================

const expr = { allowExpression: true };

describe("evaluateAmountExpression", () => {
  it.each([
    ["12.30+8.45", "20.75"],
    ["12.30+8", "20.30"],
    ["12.30+8.4", "20.70"],
    ["0.10+0.20", "0.30"],
    ["0.1+0.2+0.3", "0.60"],
    ["8", "8.00"],
  ])("adds %s = %s (#126)", (value, expected) => {
    expect(evaluateAmountExpression(value)).toEqual({ ok: true, amount: expected });
  });

  it.each([
    ["40-6", "34.00"],
    ["20.00-5.50", "14.50"],
    ["-5+2", "-3.00"],
    ["5.00-5.00", "0.00"],
    ["-1-1", "-2.00"],
  ])("subtracts %s = %s (#127)", (value, expected) => {
    expect(evaluateAmountExpression(value)).toEqual({ ok: true, amount: expected });
  });

  it.each(["12.30+", "12.30+8.", "12.30-", "12.30+.", "-"])(
    "flags %s as incomplete (#129)",
    (value) => {
      expect(evaluateAmountExpression(value)).toEqual({ ok: false, reason: "incomplete" });
    },
  );

  it.each(["12.30++2", "+3", "1.234+1", "abc+1", "1+abc", "15.+2", "1*2"])(
    "flags %s as invalid (#129)",
    (value) => {
      expect(evaluateAmountExpression(value)).toEqual({ ok: false, reason: "invalid" });
    },
  );

  it("rejects a result outside the amount format (#129)", () => {
    expect(evaluateAmountExpression("999999999999.99+0.01")).toEqual({
      ok: false,
      reason: "tooLarge",
    });
    expect(evaluateAmountExpression("-999999999999.99-0.01")).toEqual({
      ok: false,
      reason: "tooLarge",
    });
    expect(evaluateAmountExpression("999999999999.99+0.00")).toEqual({
      ok: true,
      amount: "999999999999.99",
    });
  });

  it("allows at most 20 amounts (#129)", () => {
    expect(evaluateAmountExpression(Array(20).fill("1").join("+"))).toEqual({
      ok: true,
      amount: "20.00",
    });
    expect(evaluateAmountExpression(Array(21).fill("1").join("+"))).toEqual({
      ok: false,
      reason: "tooManyTerms",
    });
  });
});

describe("isAmountExpression", () => {
  it.each([
    ["12.30+8", true],
    ["-5+2", true],
    ["12.30-", true],
    ["-5", false],
    ["12.30", false],
    ["", false],
  ])("%s -> %s", (value, expected) => {
    expect(isAmountExpression(value)).toBe(expected);
  });
});

describe("sanitizeAmountInput with sums (#128)", () => {
  it.each([
    ["12,30+8,45", "12.30+8.45"],
    ["12.30+8,5", "12.30+8.5"],
    ["1 2.30 + 2", "12.30+2"],
    ["-3,5-1,25", "-3.5-1.25"],
  ])("%s -> %s", (raw, expected) => {
    expect(sanitizeAmountInput(raw, expr)).toBe(expected);
  });

  it("leaves a term with both separators alone", () => {
    expect(sanitizeAmountInput("1,234.5+1", expr)).toBe("1,234.5+1");
  });
});

describe("toggleAmountSign with sums (#131)", () => {
  it("flips the sign of the last amount", () => {
    expect(toggleAmountSign("12.30+8", expr)).toBe("12.30-8");
    expect(toggleAmountSign("12.30-8", expr)).toBe("12.30+8");
    expect(toggleAmountSign("-1+2+3", expr)).toBe("-1+2-3");
  });

  it("keeps single-amount behavior", () => {
    expect(toggleAmountSign("12.30", expr)).toBe("-12.30");
    expect(toggleAmountSign("-12.30", expr)).toBe("12.30");
    expect(toggleAmountSign("", expr)).toBe("-");
  });
});

describe("appendAmountOperator (#131)", () => {
  it.each(["", "15.", "-"])("leaves %s unchanged", (value) => {
    expect(appendAmountOperator(value)).toBe(value);
    expect(appendAmountOperator(value, "-")).toBe(value);
  });

  it("appends + after an amount", () => {
    expect(appendAmountOperator("12.30")).toBe("12.30+");
    expect(appendAmountOperator("20")).toBe("20+");
  });

  it("appends - after an amount, so a phone can subtract", () => {
    expect(appendAmountOperator("40", "-")).toBe("40-");
    expect(evaluateAmountExpression(`${appendAmountOperator("40", "-")}6`)).toEqual({
      ok: true,
      amount: "34.00",
    });
  });

  it("replaces a trailing operator instead of doubling it", () => {
    expect(appendAmountOperator("12.30+", "-")).toBe("12.30-");
    expect(appendAmountOperator("12.30-")).toBe("12.30+");
    expect(appendAmountOperator("12.30+")).toBe("12.30+");
  });
});

describe("classifyAmount with sums", () => {
  it("classifies sums when allowed", () => {
    expect(classifyAmount("12.30+8.45", true, expr)).toBe("ok");
    expect(classifyAmount("12.30+", true, expr)).toBe("incomplete");
    expect(classifyAmount("12.30++2", true, expr)).toBe("invalid");
    expect(classifyAmount("999999999999.99+1", true, expr)).toBe("invalid");
  });

  it("keeps single-amount classification when allowed", () => {
    expect(classifyAmount("12.30", true, expr)).toBe("ok");
    expect(classifyAmount("15.1", true, expr)).toBe("incomplete");
    expect(classifyAmount("", true, expr)).toBe("incomplete");
  });

  it("rejects sums on fields without allowExpression (#132)", () => {
    expect(classifyAmount("12.30+8.45", true)).toBe("invalid");
    expect(classifyAmount("1+1", false)).toBe("invalid");
    expect(sanitizeAmountInput("1 + 1")).toBe("1 + 1");
    expect(toggleAmountSign("12.30+8")).toBe("-12.30+8");
  });
});

describe("resolveSubmittedAmount", () => {
  it("submits the result of an expression", () => {
    expect(resolveSubmittedAmount("12.30+8.45", expr)).toEqual({
      ok: true,
      amount: "20.75",
    });
  });

  it("refuses an unfinished expression", () => {
    expect(resolveSubmittedAmount("12.30+", expr)).toEqual({ ok: false });
  });

  it("passes a single amount through untouched for the server to validate", () => {
    expect(resolveSubmittedAmount(" 12.30 ", expr)).toEqual({ ok: true, amount: "12.30" });
    expect(resolveSubmittedAmount("15.1", expr)).toEqual({ ok: true, amount: "15.1" });
  });

  it("never evaluates without allowExpression", () => {
    expect(resolveSubmittedAmount("1+1")).toEqual({ ok: true, amount: "1+1" });
  });
});
