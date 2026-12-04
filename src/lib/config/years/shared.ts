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
export const SAVERS_CONTRIBUTION_LIMIT: Record<FilingStatus, number> = {
  single: 2_000,
  marriedJoint: 4_000,
  marriedSeparate: 2_000,
  headOfHousehold: 2_000,
};

/** Build Form 8880 AGI ceilings from single/joint pairs (MFS mirrors single; HoH uses the HoH row). */
export function buildSaversCreditPhaseout(args: {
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

/** IRS Form 8880 AGI limits for 2024. */
export const SAVERS_CREDIT_2024 = buildSaversCreditPhaseout({
  rate50: { single: 23_000, marriedJoint: 46_000, headOfHousehold: 34_500 },
  rate20: { single: 25_000, marriedJoint: 50_000, headOfHousehold: 37_500 },
  rate10: { single: 38_250, marriedJoint: 76_500, headOfHousehold: 57_375 },
});

/** IRS Form 8880 AGI limits for 2025. */
export const SAVERS_CREDIT_2025 = buildSaversCreditPhaseout({
  rate50: { single: 23_750, marriedJoint: 47_500, headOfHousehold: 35_625 },
  rate20: { single: 25_500, marriedJoint: 51_000, headOfHousehold: 38_250 },
  rate10: { single: 39_500, marriedJoint: 79_000, headOfHousehold: 59_250 },
});

/** IRS Form 8880 AGI limits for 2026. */
export const SAVERS_CREDIT_2026 = buildSaversCreditPhaseout({
  rate50: { single: 24_300, marriedJoint: 48_600, headOfHousehold: 36_450 },
  rate20: { single: 26_100, marriedJoint: 52_200, headOfHousehold: 39_150 },
  rate10: { single: 40_400, marriedJoint: 80_800, headOfHousehold: 60_600 },
});

/** Planning-year copy of 2026 until IRS publishes 2027 Form 8880 figures. */
export const SAVERS_CREDIT_2027 = SAVERS_CREDIT_2026;

/** 2023 Form 8880 AGI limits. */
export const SAVERS_CREDIT_2023 = buildSaversCreditPhaseout({
  rate50: { single: 21_750, marriedJoint: 43_500, headOfHousehold: 32_625 },
  rate20: { single: 23_750, marriedJoint: 47_500, headOfHousehold: 35_625 },
  rate10: { single: 36_500, marriedJoint: 73_000, headOfHousehold: 54_750 },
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
