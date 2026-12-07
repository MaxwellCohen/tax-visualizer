import type { FilingStatus } from "~/lib/tax/data/types";

const ORDINARY_RATES = [0.10, 0.12, 0.22, 0.24, 0.32, 0.35, 0.37];

export const THRESHOLDS_200K_250K_125K_200K: Record<FilingStatus, number> = {
  single: 200000,
  marriedJoint: 250000,
  marriedSeparate: 125000,
  headOfHousehold: 200000,
};

/** Child tax credit / credit for other dependents MAGI phaseout (TCJA thresholds). */
export const THRESHOLDS_200K_400K_200K_200K: Record<FilingStatus, number> = {
  single: 200000,
  marriedJoint: 400000,
  marriedSeparate: 200000,
  headOfHousehold: 200000,
};

/** Form 8880 contribution base for the saver's credit (per return). */
const SAVERS_CONTRIBUTION_LIMIT: Record<FilingStatus, number> = {
  single: 2_000,
  marriedJoint: 4_000,
  marriedSeparate: 2_000,
  headOfHousehold: 2_000,
};

/** Build Form 8880 AGI ceilings from single/joint pairs (MFS mirrors single; HoH uses the HoH row). */
function buildSaversCreditPhaseout(args: {
  rate50: { single: number; marriedJoint: number; headOfHousehold: number };
  rate20: { single: number; marriedJoint: number; headOfHousehold: number };
  rate10: { single: number; marriedJoint: number; headOfHousehold: number };
}) {
  const status = (
    single: number,
    marriedJoint: number,
    headOfHousehold: number,
  ): Record<FilingStatus, number> => ({
    single,
    marriedJoint,
    marriedSeparate: single,
    headOfHousehold,
  });
  return {
    rate50UpTo: status(args.rate50.single, args.rate50.marriedJoint, args.rate50.headOfHousehold),
    rate20UpTo: status(args.rate20.single, args.rate20.marriedJoint, args.rate20.headOfHousehold),
    rate10UpTo: status(args.rate10.single, args.rate10.marriedJoint, args.rate10.headOfHousehold),
    contributionLimit: { ...SAVERS_CONTRIBUTION_LIMIT },
  };
}

/** 2023 limits: IRS Notice 2022-55. */
export const SAVERS_CREDIT_2023 = buildSaversCreditPhaseout({
  rate50: { single: 21_750, marriedJoint: 43_500, headOfHousehold: 32_625 },
  rate20: { single: 23_750, marriedJoint: 47_500, headOfHousehold: 35_625 },
  rate10: { single: 36_500, marriedJoint: 73_000, headOfHousehold: 54_750 },
});

/** 2024 limits: IRS Notice 2023-75. */
export const SAVERS_CREDIT_2024 = buildSaversCreditPhaseout({
  rate50: { single: 23_000, marriedJoint: 46_000, headOfHousehold: 34_500 },
  rate20: { single: 25_000, marriedJoint: 50_000, headOfHousehold: 37_500 },
  rate10: { single: 38_250, marriedJoint: 76_500, headOfHousehold: 57_375 },
});

/** 2025 limits: IRS Notice 2024-80. */
export const SAVERS_CREDIT_2025 = buildSaversCreditPhaseout({
  rate50: { single: 23_750, marriedJoint: 47_500, headOfHousehold: 35_625 },
  rate20: { single: 25_500, marriedJoint: 51_000, headOfHousehold: 38_250 },
  rate10: { single: 39_500, marriedJoint: 79_000, headOfHousehold: 59_250 },
});

/** 2026 limits: IRS Notice 2025-67. */
export const SAVERS_CREDIT_2026 = buildSaversCreditPhaseout({
  rate50: { single: 24_250, marriedJoint: 48_500, headOfHousehold: 36_375 },
  rate20: { single: 26_250, marriedJoint: 52_500, headOfHousehold: 39_375 },
  rate10: { single: 40_250, marriedJoint: 80_500, headOfHousehold: 60_375 },
});

/**
 * 2027 §25B limits: IRS Notice 2026-66. From 2027 the §25B credit only covers ABLE
 * contributions; retirement contributions get the §6433 Saver's Match (a deposit into the
 * account, not a credit against tax), which is not modeled.
 */
export const SAVERS_CREDIT_2027 = buildSaversCreditPhaseout({
  rate50: { single: 25_000, marriedJoint: 50_000, headOfHousehold: 37_500 },
  rate20: { single: 27_000, marriedJoint: 54_000, headOfHousehold: 40_500 },
  rate10: { single: 41_500, marriedJoint: 83_000, headOfHousehold: 62_250 },
});

export function buildBrackets(
  single: number[],
  marriedJoint: number[],
  marriedSeparate: number[],
  headOfHousehold: number[],
): Record<FilingStatus, { upTo: number | null; rate: number }[]> {
  return {
    single: ordinaryBrackets(single),
    marriedJoint: ordinaryBrackets(marriedJoint),
    marriedSeparate: ordinaryBrackets(marriedSeparate),
    headOfHousehold: ordinaryBrackets(headOfHousehold),
  };
}

export function buildLtcgBrackets(
  single: [number, number],
  marriedJoint: [number, number],
  marriedSeparate: [number, number],
  headOfHousehold: [number, number],
) {
  return [
    { filingStatus: "single" as const, brackets: ltcgBrackets(single) },
    { filingStatus: "marriedJoint" as const, brackets: ltcgBrackets(marriedJoint) },
    { filingStatus: "marriedSeparate" as const, brackets: ltcgBrackets(marriedSeparate) },
    { filingStatus: "headOfHousehold" as const, brackets: ltcgBrackets(headOfHousehold) },
  ];
}

function ordinaryBrackets(upTos: number[]): { upTo: number | null; rate: number }[] {
  const brackets: { upTo: number | null; rate: number }[] = upTos.map((upTo, i) => ({
    upTo,
    rate: ORDINARY_RATES[i],
  }));
  return brackets.concat([{ upTo: null, rate: 0.37 }]);
}

function ltcgBrackets(thresholds: [number, number]) {
  return [
    { upTo: thresholds[0], rate: 0 },
    { upTo: thresholds[1], rate: 0.15 },
    { upTo: null, rate: 0.20 },
  ];
}
