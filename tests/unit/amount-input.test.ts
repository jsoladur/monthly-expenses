import { describe, expect, it } from "vitest";
import {
  classifyAmount,
  sanitizeAmountInput,
  toggleAmountSign,
} from "@/components/amount-input-helpers";

// ============================================================================
// AmountInput classifier (UC-02, PRD C9, PRD §11).
//
// The wire format is `^-?\d{1,12}\.\d{2}$`. `classifyAmount` distinguishes
// "still typing" from "wrong forever" so the UI doesn't shout errors mid-
// edit.
// ============================================================================

describe("classifyAmount", () => {
  describe("ok", () => {
    it.each(["0.00", "0.99", "1.00", "1234.56", "-20.00", "999999999999.99"])(
      "accepts canonical amount %s",
      (value) => {
        expect(classifyAmount(value, false)).toBe("ok");
        expect(classifyAmount(value, true)).toBe("ok");
      },
    );

    it("accepts empty when not required", () => {
      expect(classifyAmount("", false)).toBe("ok");
    });
  });

  describe("incomplete", () => {
    it("flags empty as incomplete when required", () => {
      expect(classifyAmount("", true)).toBe("incomplete");
    });

    it.each(["1", "1234.", "1234.5", "-20.", "-0.0"])(
      "flags partial typing as incomplete: %s",
      (value) => {
        expect(classifyAmount(value, false)).toBe("incomplete");
      },
    );
  });

  describe("invalid (rejected in BOTH locales, PRD C9 / §11)", () => {
    it("rejects comma decimals (`1234,56`) regardless of locale", () => {
      expect(classifyAmount("1234,56", false)).toBe("invalid");
      expect(classifyAmount("1234,56", true)).toBe("invalid");
    });

    it.each(["1234.567", "1234..56", "abc", " 1234.56", "1234.56 "])(
      "rejects %s",
      (value) => {
        expect(classifyAmount(value, false)).toBe("invalid");
      },
    );

    it("rejects values longer than 12 integer digits", () => {
      expect(classifyAmount("1234567890123.00", false)).toBe("invalid");
    });
  });
});

// ============================================================================
// Comma-as-decimal and sign toggle (PRD C9 / §11, 2026-11-28).
//
// Phone decimal keypads show the region's decimal key: a comma on Spanish
// iPhones, and no minus key at all on iOS. A single comma typed while there
// is no dot becomes the decimal dot; anything ambiguous is left alone so the
// format hint still shows. The wire format never changes.
// ============================================================================

describe("sanitizeAmountInput", () => {
  it.each([
    ["1,25", "1.25"],
    ["1,", "1."],
    [",5", ".5"],
    ["-12,3", "-12.3"],
    ["1234,56", "1234.56"],
  ])("turns a single decimal comma into a dot: %s -> %s", (raw, expected) => {
    expect(sanitizeAmountInput(raw)).toBe(expected);
  });

  it.each(["1,234.56", "1.234,56", "1,234,567", "1.25", "", "abc"])(
    "leaves %s unchanged",
    (raw) => {
      expect(sanitizeAmountInput(raw)).toBe(raw);
    },
  );

  it("never makes an ambiguous thousands value silently valid", () => {
    // `1,234` reads as 1.234 -> three decimals -> invalid, not 1234.00.
    expect(classifyAmount(sanitizeAmountInput("1,234"), false)).toBe("invalid");
  });

  it("produces canonical amounts from comma input", () => {
    expect(classifyAmount(sanitizeAmountInput("1,25"), true)).toBe("ok");
  });
});

describe("toggleAmountSign", () => {
  it.each([
    ["", "-"],
    ["-", ""],
    ["12.50", "-12.50"],
    ["-12.50", "12.50"],
    ["0.00", "-0.00"],
  ])("toggles %s -> %s", (value, expected) => {
    expect(toggleAmountSign(value)).toBe(expected);
  });
});
