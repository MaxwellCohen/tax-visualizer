import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

const qualified = (amount: number) =>
  newIncomeSource({
    kind: "income-longTermCapGains-qualifiedDividends-spouse1",
    amount,
    label: "Dividends",
  });

describe("qualified dividends", () => {
  it("stacks on ordinary income at the 15% long-term rate and stays out of ordinary income", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 100_000, label: "Salary" }),
        qualified(10_000),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(ctx.metrics.income.ordinary).toBe(100_000);
    expect(ctx.metrics.income.longTermCapGains).toBe(10_000);
    expect(ctx.taxableIncomeAfterDeductions).toBe(83_900);
    expect(ctx.ltcgTaxableIncome).toBe(10_000);
    expect(ctx.taxBuckets.find((bucket) => bucket.type === "ltcg")?.tax).toBeCloseTo(1_500, 5);
  });

  it("uses the 0% band when dividends are the only income under the threshold", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([qualified(50_000)]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(ctx.totalTaxableIncome).toBe(33_900);
    expect(ctx.federalIncomeTax).toBe(0);
  });

  it("counts qualified dividends toward the net investment income tax", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 250_000, qdiv: 20_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.netInvestmentIncomeTax).toBeCloseTo(0.038 * 20_000, 2);
  });
});
