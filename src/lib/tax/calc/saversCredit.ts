import type { FilingStatus } from "~/lib/tax/data/types";

/** Form 8880–style AGI ceilings for the 50% / 20% / 10% saver's credit rates. */
export type SaversCreditPhaseout = {
  /** AGI at or below this amount qualifies for the 50% rate. */
  rate50UpTo: Record<FilingStatus, number>;
  /** AGI at or below this amount (and above rate50) qualifies for 20%. */
  rate20UpTo: Record<FilingStatus, number>;
  /** AGI at or below this amount (and above rate20) qualifies for 10%. Above → 0%. */
  rate10UpTo: Record<FilingStatus, number>;
  /** Eligible contribution base used to cap the credit (rate × this limit). */
  contributionLimit: Record<FilingStatus, number>;
};

export function saversCreditRate(agi: number, filingStatus: FilingStatus, phaseout: SaversCreditPhaseout): number {
  const magi = Math.max(0, agi);
  if (magi <= phaseout.rate50UpTo[filingStatus]) return 0.5;
  if (magi <= phaseout.rate20UpTo[filingStatus]) return 0.2;
  if (magi <= phaseout.rate10UpTo[filingStatus]) return 0.1;
  return 0;
}

/**
 * Apply Form 8880 AGI tiers to a user-entered saver's credit.
 * The entry is treated as a claimed credit and capped at rate × contribution limit for the AGI band
 * (so a correct low-AGI entry is unchanged; high-AGI phantom credits go to zero).
 */
export function applySaversCreditPhaseout(args: {
  enteredCredit: number;
  agi: number;
  filingStatus: FilingStatus;
  phaseout: SaversCreditPhaseout;
}): number {
  const entered = Math.max(0, args.enteredCredit);
  if (entered <= 0) return 0;
  const rate = saversCreditRate(args.agi, args.filingStatus, args.phaseout);
  if (rate <= 0) return 0;
  const maxCredit = rate * args.phaseout.contributionLimit[args.filingStatus];
  return Math.min(entered, maxCredit);
}
