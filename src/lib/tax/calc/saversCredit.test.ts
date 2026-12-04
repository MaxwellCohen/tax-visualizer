import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";
import {
  applySaversCreditPhaseout,
  saversCreditRate,
} from "~/lib/tax/calc/saversCredit";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

const phaseout2026 = () => getTaxYearConfig(2026)!.saversCreditPhaseout;

describe("saversCreditRate", () => {
  it("returns 50%, 20%, 10%, then 0% by AGI for a single filer", () => {
    const p = phaseout2026();
    expect(saversCreditRate(20_000, "single", p)).toBe(0.5);
    expect(saversCreditRate(p.rate50UpTo.single + 1, "single", p)).toBe(0.2);
    expect(saversCreditRate(p.rate20UpTo.single + 1, "single", p)).toBe(0.1);
    expect(saversCreditRate(p.rate10UpTo.single + 1, "single", p)).toBe(0);
  });
});

describe("applySaversCreditPhaseout", () => {
  it("keeps a full low-AGI credit up to the 50% tier maximum", () => {
    expect(
      applySaversCreditPhaseout({
        enteredCredit: 1_000,
        agi: 20_000,
        filingStatus: "single",
        phaseout: phaseout2026(),
      }),
    ).toBe(1_000);
  });

  it("caps mid-AGI credits to the 20% tier maximum", () => {
    const p = phaseout2026();
    expect(
      applySaversCreditPhaseout({
        enteredCredit: 1_000,
        agi: p.rate50UpTo.single + 100,
        filingStatus: "single",
        phaseout: p,
      }),
    ).toBe(400);
  });

  it("zeros the credit once AGI is above the 10% band", () => {
    const p = phaseout2026();
    expect(
      applySaversCreditPhaseout({
        enteredCredit: 1_000,
        agi: p.rate10UpTo.single + 1,
        filingStatus: "single",
        phaseout: p,
      }),
    ).toBe(0);
  });
});

describe("saver's credit in tax evaluation", () => {
  it("phases out a high-income filer's entered credit", () => {
    const taxData = getTaxYearConfig(2026)!;
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 90_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [
        {
          type: "credit",
          id: "s",
          kind: "retirementSavingsContributions-retirementSavingsContributions",
          label: "Saver's",
          amount: 1_000,
        },
      ],
    });
    const withCredit = evaluateTaxScenario(form.rows, taxData, "single");
    const without = evaluateTaxScenario(
      form.rows.filter((row) => row.type !== "credit"),
      taxData,
      "single",
    );
    expect(withCredit.totalCredits).toBe(0);
    expect(withCredit.federalIncomeTax).toBeCloseTo(without.federalIncomeTax, 5);
  });

  it("applies the credit for a low-AGI filer through the API", () => {
    const withCredit = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 20_000, saversCredit: 1_000 },
    });
    const without = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 20_000 },
    });
    expect(withCredit.ok && without.ok).toBe(true);
    if (!withCredit.ok || !without.ok) return;
    expect(without.value.federalIncomeTax).toBeGreaterThan(0);
    expect(withCredit.value.federalIncomeTax).toBe(0);
    expect(withCredit.value.federalCreditsApplied).toBe(without.value.federalIncomeTax);
  });
});
