import type { TaxEvaluationContext } from "~/lib/tax/calc/taxEvaluation";
import type { FederalTaxBracket } from "~/lib/tax/data/types";
import type { StateBracketRow } from "~/lib/config/states/types";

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
