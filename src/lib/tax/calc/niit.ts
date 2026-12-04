import { findScenarioAmountById, type ScenarioMetrics } from "~/lib/tax/calc/scenarioMetrics";
import type { FilingStatus, NiitRules } from "~/lib/tax/data/types";

export type NetInvestmentIncomeTax = {
  /** Short-term gains, long-term gains (including qualified dividends), and other ordinary income. Wages and self-employment are excluded. */
  netInvestmentIncome: number;
  /** Form 8960-style tax: rate × lesser of NII and MAGI over the threshold. */
  tax: number;
};

/**
 * §1411 tax from the year config. MAGI is this model's adjusted gross income.
 * Investment expenses that Form 8960 would allocate against NII are not subtracted.
 */
export function calculateNetInvestmentIncomeTax(args: {
  metrics: ScenarioMetrics;
  filingStatus: FilingStatus;
  adjustedGrossIncome: number;
  rules: NiitRules;
}): NetInvestmentIncomeTax {
  const otherOrdinary = Math.max(0, findScenarioAmountById(args.metrics.rows, "income-ordinary-other"));
  // Net capital losses wipe the capital-gain piece of NII; the $3k ordinary offset is not NII.
  const netInvestmentIncome = Math.max(
    0,
    args.metrics.income.shortTermCapGains + args.metrics.income.longTermCapGains + otherOrdinary,
  );
  const magiOverThreshold = Math.max(
    0,
    args.adjustedGrossIncome - args.rules.magiThreshold[args.filingStatus],
  );
  const base = Math.min(netInvestmentIncome, magiOverThreshold);
  return {
    netInvestmentIncome,
    tax: base * args.rules.rate,
  };
}
