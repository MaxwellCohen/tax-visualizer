import { describe, expect, it } from "vitest";
import { calculateNetInvestmentIncomeTax } from "~/lib/tax/calc/niit";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { buildScenarioMetrics } from "~/lib/tax/calc/scenarioMetrics";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";
import type { FilingStatus } from "~/lib/tax/data/types";

const rules2026 = () => {
  const config = getTaxYearConfig(2026);
  if (!config) throw new Error("missing 2026 tax config");
  return config.niit;
};

function metricsFor(filingStatus: FilingStatus, income: { kind: string; amount: number; label: string }[]) {
  const form = taxFormDataFromParts({
    taxYear: 2026,
    filingStatus,
    incomeRows: incomeSourcesToRows(income.map((row) => newIncomeSource(row))),
    pretaxRows: [],
    useItemizedDeductions: false,
    deductionRows: [],
    creditRows: [],
  });
  return buildScenarioMetrics(form.rows);
}

describe("calculateNetInvestmentIncomeTax", () => {
  it("does not tax wages, even above the threshold", () => {
    const metrics = metricsFor("single", [
      { kind: "income-ordinary-wages-spouse1", amount: 400_000, label: "Salary" },
    ]);
    const result = calculateNetInvestmentIncomeTax({
      metrics,
      filingStatus: "single",
      adjustedGrossIncome: 400_000,
      rules: rules2026(),
    });
    expect(result).toEqual({ netInvestmentIncome: 0, tax: 0 });
  });

  it("taxes the lesser of long-term gains and MAGI over the single threshold", () => {
    const metrics = metricsFor("single", [
      { kind: "income-ordinary-wages-spouse1", amount: 180_000, label: "Salary" },
      { kind: "income-longTermCapGains-longTermCapGains-spouse1", amount: 50_000, label: "Gains" },
    ]);
    const result = calculateNetInvestmentIncomeTax({
      metrics,
      filingStatus: "single",
      adjustedGrossIncome: 230_000,
      rules: rules2026(),
    });
    expect(result.netInvestmentIncome).toBe(50_000);
    expect(result.tax).toBeCloseTo(0.038 * 30_000, 5);
  });

  it("includes short-term gains and other ordinary income, and uses the joint threshold", () => {
    const metrics = metricsFor("marriedJoint", [
      { kind: "income-ordinary-wages-spouse1", amount: 240_000, label: "Salary" },
      { kind: "income-ordinary-shortTermCapGains-shortTermCapGains-spouse1", amount: 10_000, label: "STCG" },
      { kind: "income-ordinary-other-other-spouse1", amount: 20_000, label: "Rent" },
    ]);
    const result = calculateNetInvestmentIncomeTax({
      metrics,
      filingStatus: "marriedJoint",
      adjustedGrossIncome: 270_000,
      rules: rules2026(),
    });
    expect(result.netInvestmentIncome).toBe(30_000);
    expect(result.tax).toBeCloseTo(0.038 * 20_000, 5);
  });

  it("subtracts the allowed capital-loss offset from net investment income", () => {
    const metrics = metricsFor("single", [
      { kind: "income-ordinary-wages-spouse1", amount: 300_000, label: "Salary" },
      { kind: "income-ordinary-other-other-spouse1", amount: 10_000, label: "Interest" },
      { kind: "income-longTermCapGains-longTermCapGains-spouse1", amount: -10_000, label: "Loss" },
    ]);
    expect(metrics.income.capitalLossDeduction).toBe(3_000);
    const result = calculateNetInvestmentIncomeTax({
      metrics,
      filingStatus: "single",
      adjustedGrossIncome: 307_000,
      rules: rules2026(),
    });
    expect(result.netInvestmentIncome).toBe(7_000);
    expect(result.tax).toBeCloseTo(0.038 * 7_000, 5);
  });
});

describe("evaluateTaxScenario NIIT", () => {
  it("reduces take-home by the surtax without changing bracket income tax", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 250_000, label: "Salary" }),
        newIncomeSource({
          kind: "income-longTermCapGains-longTermCapGains-spouse1",
          amount: 40_000,
          label: "Gains",
        }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const withGains = evaluateTaxScenario(form.rows, taxData, "single");
    const wagesOnly = evaluateTaxScenario(
      form.rows.filter((row) => row.type !== "income" || !row.kind.includes("longTermCapGains")),
      taxData,
      "single",
    );
    expect(withGains.netInvestmentIncome).toBe(40_000);
    expect(withGains.netInvestmentIncomeTax).toBeCloseTo(0.038 * 40_000, 5);
    expect(withGains.federalIncomeTax).toBeGreaterThan(wagesOnly.federalIncomeTax);
    expect(withGains.takeHomePay).toBeCloseTo(
      withGains.metrics.income.total -
        withGains.federalIncomeTax -
        withGains.stateIncomeTax -
        withGains.netInvestmentIncomeTax -
        withGains.payrollTaxTotal,
      5,
    );
  });
});
