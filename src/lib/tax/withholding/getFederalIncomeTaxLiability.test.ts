import { describe, expect, it } from "vitest";
import { calculateAllConfigValues } from "~/lib/tax/calc/calculateTaxes";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";
import { getFederalIncomeTaxLiability } from "~/lib/tax/withholding/getFederalIncomeTaxLiability";

describe("getFederalIncomeTaxLiability", () => {
  it("includes the net investment income tax with federal income tax", () => {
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
    const cc = calculateAllConfigValues(form, taxData, "single");
    const fit = cc.find((c) => c.id === "federalIncomeTax")!.computedValue;
    const niit = cc.find((c) => c.id === "netInvestmentIncomeTax")!.computedValue;
    expect(niit).toBeCloseTo(0.038 * 40_000, 5);
    expect(getFederalIncomeTaxLiability(cc)).toBeCloseTo(fit + niit, 5);
  });
});
