import { describe, expect, it } from "vitest";
import { calculateAllConfigValues } from "~/lib/tax/calc/calculateTaxes";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";
import { fallbackScenario } from "~/lib/tax/scenario/sanitizeHelpers";
import { buildMekkoFromConfig } from "~/lib/tax/charts/buildMekko";
import { buildSankeyLayoutFromCalculatedConfig } from "~/lib/tax/charts/buildSankeyLayout";
import { buildSummaryFromConfig } from "~/lib/tax/charts/buildSummary";

describe("calculated-config chart adapters", () => {
  it("derive Sankey, Mekko, and Summary data from calculated config", () => {
    const taxData = getTaxYearConfig(2026);
    expect(taxData).not.toBeNull();
    const calculatedConfig = calculateAllConfigValues(fallbackScenario(2026), taxData!, "single");

    const sankey = buildSankeyLayoutFromCalculatedConfig(calculatedConfig);
    const mekko = buildMekkoFromConfig(calculatedConfig);
    const summary = buildSummaryFromConfig(calculatedConfig);

    expect(sankey?.nodes.length).toBeGreaterThan(0);
    expect(sankey?.links.length).toBeGreaterThan(0);
    expect(mekko?.rows.length).toBeGreaterThan(0);
    expect(mekko?.summary.taxTotal).toBeGreaterThan(0);
    expect(summary?.sections.length).toBeGreaterThan(0);
  });

  it("includes a QBI Mekko band for self-employment income", () => {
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
    const cc = calculateAllConfigValues(form, taxData, "single");
    const qbi = cc.find((c) => c.id === "mekkoQualifiedBusinessIncomeDeduction");
    expect(qbi?.computedValue).toBeGreaterThan(5_000);
    const mekko = buildMekkoFromConfig(cc);
    expect(mekko?.rows.some((row) => row.id === "mekkoQualifiedBusinessIncomeDeduction")).toBe(true);
    const stacked = mekko!.rows.reduce((sum, row) => sum + row.total, 0);
    expect(stacked).toBeCloseTo(mekko!.totalIncome, 0);
  });
});
