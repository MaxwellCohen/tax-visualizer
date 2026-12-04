import { describe, expect, it } from "vitest";
import { childTaxCredit } from "~/lib/config/taxPage/rowMetrics";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import { childAndOtherDependentCredit, phaseOutCredit } from "~/lib/tax/calc/childTaxCredit";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

describe("phaseOutCredit", () => {
  it("leaves the credit alone at or below the threshold", () => {
    expect(phaseOutCredit(4_400, 200_000, 200_000)).toBe(4_400);
  });

  it("removes $50 for each partial $1,000 over the threshold", () => {
    expect(phaseOutCredit(4_400, 200_001, 200_000)).toBe(4_350);
    expect(phaseOutCredit(4_400, 201_000, 200_000)).toBe(4_350);
    expect(phaseOutCredit(4_400, 201_001, 200_000)).toBe(4_300);
  });

  it("can reduce the credit to zero", () => {
    expect(phaseOutCredit(2_200, 250_000, 200_000)).toBe(0);
  });
});

describe("child tax credit phaseout in evaluation", () => {
  it("phases out two children for a high-income single filer", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      qualifyingChildren: 2,
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 250_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    const gross = 2 * (taxData.federalTaxCreditDefaults.childTaxCredit ?? 0);
    const expected = childAndOtherDependentCredit({
      qualifyingChildren: 2,
      otherDependents: 0,
      childCreditPer: taxData.federalTaxCreditDefaults.childTaxCredit ?? 0,
      otherDependentCreditPer: taxData.federalTaxCreditDefaults.creditForOtherDependents ?? 0,
      magi: ctx.adjustedGrossIncome,
      filingStatus: "single",
      phaseoutThreshold: taxData.childTaxCreditPhaseout,
    });
    expect(expected).toBeLessThan(gross);
    expect(ctx.totalCredits).toBe(expected);
    expect(ctx.federalTaxCreditsApplied).toBe(expected);
  });

  it("keeps the full credit under the joint threshold", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "marriedJoint",
      qualifyingChildren: 2,
      lineItems: { wages: 300_000, wages2: 50_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.federalCreditsApplied).toBe(4_400);
  });

  it("matches the form helper to evaluation AGI for self-employment MAGI", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      qualifyingChildren: 1,
      incomeRows: incomeSourcesToRows([
        newIncomeSource({
          kind: "income-ordinary-selfEmployment-selfEmployment-spouse1",
          amount: 210_000,
          label: "1099",
        }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const ctx = evaluateTaxScenario(form.rows, taxData, "single");
    expect(childTaxCredit(form.rows, taxData, "single")).toBe(ctx.totalCredits);
    expect(ctx.totalCredits).toBe(2_200);
  });
});
