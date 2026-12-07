import type {
  FederalTaxBracket,
  FilingStatus,
  LongTermCapGainsThresholds,
  TaxYearConfig,
} from "~/lib/tax/data/types";
import type { TaxFormRow } from "~/lib/tax/form/types";
import { childAndOtherDependentCredit } from "~/lib/tax/calc/childTaxCredit";
import { calculateNetInvestmentIncomeTax } from "~/lib/tax/calc/niit";
import { qualifiedBusinessIncomeDeduction } from "~/lib/tax/calc/qbi";
import { applySaversCreditPhaseout } from "~/lib/tax/calc/saversCredit";
import { buildScenarioMetrics, type ScenarioMetrics } from "~/lib/tax/calc/scenarioMetrics";
import { calculateStateIncomeTax, type StateIncomeTaxResult } from "~/lib/tax/calc/stateIncomeTax";

export type PayrollTaxBreakdown = {
  socialSecurityTax: number;
  medicareTax: number;
  total: number;
};

export type TaxBucket = {
  taxBracket?: FederalTaxBracket;
  type: string;
  tax: number;
  keep: number;
  credits: number;
  payrollTax: number;
  remainingIncome: number;
};

export type TaxEvaluationContext = {
  rows: TaxFormRow[];
  taxData: TaxYearConfig;
  filingStatus: FilingStatus;
  metrics: ScenarioMetrics;
  payrollTaxBreakdown: PayrollTaxBreakdown;
  payrollTax: number;
  selfEmploymentTax: number;
  payrollTaxTotal: number;
  selfEmploymentDeduction: number;
  standardDeduction: number;
  itemizedDeductions: number;
  totalDeductions: number;
  ordinaryIncomeAfterPretax: number;
  /** Ordinary after pretax + LTCG − ½ SE: federal AGI and the state starting point. */
  adjustedGrossIncome: number;
  /** Ordinary income taxed at ordinary rates after ½ SE and std/itemized. */
  taxableIncomeAfterDeductions: number;
  /** Preferential LTCG included in taxable income after deductions. */
  ltcgTaxableIncome: number;
  /** Simplified §199A deduction for self-employment income. */
  qualifiedBusinessIncomeDeduction: number;
  /** Federal taxable income (ordinary taxable + LTCG taxable). */
  totalTaxableIncome: number;
  totalCredits: number;
  taxBuckets: TaxBucket[];
  federalTaxCreditsApplied: number;
  federalIncomeTax: number;
  /** Investment income the 3.8% surtax can reach (gains and other ordinary income). */
  netInvestmentIncome: number;
  /** Form 8960-style net investment income tax. Not part of bracket income tax. */
  netInvestmentIncomeTax: number;
  state: StateIncomeTaxResult;
  stateIncomeTax: number;
  takeHomePay: number;
  effectiveTaxRate: number;
};

function calculatePayrollTaxForWages(wages: number, taxData: TaxYearConfig): PayrollTaxBreakdown {
  const taxableWages = Math.max(0, wages);
  const ssTaxable = Math.min(taxableWages, taxData.payroll.socialSecurityWageBase);
  const socialSecurityTax = ssTaxable * taxData.payroll.socialSecurityRate;
  const medicareTax = taxableWages * taxData.payroll.medicareRate;
  return { socialSecurityTax, medicareTax, total: socialSecurityTax + medicareTax };
}

function calculatePayrollTaxBreakdownFromMetrics(
  metrics: ScenarioMetrics,
  taxData: TaxYearConfig,
  filingStatus: FilingStatus,
): PayrollTaxBreakdown {
  const spouseFicaWages =
    filingStatus === "marriedJoint"
      ? [metrics.income.ficaWagesSpouse1, metrics.income.ficaWagesSpouse2]
      : [metrics.income.ficaWagesSpouse1];
  const fromWages = spouseFicaWages
    .map((wages) => calculatePayrollTaxForWages(wages, taxData))
    .reduce(
      (sum, spouseTax) => ({
        socialSecurityTax: sum.socialSecurityTax + spouseTax.socialSecurityTax,
        medicareTax: sum.medicareTax + spouseTax.medicareTax,
        total: sum.total + spouseTax.total,
      }),
      { socialSecurityTax: 0, medicareTax: 0, total: 0 },
    );
  const netSeForMedicare =
    Math.max(0, metrics.income.selfEmployment) * taxData.payroll.selfEmploymentNetEarningsFactor;
  const totalMedicareCompensation =
    spouseFicaWages.reduce((sum, wages) => sum + Math.max(0, wages), 0) + netSeForMedicare;
  const threshold = taxData.payroll.additionalMedicareThreshold[filingStatus];
  const additionalMedicareTax =
    Math.max(0, totalMedicareCompensation - threshold) * taxData.payroll.additionalMedicareRate;
  return {
    socialSecurityTax: fromWages.socialSecurityTax,
    medicareTax: fromWages.medicareTax + additionalMedicareTax,
    total: fromWages.total + additionalMedicareTax,
  };
}

function selfEmploymentTaxForSpouse(
  netSe: number,
  ficaWages: number,
  taxData: TaxYearConfig,
): number {
  const netEarnings = Math.max(0, netSe) * taxData.payroll.selfEmploymentNetEarningsFactor;
  const base = taxData.payroll.socialSecurityWageBase;
  const ssRoom = Math.max(0, base - Math.min(Math.max(0, ficaWages), base));
  const ssTaxable = Math.min(netEarnings, ssRoom);
  const ssTax = ssTaxable * taxData.payroll.selfEmploymentSocialSecurityRate;
  const medicareTax = netEarnings * taxData.payroll.selfEmploymentMedicareRate;
  return ssTax + medicareTax;
}

function calculateSelfEmploymentTaxFromMetrics(
  metrics: ScenarioMetrics,
  taxData: TaxYearConfig,
  filingStatus: FilingStatus,
): number {
  if (filingStatus === "marriedJoint") {
    return (
      selfEmploymentTaxForSpouse(
        metrics.income.selfEmploymentSpouse1,
        metrics.income.ficaWagesSpouse1,
        taxData,
      ) +
      selfEmploymentTaxForSpouse(
        metrics.income.selfEmploymentSpouse2,
        metrics.income.ficaWagesSpouse2,
        taxData,
      )
    );
  }
  return selfEmploymentTaxForSpouse(
    metrics.income.selfEmployment,
    metrics.income.ficaWagesSpouse1,
    taxData,
  );
}

function calculateLtcgTaxTotal(
  taxableLtcg: number,
  thresholds: LongTermCapGainsThresholds,
  filingStatus: FilingStatus,
  baseIncome: number,
): number {
  let totalTax = 0;
  let remaining = Math.max(0, taxableLtcg);
  // Preferential income stacks on top of ordinary taxable income; skip bands already filled.
  let cursor = Math.max(0, baseIncome);

  const bracketSet = thresholds.find((threshold) => threshold.filingStatus === filingStatus);
  if (!bracketSet) {
    throw new Error(`Missing long-term capital gains brackets for filing status: ${filingStatus}`);
  }

  for (const bracket of bracketSet.brackets) {
    if (remaining <= 0) break;
    const upperBound = bracket.upTo ?? Number.POSITIVE_INFINITY;
    if (cursor >= upperBound) continue;
    const room = upperBound - cursor;
    const amountInBracket = Math.min(remaining, room);
    if (amountInBracket > 0) {
      totalTax += amountInBracket * bracket.rate;
      remaining -= amountInBracket;
      cursor += amountInBracket;
    }
  }
  return totalTax;
}

function calculateTaxBucketsFromEvaluation(args: {
  taxData: TaxYearConfig;
  filingStatus: FilingStatus;
  taxFreeAmount: number;
  ordinaryTaxable: number;
  ltcgTaxable: number;
  totalCredits: number;
}): TaxBucket[] {
  const {
    taxData,
    filingStatus,
    taxFreeAmount,
    ordinaryTaxable,
    ltcgTaxable,
    totalCredits,
  } = args;
  const result: TaxBucket[] = [];
  const brackets = taxData.federalBrackets[filingStatus];
  let remainingIncome = ordinaryTaxable;
  let remainingCredits = totalCredits;
  result.push({
    type: "tax-free",
    taxBracket: undefined,
    tax: 0,
    keep: taxFreeAmount,
    credits: 0,
    payrollTax: 0,
    remainingIncome,
  });

  let previousBracketCeiling = 0;
  for (const bracket of brackets) {
    const cumulativeTop = bracket.upTo ?? Number.POSITIVE_INFINITY;
    const sliceCap = Math.max(0, cumulativeTop - previousBracketCeiling);
    const taxableBracketIncome = Math.min(remainingIncome, sliceCap);
    remainingIncome = Math.max(0, remainingIncome - taxableBracketIncome);
    previousBracketCeiling = bracket.upTo ?? previousBracketCeiling;
    const tax = taxableBracketIncome * bracket.rate;
    const keep = Math.max(taxableBracketIncome - tax, 0);
    result.push({
      type: "ordinary",
      taxBracket: bracket,
      tax,
      keep,
      credits: 0,
      payrollTax: 0,
      remainingIncome,
    });
  }

  const ltcgTax = calculateLtcgTaxTotal(
    ltcgTaxable,
    taxData.longTermCapGains,
    filingStatus,
    ordinaryTaxable,
  );
  result.push({
    type: "ltcg",
    tax: ltcgTax,
    keep: Math.max(0, ltcgTaxable - ltcgTax),
    credits: 0,
    payrollTax: 0,
    remainingIncome: 0,
  });

  for (let i = result.length - 1; i >= 0; i--) {
    const bucket = result[i];
    const credits = Math.min(remainingCredits, bucket.tax);
    bucket.credits = Math.max(0, credits);
    bucket.tax = Math.max(0, bucket.tax - credits);
    remainingCredits -= credits;
  }

  return result;
}

export function evaluateTaxScenario(
  rows: TaxFormRow[],
  taxData: TaxYearConfig,
  filingStatus: FilingStatus,
  metrics = buildScenarioMetrics(rows),
): TaxEvaluationContext {
  const payrollTaxBreakdown = calculatePayrollTaxBreakdownFromMetrics(metrics, taxData, filingStatus);
  const payrollTax = payrollTaxBreakdown.total;
  const selfEmploymentTax = calculateSelfEmploymentTaxFromMetrics(metrics, taxData, filingStatus);
  const payrollTaxTotal = payrollTax + selfEmploymentTax;
  const selfEmploymentDeduction = selfEmploymentTax / 2;
  const statutoryStandardDeduction = taxData.standardDeduction[filingStatus];
  const itemizedDeductions = metrics.deductions.totalItemized;
  const chosenDeduction = metrics.useItemizedDeductions
    ? itemizedDeductions
    : statutoryStandardDeduction;
  const ordinaryIncomeAfterPretax = Math.max(
    0,
    metrics.income.ordinary - metrics.pretax.all - metrics.income.capitalLossDeduction,
  );
  const longTermCapGains = Math.max(0, metrics.income.longTermCapGains);
  // IRS-style: reduce combined ordinary + LTCG by deductible ½ SE, then std/itemized.
  const afterHalfSe = Math.max(
    0,
    ordinaryIncomeAfterPretax + longTermCapGains - selfEmploymentDeduction,
  );
  const deductionApplied = Math.min(chosenDeduction, afterHalfSe);
  const taxableIncomeBeforeQbi = afterHalfSe - deductionApplied;
  const ordinaryBeforeQbi = Math.max(0, taxableIncomeBeforeQbi - longTermCapGains);
  const ltcgTaxableIncome = taxableIncomeBeforeQbi - ordinaryBeforeQbi;
  const qbiDeduction = qualifiedBusinessIncomeDeduction({
    selfEmploymentIncome: metrics.income.selfEmployment,
    selfEmploymentDeduction,
    taxableIncomeBeforeQbi,
    netCapitalGainInTaxableIncome: ltcgTaxableIncome,
  });
  const taxableIncomeAfterDeductions = Math.max(0, ordinaryBeforeQbi - qbiDeduction);
  const totalTaxableIncome = taxableIncomeAfterDeductions + ltcgTaxableIncome;
  const taxFreeAmount =
    ordinaryIncomeAfterPretax + longTermCapGains - taxableIncomeBeforeQbi + qbiDeduction;
  const standardDeduction = metrics.useItemizedDeductions ? 0 : statutoryStandardDeduction;
  const totalDeductions = chosenDeduction;
  const dependentCredits = childAndOtherDependentCredit({
    qualifyingChildren: metrics.qualifyingChildren,
    otherDependents: metrics.otherDependents,
    childCreditPer: taxData.federalTaxCreditDefaults.childTaxCredit ?? 0,
    otherDependentCreditPer: taxData.federalTaxCreditDefaults.creditForOtherDependents ?? 0,
    magi: afterHalfSe,
    filingStatus,
    phaseoutThreshold: taxData.childTaxCreditPhaseout,
  });
  const saversCredit = applySaversCreditPhaseout({
    enteredCredit: metrics.credits.retirementSavingsContributions,
    agi: afterHalfSe,
    filingStatus,
    phaseout: taxData.saversCreditPhaseout,
  });
  const totalCredits =
    dependentCredits + metrics.credits.education + saversCredit + metrics.credits.other;
  const taxBuckets = calculateTaxBucketsFromEvaluation({
    taxData,
    filingStatus,
    taxFreeAmount,
    ordinaryTaxable: taxableIncomeAfterDeductions,
    ltcgTaxable: ltcgTaxableIncome,
    totalCredits,
  });
  const federalTaxCreditsApplied = taxBuckets.reduce((sum, bucket) => sum + bucket.credits, 0);
  const federalIncomeTax = taxBuckets.reduce((sum, bucket) => sum + bucket.tax, 0);
  const niit = calculateNetInvestmentIncomeTax({
    metrics,
    filingStatus,
    adjustedGrossIncome: afterHalfSe,
    rules: taxData.niit,
  });
  const state = calculateStateIncomeTax({
    residenceState: metrics.residenceState,
    taxYear: metrics.taxYear,
    filingStatus,
    federalAgi: afterHalfSe,
    dependents: metrics.qualifyingChildren + metrics.otherDependents,
    federalStandardDeduction: statutoryStandardDeduction,
    federalDeductionClaimed: chosenDeduction,
    federalIncomeTax,
  });
  const stateIncomeTax = state.tax;
  const takeHomePay =
    metrics.income.total -
    metrics.pretax.all -
    federalIncomeTax -
    stateIncomeTax -
    niit.tax -
    payrollTaxTotal;
  const effectiveTaxRate =
    metrics.income.total > 0
      ? (federalIncomeTax + niit.tax + stateIncomeTax) / metrics.income.total
      : 0;

  return {
    rows,
    taxData,
    filingStatus,
    metrics,
    payrollTaxBreakdown,
    payrollTax,
    selfEmploymentTax,
    payrollTaxTotal,
    selfEmploymentDeduction,
    standardDeduction,
    itemizedDeductions,
    totalDeductions,
    ordinaryIncomeAfterPretax,
    adjustedGrossIncome: afterHalfSe,
    taxableIncomeAfterDeductions,
    ltcgTaxableIncome,
    qualifiedBusinessIncomeDeduction: qbiDeduction,
    totalTaxableIncome,
    totalCredits,
    taxBuckets,
    federalTaxCreditsApplied,
    federalIncomeTax,
    netInvestmentIncome: niit.netInvestmentIncome,
    netInvestmentIncomeTax: niit.tax,
    state,
    stateIncomeTax,
    takeHomePay,
    effectiveTaxRate,
  };
}

export function findOrdinaryTaxBucketByRate(
  context: TaxEvaluationContext,
  rate: number,
): TaxBucket | undefined {
  return context.taxBuckets.find((bucket) => bucket.type === "ordinary" && bucket.taxBracket?.rate === rate);
}

export function sumTaxBucketsByType(
  context: TaxEvaluationContext,
  type: string,
  select: (bucket: TaxBucket) => number,
): number {
  return context.taxBuckets.reduce((sum, bucket) => bucket.type === type ? sum + select(bucket) : sum, 0);
}
