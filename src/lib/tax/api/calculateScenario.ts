import { calculateAllConfigValues, calculatedConfigValuesById } from "~/lib/tax/calc/calculateTaxes";
import { clampTaxFormData } from "~/lib/tax/calc/clamp";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import { scenarioShareUrl } from "~/lib/tax/scenario/readableParams";
import {
  scenarioInputToTaxFormData,
  validateScenarioInput,
  type ScenarioInput,
} from "~/lib/tax/scenario/scenarioInput";

export type ScenarioSummary = {
  input: ScenarioInput;
  /** Annual USD. */
  grossIncome: number;
  preTaxDeductions: number;
  adjustedGrossIncome: number;
  deduction: { type: "standard" | "itemized"; amount: number };
  /** Simplified §199A deduction for self-employment income. */
  qualifiedBusinessIncomeDeduction: number;
  taxableIncome: number;
  federalIncomeTax: number;
  federalCreditsApplied: number;
  stateIncomeTax: number;
  /** Form 8960-style 3.8% surtax. Included in totalTax and take-home; not in federalIncomeTax. */
  netInvestmentIncomeTax: number;
  /** Net capital loss beyond this year's ordinary-income offset; enter as next year's `lossCarryforward`. */
  unusedCapitalLoss: number;
  stateTaxableIncome: number;
  payrollTaxes: {
    socialSecurity: number;
    medicare: number;
    selfEmployment: number;
    total: number;
  };
  totalTax: number;
  takeHomePay: number;
  rates: {
    /** (federal income tax + NIIT + state income tax) / gross income — matches the app's headline rate. */
    effectiveIncomeTaxRate: number;
    /** All modeled taxes (income + payroll + SE) / gross income. */
    effectiveTotalTaxRate: number;
    /** Federal income-tax rate on the next dollar of ordinary income. 0 while a deduction still absorbs it. */
    federalMarginalRate: number;
    /** Ordinary income still taxed at `federalMarginalRate`. Null in the top bracket. */
    federalBracketRoom: number | null;
    /** State income-tax rate on the next dollar of state taxable income. 0 when no state tax applies. */
    stateMarginalRate: number;
    /**
     * Combined tax on the next dollar of spouse-1 W-2 wages (federal ordinary + state + employee
     * Social Security / Medicare / Additional Medicare). 0 when there are no W-2 wages.
     */
    wageMarginalRate: number;
    /**
     * Combined tax on the next dollar of spouse-1 self-employment income: SECA on 92.35% of that
     * dollar, plus federal and state income tax net of the half-SE-tax deduction (and, federally,
     * the 20% QBI deduction). 0 when there is no self-employment income.
     */
    selfEmploymentMarginalRate: number;
  };
  /** Relative app link with readable query params that reproduces this scenario. */
  shareUrl: string;
  warnings: string[];
};

export type CalculateScenarioResult =
  | { ok: true; value: ScenarioSummary }
  | { ok: false; errors: string[] };

const round2 = (n: number) => Math.round(n * 100) / 100;
const round4 = (n: number) => Math.round(n * 10_000) / 10_000;

/** Run a validated scenario through the same `calculateAllConfigValues` pipeline as the UI. */
function summarizeScenario(input: ScenarioInput): ScenarioSummary {
  const taxData = getTaxYearConfig(input.year);
  if (!taxData) throw new Error(`Unsupported tax year ${input.year}`);
  const formData = scenarioInputToTaxFormData(input);
  const clamped = clampTaxFormData(formData);
  const warnings: string[] = [];
  clamped.rows.forEach((row, i) => {
    const before = formData.rows[i];
    if (row.type !== "setting" && before?.type !== "setting" && before && row.amount !== before.amount) {
      warnings.push(`${row.kind} capped to ${row.amount} by combined year limits.`);
    }
  });

  const values = calculatedConfigValuesById(
    calculateAllConfigValues(clamped, taxData, input.filingStatus),
  );
  const v = (id: string) => values.get(id) ?? 0;

  const grossIncome = v("totalIncome");
  const adjustedGrossIncome = Math.max(0, v("wages") + v("longTermCapGains") - v("mekkoSelfEmploymentTaxDeduction"));
  const socialSecurity = v("socialSecurityTax");
  const medicare = v("medicareTax");
  const selfEmployment = v("selfEmploymentTax");
  const payrollTotal = socialSecurity + medicare + selfEmployment;
  const federalIncomeTax = v("federalIncomeTax");
  const stateIncomeTax = v("stateIncomeTax");
  const netInvestmentIncomeTax = v("netInvestmentIncomeTax");
  const totalTax = federalIncomeTax + stateIncomeTax + netInvestmentIncomeTax + payrollTotal;

  return {
    input,
    grossIncome: round2(grossIncome),
    preTaxDeductions: round2(v("pretaxDeductions")),
    adjustedGrossIncome: round2(adjustedGrossIncome),
    deduction: {
      // `standard` config value is 0 while itemizing (including auto that chose itemized).
      type: v("standard") > 0 ? "standard" : "itemized",
      amount: round2(v("mekkoDeductionShieldNet")),
    },
    qualifiedBusinessIncomeDeduction: round2(v("qualifiedBusinessIncomeDeduction")),
    taxableIncome: round2(v("taxableIncome")),
    federalIncomeTax: round2(federalIncomeTax),
    federalCreditsApplied: round2(v("federalTaxCreditsApplied")),
    stateIncomeTax: round2(stateIncomeTax),
    netInvestmentIncomeTax: round2(netInvestmentIncomeTax),
    unusedCapitalLoss: round2(v("unusedCapitalLoss")),
    stateTaxableIncome: round2(v("stateTaxableIncome")),
    payrollTaxes: {
      socialSecurity: round2(socialSecurity),
      medicare: round2(medicare),
      selfEmployment: round2(selfEmployment),
      total: round2(payrollTotal),
    },
    totalTax: round2(totalTax),
    takeHomePay: round2(v("takeHomePay")),
    rates: {
      effectiveIncomeTaxRate: round4(v("effectiveTaxRate")),
      effectiveTotalTaxRate: round4(grossIncome > 0 ? totalTax / grossIncome : 0),
      federalMarginalRate: round4(v("ordinaryMarginalRate")),
      federalBracketRoom: v("ordinaryBracketRoom") > 0 ? round2(v("ordinaryBracketRoom")) : null,
      stateMarginalRate: round4(v("stateMarginalRate")),
      wageMarginalRate: round4(v("wageMarginalRate")),
      selfEmploymentMarginalRate: round4(v("selfEmploymentMarginalRate")),
    },
    shareUrl: scenarioShareUrl(input),
    warnings,
  };
}

/** Validate untrusted input (e.g. a JSON request body) and summarize it. */
export function calculateScenario(raw: unknown): CalculateScenarioResult {
  const validated = validateScenarioInput(raw);
  if (!validated.ok) return validated;
  return { ok: true, value: summarizeScenario(validated.value) };
}
