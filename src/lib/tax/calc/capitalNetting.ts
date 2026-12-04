import type { FilingStatus } from "~/lib/tax/data/types";

export type CapitalNettingResult = {
  /** Short-term character net gain after netting against long-term losses. */
  ordinaryCapitalGains: number;
  /** Long-term character net gain after netting against short-term losses. */
  preferentialCapitalGains: number;
  /** Net capital loss allowed against other ordinary income ($3,000, or $1,500 MFS). */
  capitalLossDeduction: number;
  /** Net capital loss beyond the annual ordinary-income offset. Not carried forward in this model. */
  unusedCapitalLoss: number;
};

/** Annual Schedule D limit on net capital loss deducted from other income. */
export function capitalLossDeductionLimit(filingStatus: FilingStatus): number {
  return filingStatus === "marriedSeparate" ? 1_500 : 3_000;
}

/**
 * Net short-term and long-term capital results the way Schedule D does for this teaching model:
 * opposite-sign years cancel, same-sign years keep their character, and a net loss offsets other
 * ordinary income only up to the annual limit.
 */
export function netCapitalGains(
  shortTerm: number,
  longTerm: number,
  filingStatus: FilingStatus,
): CapitalNettingResult {
  let st = shortTerm;
  let lt = longTerm;
  if (st < 0 && lt > 0) {
    const offset = Math.min(lt, -st);
    lt -= offset;
    st += offset;
  } else if (lt < 0 && st > 0) {
    const offset = Math.min(st, -lt);
    st -= offset;
    lt += offset;
  }

  if (st >= 0 && lt >= 0) {
    return {
      ordinaryCapitalGains: st,
      preferentialCapitalGains: lt,
      capitalLossDeduction: 0,
      unusedCapitalLoss: 0,
    };
  }

  const netLoss = Math.max(0, -(st + lt));
  const capitalLossDeduction = Math.min(capitalLossDeductionLimit(filingStatus), netLoss);
  return {
    ordinaryCapitalGains: 0,
    preferentialCapitalGains: 0,
    capitalLossDeduction,
    unusedCapitalLoss: Math.max(0, netLoss - capitalLossDeduction),
  };
}
