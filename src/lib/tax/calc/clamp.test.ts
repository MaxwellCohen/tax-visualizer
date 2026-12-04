import { describe, expect, it } from "vitest";
import { clampTaxFormData } from "~/lib/tax/calc/clamp";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";

describe("clampTaxFormData", () => {
  it("applies the §402(g) elective deferral pool per spouse", () => {
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 200_000, label: "Salary" }),
      ]),
      pretaxRows: [
        {
          type: "pretax",
          id: "a",
          kind: "input-pretax-401K-preTax401kSpouse1",
          label: "401k",
          amount: 24_500,
        },
        {
          type: "pretax",
          id: "b",
          kind: "input-pretax-401K-preTax403bSpouse1",
          label: "403b",
          amount: 24_500,
        },
      ],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const clamped = clampTaxFormData(form);
    const elective = clamped.rows
      .filter((row): row is Extract<typeof row, { type: "pretax" }> => row.type === "pretax")
      .reduce((sum, row) => sum + row.amount, 0);
    // 2026 elective deferral + catch-up combined pool used by clamp: $24,500 + $8,000
    expect(elective).toBe(32_500);
  });

  it("clamps SALT to the year cap via config validation", () => {
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: incomeSourcesToRows([
        newIncomeSource({ kind: "income-ordinary-wages-spouse1", amount: 100_000, label: "Salary" }),
      ]),
      pretaxRows: [],
      useItemizedDeductions: true,
      deductionRows: [
        {
          type: "deduction",
          id: "salt",
          kind: "deduction-salt-salt",
          label: "SALT",
          amount: 100_000,
        },
      ],
      creditRows: [],
    });
    const clamped = clampTaxFormData(form);
    const salt = clamped.rows.find((row) => row.type === "deduction");
    expect(salt && salt.type === "deduction" ? salt.amount : null).toBe(40_400);
  });

  it("turns non-finite amounts into zero before other clamps", () => {
    const form = taxFormDataFromParts({
      taxYear: 2026,
      filingStatus: "single",
      incomeRows: [
        {
          type: "income",
          id: "w",
          kind: "income-ordinary-wages-spouse1",
          label: "Salary",
          amount: Number.NaN,
        },
      ],
      pretaxRows: [],
      useItemizedDeductions: false,
      deductionRows: [],
      creditRows: [],
    });
    const clamped = clampTaxFormData(form);
    const wages = clamped.rows.find((row) => row.type === "income");
    expect(wages && wages.type === "income" ? wages.amount : null).toBe(0);
  });
});
