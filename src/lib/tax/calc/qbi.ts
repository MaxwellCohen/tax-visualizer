/**
 * Simplified §199A qualified business income deduction for Schedule C–style
 * self-employment income. Ignores SSTB, W-2 wage, and UBIA limitations and their phase-ins.
 */
export function qualifiedBusinessIncomeDeduction(args: {
  selfEmploymentIncome: number;
  selfEmploymentDeduction: number;
  /** Taxable income after the standard/itemized deduction, before QBI. */
  taxableIncomeBeforeQbi: number;
  /** Preferential long-term gains / qualified dividends in that taxable income. */
  netCapitalGainInTaxableIncome: number;
}): number {
  const qbi = Math.max(0, args.selfEmploymentIncome - Math.max(0, args.selfEmploymentDeduction));
  if (qbi <= 0) return 0;
  const taxableBeforeQbi = Math.max(0, args.taxableIncomeBeforeQbi);
  const ordinaryForLimit = Math.max(0, taxableBeforeQbi - Math.max(0, args.netCapitalGainInTaxableIncome));
  return Math.min(0.2 * qbi, 0.2 * ordinaryForLimit);
}
