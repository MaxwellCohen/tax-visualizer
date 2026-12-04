import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import {
  parseDeductionChoice,
  resolveUseItemizedDeductions,
} from "~/lib/tax/calc/deductionChoice";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import {
  incomeSourcesToRows,
  taxFormDataFromParts,
} from "~/lib/tax/form/factories";
describe("parseDeductionChoice", () => {
  it("maps legacy booleans and URL tokens", () => {
    expect(parseDeductionChoice(true)).toBe("itemized");
    expect(parseDeductionChoice(false)).toBe("standard");
    expect(parseDeductionChoice("auto")).toBe("auto");
    expect(parseDeductionChoice("1")).toBe("itemized");
  });
});

describe("resolveUseItemizedDeductions", () => {
  it("prefers itemized on ties in auto mode", () => {
    expect(resolveUseItemizedDeductions("auto", 16_100, 16_100)).toBe(true);
    expect(resolveUseItemizedDeductions("auto", 16_099, 16_100)).toBe(false);
    expect(resolveUseItemizedDeductions("standard", 50_000, 16_100)).toBe(false);
    expect(resolveUseItemizedDeductions("itemized", 1, 16_100)).toBe(true);
  });
});

function charityRow(amount: number) {
  return {
    type: "deduction" as const,
    id: `charity-${amount}`,
    kind: "deduction-charitable-charitable",
    label: "Gifts",
    amount,
  };
}

describe("auto deduction choice in evaluation", () => {
  it("uses itemized when auto and itemizing beats the standard deduction", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 120_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: "auto",
      deductionRows: [charityRow(20_000)],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(ctx.metrics.deductionChoice).toBe("auto");
    expect(ctx.metrics.useItemizedDeductions).toBe(true);
    expect(ctx.totalDeductions).toBe(20_000);
    expect(ctx.itemizedDeductions).toBe(20_000);
  });

  it("keeps the standard deduction when auto and itemizing is smaller", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 120_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: "auto",
      deductionRows: [charityRow(5_000)],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(ctx.metrics.useItemizedDeductions).toBe(false);
    expect(ctx.totalDeductions).toBe(16_100);
    expect(ctx.standardDeduction).toBe(16_100);
  });

  it("accepts itemize=auto through the calculate API", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "single",
      itemize: "auto",
      lineItems: { wages: 120_000, charity: 20_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.deduction.type).toBe("itemized");
    expect(result.value.deduction.amount).toBe(20_000);
  });
});
