import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { qualifiedBusinessIncomeDeduction } from "~/lib/tax/calc/qbi";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

describe("qualifiedBusinessIncomeDeduction", () => {
  it("takes the lesser of 20% of QBI and 20% of ordinary taxable income", () => {
    expect(
      qualifiedBusinessIncomeDeduction({
        selfEmploymentIncome: 50_000,
        selfEmploymentDeduction: 3_532.5,
        taxableIncomeBeforeQbi: 30_000,
        netCapitalGainInTaxableIncome: 0,
      }),
    ).toBeCloseTo(6_000, 5);

    expect(
      qualifiedBusinessIncomeDeduction({
        selfEmploymentIncome: 50_000,
        selfEmploymentDeduction: 3_532.5,
        taxableIncomeBeforeQbi: 60_000,
        netCapitalGainInTaxableIncome: 0,
      }),
    ).toBeCloseTo(0.2 * (50_000 - 3_532.5), 5);

    expect(
      qualifiedBusinessIncomeDeduction({
        selfEmploymentIncome: 50_000,
        selfEmploymentDeduction: 3_532.5,
        taxableIncomeBeforeQbi: 10_000,
        netCapitalGainInTaxableIncome: 0,
      }),
    ).toBeCloseTo(2_000, 5);
  });

  it("excludes net capital gain from the taxable-income limit", () => {
    expect(
      qualifiedBusinessIncomeDeduction({
        selfEmploymentIncome: 80_000,
        selfEmploymentDeduction: 5_000,
        taxableIncomeBeforeQbi: 40_000,
        netCapitalGainInTaxableIncome: 30_000,
      }),
    ).toBeCloseTo(0.2 * 10_000, 5);
  });
});

describe("QBI in tax evaluation", () => {
  it("lowers taxable income for a self-employed filer", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({
          kind: "income-ordinary-selfEmployment-selfEmployment-spouse1",
          amount: 80_000,
          label: "1099",
        }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    const expectedQbi = qualifiedBusinessIncomeDeduction({
      selfEmploymentIncome: 80_000,
      selfEmploymentDeduction: ctx.selfEmploymentDeduction,
      taxableIncomeBeforeQbi: ctx.adjustedGrossIncome - ctx.totalDeductions,
      netCapitalGainInTaxableIncome: ctx.ltcgTaxableIncome,
    });
    expect(ctx.qualifiedBusinessIncomeDeduction).toBeCloseTo(expectedQbi, 5);
    expect(ctx.qualifiedBusinessIncomeDeduction).toBeGreaterThan(5_000);
    expect(ctx.totalTaxableIncome).toBeCloseTo(
      ctx.adjustedGrossIncome - ctx.totalDeductions - ctx.qualifiedBusinessIncomeDeduction,
      5,
    );
  });

  it("does nothing for pure W-2 income", () => {
    const result = calculateScenario({ year: 2026, filingStatus: "single", lineItems: { wages: 90_000 } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.qualifiedBusinessIncomeDeduction).toBe(0);
    expect(result.value.federalIncomeTax).toBe(10_970);
  });
});
