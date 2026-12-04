import type { FilingStatus, FilingStatusRecord } from "~/lib/tax/data/types";

/** $50 of credit for each full or partial $1,000 of MAGI over the threshold. */
export function phaseOutCredit(grossCredit: number, magi: number, threshold: number): number {
  const gross = Math.max(0, grossCredit);
  if (gross === 0) return 0;
  const excess = Math.max(0, magi - threshold);
  if (excess === 0) return gross;
  const steps = Math.ceil(excess / 1_000);
  return Math.max(0, gross - steps * 50);
}

export function childAndOtherDependentCredit(args: {
  qualifyingChildren: number;
  otherDependents: number;
  childCreditPer: number;
  otherDependentCreditPer: number;
  magi: number;
  filingStatus: FilingStatus;
  phaseoutThreshold: FilingStatusRecord<number>;
}): number {
  const gross =
    Math.max(0, args.qualifyingChildren) * Math.max(0, args.childCreditPer) +
    Math.max(0, args.otherDependents) * Math.max(0, args.otherDependentCreditPer);
  return phaseOutCredit(gross, args.magi, args.phaseoutThreshold[args.filingStatus]);
}
