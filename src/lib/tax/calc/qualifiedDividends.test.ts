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

  it("does not let a capital loss wipe qualified dividends", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 100_000, label: "Salary" }),
        qualified(10_000),
        newIncomeSource({
          kind: "income-longTermCapGains-longTermCapGains-spouse1",
          amount: -10_000,
          label: "Loss",
        }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(ctx.metrics.income.longTermCapGains).toBe(10_000);
    expect(ctx.metrics.income.capitalLossDeduction).toBe(3_000);
    expect(ctx.metrics.income.unusedCapitalLoss).toBe(7_000);
    expect(ctx.adjustedGrossIncome).toBe(107_000);
    expect(ctx.ltcgTaxableIncome).toBe(10_000);
  });

  it("taxes dividends at 20% once ordinary income is already above the 15% ceiling", () => {
    const withDiv = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 600_000, qdiv: 10_000 },
    });
    const wagesOnly = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 600_000 },
    });
    expect(withDiv.ok && wagesOnly.ok).toBe(true);
    if (!withDiv.ok || !wagesOnly.ok) return;
    expect(withDiv.value.federalIncomeTax - wagesOnly.value.federalIncomeTax).toBeCloseTo(2_000, 2);
  });
});
