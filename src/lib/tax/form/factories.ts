import type {
  IncomeSource,
  PretaxBenefitSource,
} from "~/lib/tax/calc/types";
import { parseDeductionChoice, type DeductionChoice } from "~/lib/tax/calc/deductionChoice";
import type { FilingStatus } from "~/lib/tax/data/types";
import {
  DEFAULT_FEDERAL_CREDIT_KIND,
  DEFAULT_INCOME_KIND,
  DEFAULT_ITEMIZED_DEDUCTION_KIND,
  DEFAULT_PRETAX_BENEFIT_KIND,
} from "~/lib/config/taxPage/inputKindKeys";
import type {
  ResidenceState,
  TaxFormCreditRow,
  TaxFormData,
  TaxFormDeductionRow,
  TaxFormIncomeRow,
  TaxFormPretaxRow,
} from "~/lib/tax/form/types";

function newId(prefix: string): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return crypto.randomUUID();
  }
  return `${prefix}-${Math.random().toString(36).slice(2)}`;
}

export function newIncomeRow(overrides?: Partial<Omit<TaxFormIncomeRow, "type">>): TaxFormIncomeRow {
  return {
    type: "income",
    id: newId("inc"),
    kind: DEFAULT_INCOME_KIND,
    label: "",
    amount: 0,
    ...overrides,
  };
}

export function newPretaxRow(overrides?: Partial<Omit<TaxFormPretaxRow, "type">>): TaxFormPretaxRow {
  return {
    type: "pretax",
    id: newId("ptx"),
    kind: DEFAULT_PRETAX_BENEFIT_KIND,
    label: "",
    amount: 0,
    ...overrides,
  };
}

export function newDeductionRow(overrides?: Partial<Omit<TaxFormDeductionRow, "type">>): TaxFormDeductionRow {
  return {
    type: "deduction",
    id: newId("itm"),
    kind: DEFAULT_ITEMIZED_DEDUCTION_KIND,
    label: "",
    amount: 0,
    ...overrides,
  };
}

export function newCreditRow(overrides?: Partial<Omit<TaxFormCreditRow, "type">>): TaxFormCreditRow {
  return {
    type: "credit",
    id: newId("crd"),
    kind: DEFAULT_FEDERAL_CREDIT_KIND,
    label: "",
    amount: 0,
    ...overrides,
  };
}

/** Pretax benefit list as form rows */
export function pretaxSourcesToRows(sources: PretaxBenefitSource[]): TaxFormPretaxRow[] {
  return sources.map((s) => ({ type: "pretax" as const, ...s }));
}

export function incomeSourcesToRows(sources: IncomeSource[]): TaxFormIncomeRow[] {
  return sources.map((s) => ({ type: "income" as const, ...s }));
}



/** Canonical row order: settings (year, filing, state), incomes, pretax, itemized toggle, deductions, credits */
export function taxFormDataFromParts(args: {
  taxYear: number;
  filingStatus: FilingStatus;
  residenceState?: ResidenceState;
  qualifyingChildren?: number;
  otherDependents?: number;
  incomeRows: TaxFormIncomeRow[];
  pretaxRows: TaxFormPretaxRow[];
  useItemizedDeductions: DeductionChoice | boolean;
  deductionRows: TaxFormDeductionRow[];
  creditRows: TaxFormCreditRow[];
}): TaxFormData {
  return {
    rows: [
      { type: "setting", id: "taxYear", value: args.taxYear },
      { type: "setting", id: "filingStatus", value: args.filingStatus },
      { type: "setting", id: "residenceState", value: args.residenceState ?? "none" },
      { type: "setting", id: "qualifyingChildren", value: args.qualifyingChildren ?? 0 },
      { type: "setting", id: "otherDependents", value: args.otherDependents ?? 0 },
      ...args.incomeRows,
      ...args.pretaxRows,
      {
        type: "setting",
        id: "useItemizedDeductions",
        value: parseDeductionChoice(args.useItemizedDeductions),
      },
      ...args.deductionRows,
      ...args.creditRows,
    ],
  };
}
