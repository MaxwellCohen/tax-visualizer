import { describe, expect, it } from "vitest";
import { parseCurrencyInput } from "./shared";

describe("parseCurrencyInput", () => {
  it("reads amounts pasted from a paystub", () => {
    expect(parseCurrencyInput("$80,000")).toBe(80_000);
    expect(parseCurrencyInput("80,000")).toBe(80_000);
    expect(parseCurrencyInput("$1,234.50")).toBe(1234.5);
    expect(parseCurrencyInput(" 80 000 ")).toBe(80_000);
  });

  it("keeps plain numbers, signed losses, and treats blanks as zero", () => {
    expect(parseCurrencyInput("90000")).toBe(90_000);
    expect(parseCurrencyInput("-5,000")).toBe(-5_000);
    expect(parseCurrencyInput("")).toBe(0);
    expect(parseCurrencyInput("$")).toBe(0);
    expect(parseCurrencyInput("abc")).toBe(0);
  });
});
