import type { CalculatedConfigItem } from "~/lib/tax/calc/calculateTaxes";

/**
 * Federal amount the withholding page targets: net income tax after credits plus the
 * Form 8960 net investment income tax. Both are federal liabilities; W-2 withholding does
 * not cover NIIT, but the year-end refund/owed estimate should.
 */
export function getFederalIncomeTaxLiability(
  calculatedConfig: CalculatedConfigItem[] | null | undefined,
): number | null {
  if (!calculatedConfig) return null;
  const item = calculatedConfig.find((i) => i.id === "federalIncomeTax");
  if (!item) return null;
  const niit =
    calculatedConfig.find((i) => i.id === "netInvestmentIncomeTax")?.computedValue ?? 0;
  return item.computedValue + Math.max(0, niit);
}
