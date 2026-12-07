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

describe("published §25B AGI limits", () => {
  // [50% up to, 20% up to, 10% up to] for joint / head of household / all other filers.
  // IRS Notices 2022-55, 2023-75, 2024-80, 2025-67, 2026-66.
  const published: Record<number, { mfj: number[]; hoh: number[]; other: number[] }> = {
    2023: { mfj: [43_500, 47_500, 73_000], hoh: [32_625, 35_625, 54_750], other: [21_750, 23_750, 36_500] },
    2024: { mfj: [46_000, 50_000, 76_500], hoh: [34_500, 37_500, 57_375], other: [23_000, 25_000, 38_250] },
    2025: { mfj: [47_500, 51_000, 79_000], hoh: [35_625, 38_250, 59_250], other: [23_750, 25_500, 39_500] },
    2026: { mfj: [48_500, 52_500, 80_500], hoh: [36_375, 39_375, 60_375], other: [24_250, 26_250, 40_250] },
    2027: { mfj: [50_000, 54_000, 83_000], hoh: [37_500, 40_500, 62_250], other: [25_000, 27_000, 41_500] },
  };

  it.each(Object.keys(published).map(Number))("matches the IRS notice for %i", (year) => {
    const p = getTaxYearConfig(year)!.saversCreditPhaseout;
    const row = (status: "single" | "marriedJoint" | "marriedSeparate" | "headOfHousehold") => [
      p.rate50UpTo[status],
      p.rate20UpTo[status],
      p.rate10UpTo[status],
    ];
    expect(row("marriedJoint")).toEqual(published[year]!.mfj);
    expect(row("headOfHousehold")).toEqual(published[year]!.hoh);
    expect(row("single")).toEqual(published[year]!.other);
    expect(row("marriedSeparate")).toEqual(published[year]!.other);
    expect(p.contributionLimit).toEqual({
      single: 2_000,
      marriedJoint: 4_000,
      marriedSeparate: 2_000,
      headOfHousehold: 2_000,
    });
  });

  it("switches rate exactly one dollar past each 2026 limit", () => {
    const p = phaseout2026();
    expect(saversCreditRate(24_250, "single", p)).toBe(0.5);
    expect(saversCreditRate(24_251, "single", p)).toBe(0.2);
    expect(saversCreditRate(52_500, "marriedJoint", p)).toBe(0.2);
    expect(saversCreditRate(52_501, "marriedJoint", p)).toBe(0.1);
    expect(saversCreditRate(60_375, "headOfHousehold", p)).toBe(0.1);
    expect(saversCreditRate(60_376, "headOfHousehold", p)).toBe(0);
  });

  it("caps a joint return at rate x $4,000", () => {
    const args = { enteredCredit: 2_000, filingStatus: "marriedJoint" as const, phaseout: phaseout2026() };
    expect(applySaversCreditPhaseout({ ...args, agi: 48_500 })).toBe(2_000);
    expect(applySaversCreditPhaseout({ ...args, agi: 50_000 })).toBe(800);
    expect(applySaversCreditPhaseout({ ...args, agi: 80_500 })).toBe(400);
    expect(applySaversCreditPhaseout({ ...args, agi: 80_501 })).toBe(0);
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
