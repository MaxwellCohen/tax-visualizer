import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import { netCapitalGains } from "~/lib/tax/calc/capitalNetting";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

describe("netCapitalGains", () => {
  it("keeps same-sign short-term and long-term gains separate", () => {
    expect(netCapitalGains(4_000, 6_000, "single")).toEqual({
      ordinaryCapitalGains: 4_000,
      preferentialCapitalGains: 6_000,
      capitalLossDeduction: 0,
      unusedCapitalLoss: 0,
    });
  });

  it("lets a long-term loss cancel short-term gains before the annual limit", () => {
    expect(netCapitalGains(8_000, -5_000, "single")).toEqual({
      ordinaryCapitalGains: 3_000,
      preferentialCapitalGains: 0,
      capitalLossDeduction: 0,
      unusedCapitalLoss: 0,
    });
  });

  it("caps the ordinary-income offset at $3,000 and tracks the unused loss", () => {
    expect(netCapitalGains(0, -10_000, "single")).toEqual({
      ordinaryCapitalGains: 0,
      preferentialCapitalGains: 0,
      capitalLossDeduction: 3_000,
      unusedCapitalLoss: 7_000,
    });
  });

  it("uses the $1,500 married-filing-separately limit", () => {
    expect(netCapitalGains(-4_000, 0, "marriedSeparate").capitalLossDeduction).toBe(1_500);
  });
});

describe("capital loss in tax evaluation", () => {
  it("reduces ordinary taxable income by up to $3,000", () => {
    const taxData = getTaxYearConfig(2026)!;
    const withLoss = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 50_000, label: "Salary" }),
        newIncomeSource({
          kind: "income-longTermCapGains-longTermCapGains-spouse1",
          amount: -8_000,
          label: "Loss",
        }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const noLoss = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 50_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const withCtx = evaluateTaxScenario(withLoss.rows, taxData, "single");
    const noCtx = evaluateTaxScenario(noLoss.rows, taxData, "single");
    expect(withCtx.metrics.income.capitalLossDeduction).toBe(3_000);
    expect(withCtx.metrics.income.unusedCapitalLoss).toBe(5_000);
    expect(withCtx.metrics.income.longTermCapGains).toBe(0);
    expect(withCtx.adjustedGrossIncome).toBe(noCtx.adjustedGrossIncome - 3_000);
    expect(withCtx.federalIncomeTax).toBeLessThan(noCtx.federalIncomeTax);
  });

  it("accepts a negative ltcg amount through the API", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 40_000, ltcg: -5_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.adjustedGrossIncome).toBe(37_000);
    expect(result.value.taxableIncome).toBe(20_900);
  });

  it("keeps unused capital loss in gross income so take-home matches cash", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 50_000, label: "Salary" }),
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
    expect(ctx.metrics.income.total).toBe(40_000);
    expect(ctx.metrics.income.capitalLossDeduction).toBe(3_000);
    expect(ctx.metrics.income.unusedCapitalLoss).toBe(7_000);
    expect(ctx.adjustedGrossIncome).toBe(47_000);
  });

  it("applies a prior-year capital loss carryforward against this year's income", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 50_000, lossCarryforward: 10_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.grossIncome).toBe(50_000);
    expect(result.value.adjustedGrossIncome).toBe(47_000);
    expect(result.value.taxableIncome).toBe(30_900);
    expect(result.value.unusedCapitalLoss).toBe(7_000);
  });
});
