import { describe, expect, it } from "vitest";
import {
  applyHsaHouseholdCap,
  applyPretaxCompensationCaps,
  ficaWagesSpouse1FromRows,
  ficaWagesSpouse2FromRows,
  isSection125PretaxKind,
  selfEmploymentSpouse1FromRows,
  wagesSpouse1FromRows,
} from "~/lib/tax/calc/pretaxCompensation";
import type { TaxFormRow } from "~/lib/tax/form/types";

describe("isSection125PretaxKind", () => {
  it("recognizes cafeteria pretax kinds and skips elective deferrals", () => {
    expect(isSection125PretaxKind("input-pretax-hsa-preTaxHsaSpouse1")).toBe(true);
    expect(isSection125PretaxKind("input-pretax-otherPretax-preTaxHealthFsaSpouse1")).toBe(true);
    expect(isSection125PretaxKind("input-pretax-401K-preTax401kSpouse1")).toBe(false);
  });
});

describe("wage and FICA helpers", () => {
  const rows: TaxFormRow[] = [
    { type: "setting", id: "taxYear", value: 2026 },
    { type: "setting", id: "filingStatus", value: "marriedJoint" },
    {
      type: "income",
      id: "w1",
      kind: "income-ordinary-wages-spouse1",
      label: "Wages 1",
      amount: 80_000,
    },
    {
      type: "income",
      id: "w2",
      kind: "income-ordinary-wages-spouse2",
      label: "Wages 2",
      amount: 40_000,
    },
    {
      type: "income",
      id: "se1",
      kind: "income-ordinary-selfEmployment-selfEmployment-spouse1",
      label: "1099",
      amount: 12_000,
    },
    {
      type: "pretax",
      id: "hsa",
      kind: "input-pretax-hsa-preTaxHsaSpouse1",
      label: "HSA",
      amount: 3_000,
    },
  ];

  it("splits wages and SE by spouse", () => {
    expect(wagesSpouse1FromRows(rows)).toBe(80_000);
    expect(selfEmploymentSpouse1FromRows(rows)).toBe(12_000);
  });

  it("reduces FICA wages by section 125 amounts for that spouse", () => {
    expect(ficaWagesSpouse1FromRows(rows)).toBe(77_000);
    expect(ficaWagesSpouse2FromRows(rows)).toBe(40_000);
  });
});

describe("applyPretaxCompensationCaps", () => {
  it("caps payroll pretax to that spouse's W-2 wages", () => {
    const rows: TaxFormRow[] = [
      {
        type: "income",
        id: "w1",
        kind: "income-ordinary-wages-spouse1",
        label: "Wages",
        amount: 10_000,
      },
      {
        type: "pretax",
        id: "k",
        kind: "input-pretax-401K-preTax401kSpouse1",
        label: "401k",
        amount: 24_000,
      },
    ];
    const capped = applyPretaxCompensationCaps(rows);
    const pretax = capped.find((row) => row.type === "pretax");
    expect(pretax && pretax.type === "pretax" ? pretax.amount : null).toBe(10_000);
  });

  it("caps deductible IRA to wages plus self-employment", () => {
    const rows: TaxFormRow[] = [
      {
        type: "income",
        id: "w1",
        kind: "income-ordinary-wages-spouse1",
        label: "Wages",
        amount: 2_000,
      },
      {
        type: "income",
        id: "se1",
        kind: "income-ordinary-selfEmployment-selfEmployment-spouse1",
        label: "SE",
        amount: 1_000,
      },
      {
        type: "pretax",
        id: "ira",
        kind: "input-pretax-traditionalIra-traditionalIraSpouse1",
        label: "IRA",
        amount: 7_000,
      },
    ];
    const capped = applyPretaxCompensationCaps(rows);
    const ira = capped.find((row) => row.type === "pretax");
    expect(ira && ira.type === "pretax" ? ira.amount : null).toBe(3_000);
  });
});

describe("applyHsaHouseholdCap", () => {
  it("scales household HSA rows down to the family limit", () => {
    const rows: TaxFormRow[] = [
      {
        type: "pretax",
        id: "h1",
        kind: "input-pretax-hsa-preTaxHsaSpouse1",
        label: "HSA 1",
        amount: 5_000,
      },
      {
        type: "pretax",
        id: "h2",
        kind: "input-pretax-hsa-preTaxHsaSpouse2",
        label: "HSA 2",
        amount: 5_000,
      },
    ];
    const capped = applyHsaHouseholdCap(rows, 8_750);
    const amounts = capped
      .filter((row): row is Extract<TaxFormRow, { type: "pretax" }> => row.type === "pretax")
      .map((row) => row.amount);
    expect(amounts.reduce((a, b) => a + b, 0)).toBeCloseTo(8_750, 5);
  });
});
