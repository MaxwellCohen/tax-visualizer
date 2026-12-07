import { getStateYearValues } from "~/lib/config/states/index";
import type { StateBracketRow } from "~/lib/config/states/types";
import type { TaxEvaluationContext } from "~/lib/tax/calc/taxEvaluation";
import { scheduleFor } from "~/lib/tax/calc/stateIncomeTax";
import type { FederalTaxBracket } from "~/lib/tax/data/types";

export type MarginalSlice = {
  /** Rate on the next dollar. */
  rate: number;
  /** Dollars still taxed at `rate`. Null when the band has no ceiling. */
  room: number | null;
};

/**
 * Federal income-tax rate on the next dollar of ordinary income.
 * Stays 0% while unused deduction, or deduction currently sitting on long-term gains, still absorbs it.
 */
export function ordinaryMarginalFromContext(context: TaxEvaluationContext): MarginalSlice {
  const ordinaryAfterHalfSe = Math.max(0, context.ordinaryIncomeAfterPretax - context.selfEmploymentDeduction);
  const deductionApplied = Math.min(context.totalDeductions, context.adjustedGrossIncome);
  const deductionOnGains = Math.max(0, deductionApplied - Math.min(deductionApplied, ordinaryAfterHalfSe));
  const unusedDeduction = Math.max(0, context.totalDeductions - deductionApplied);
  const shielded = deductionOnGains + unusedDeduction;
  if (context.taxableIncomeAfterDeductions <= 0 && shielded > 0) {
    return { rate: 0, room: shielded };
  }
  return nextFederalSlice(context.taxData.federalBrackets[context.filingStatus], context.taxableIncomeAfterDeductions);
}

/** Next dollar inside a cumulative federal bracket schedule (`upTo` is the top of the band). */
export function nextFederalSlice(brackets: readonly FederalTaxBracket[], ordinaryTaxable: number): MarginalSlice {
  const taxable = Math.max(0, ordinaryTaxable);
  for (const bracket of brackets) {
    const ceiling = bracket.upTo ?? Number.POSITIVE_INFINITY;
    if (taxable < ceiling) {
      return {
        rate: bracket.rate,
        room: Number.isFinite(ceiling) ? ceiling - taxable : null,
      };
    }
  }
  const top = brackets[brackets.length - 1];
  return { rate: top?.rate ?? 0, room: null };
}

/**
 * State income-tax rate on the next dollar of state taxable income.
 * 0% while an unused state deduction remains, or while income is still below the first taxed threshold.
 */
export function nextStateRate(
  schedule: readonly StateBracketRow[],
  stateTaxable: number,
  unusedDeductions: number,
): number {
  if (stateTaxable <= 0 && unusedDeductions > 0) return 0;
  if (schedule.length === 0) return 0;
  const income = Math.max(0, stateTaxable);
  let rate = 0;
  for (let i = 0; i < schedule.length; i++) {
    const row = schedule[i];
    if (!row) break;
    const [over, bracketRate] = row;
    const nextOver = schedule[i + 1]?.[0] ?? Number.POSITIVE_INFINITY;
    if (income < over) return rate;
    if (income < nextOver) return bracketRate;
    rate = bracketRate;
  }
  return rate;
}

/** State deductions not yet consumed. Zero once state taxable income is positive. */
export function unusedStateDeductions(context: TaxEvaluationContext): number {
  if (context.state.taxableIncome > 0) return 0;
  const shield = context.state.standardDeduction + context.state.exemptions + context.state.federalIncomeTaxDeduction;
  return Math.max(0, shield - context.state.startingIncome);
}

export function stateMarginalFromContext(context: TaxEvaluationContext): number {
  if (context.state.residenceState === "none" || !context.state.modeled) return 0;
  const entry = getStateYearValues(context.metrics.taxYear)?.[context.state.residenceState];
  if (!entry) return 0;
  return nextStateRate(
    scheduleFor(entry, context.filingStatus),
    context.state.taxableIncome,
    unusedStateDeductions(context),
  );
}

function householdMedicareCompensation(context: TaxEvaluationContext): number {
  const { payroll } = context.taxData;
  return (
    context.metrics.income.ficaWagesSpouse1 +
    context.metrics.income.ficaWagesSpouse2 +
    Math.max(0, context.metrics.income.selfEmployment) * payroll.selfEmploymentNetEarningsFactor
  );
}

/**
 * Combined tax on the next dollar of spouse-1 W-2 wages: federal ordinary income tax,
 * state income tax, employee Social Security (while under that spouse's wage base),
 * Medicare, and Additional Medicare when household Medicare compensation is already over the threshold.
 */
export function wageMarginalFromContext(context: TaxEvaluationContext): number {
  if (context.metrics.income.wages <= 0) return 0;
  const { payroll } = context.taxData;
  const federal = ordinaryMarginalFromContext(context).rate;
  const state = stateMarginalFromContext(context);
  const ss =
    context.metrics.income.ficaWagesSpouse1 < payroll.socialSecurityWageBase
      ? payroll.socialSecurityRate
      : 0;
  const medicare = payroll.medicareRate;
  const additionalMedicare =
    householdMedicareCompensation(context) >= payroll.additionalMedicareThreshold[context.filingStatus]
      ? payroll.additionalMedicareRate
      : 0;
  return federal + state + ss + medicare + additionalMedicare;
}

/**
 * Combined tax on the next dollar of spouse-1 self-employment income: SECA on 92.35% of that
 * dollar (Social Security while under the combined wage base, Medicare, and Additional Medicare
 * when household Medicare compensation is already over the threshold), plus federal and state
 * income tax on what the dollar adds to taxable income. Half of the added SE tax is deducted
 * above the line, and the simplified QBI deduction removes 20% of the rest for federal tax.
 */
export function selfEmploymentMarginalFromContext(context: TaxEvaluationContext): number {
  if (context.metrics.income.selfEmployment <= 0) return 0;
  const { payroll } = context.taxData;
  const factor = payroll.selfEmploymentNetEarningsFactor;
  // Mirrors selfEmploymentTaxForSpouse: only joint returns split SE income by spouse.
  const selfEmploymentOnSpouse1Base =
    context.filingStatus === "marriedJoint"
      ? context.metrics.income.selfEmploymentSpouse1
      : context.metrics.income.selfEmployment;
  const combinedSsBase =
    Math.max(0, context.metrics.income.ficaWagesSpouse1) +
    Math.max(0, selfEmploymentOnSpouse1Base) * factor;
  const ss =
    combinedSsBase < payroll.socialSecurityWageBase
      ? payroll.selfEmploymentSocialSecurityRate * factor
      : 0;
  const medicare = payroll.selfEmploymentMedicareRate * factor;
  const additionalMedicare =
    householdMedicareCompensation(context) >= payroll.additionalMedicareThreshold[context.filingStatus]
      ? payroll.additionalMedicareRate * factor
      : 0;
  // Additional Medicare is not part of the deductible half of SE tax.
  const agiPerDollar = 1 - (ss + medicare) / 2;
  // Either QBI limit (20% of QBI, or 20% of ordinary taxable income) grows by 20% of the added AGI.
  const federal = ordinaryMarginalFromContext(context).rate * agiPerDollar * 0.8;
  const state = stateMarginalFromContext(context) * agiPerDollar;
  return federal + state + ss + medicare + additionalMedicare;
}
