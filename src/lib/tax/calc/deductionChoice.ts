/** How the filer chooses between the standard deduction and Schedule A–style itemizing. */
export type DeductionChoice = "standard" | "itemized" | "auto";

export function parseDeductionChoice(value: unknown): DeductionChoice {
  if (value === true || value === "itemized" || value === "1" || value === "yes") return "itemized";
  if (value === "auto") return "auto";
  return "standard";
}

/**
 * Resolve whether the tax engine should itemize.
 * Auto picks itemized when it is at least as large as the statutory standard deduction.
 */
export function resolveUseItemizedDeductions(
  choice: DeductionChoice,
  itemizedTotal: number,
  statutoryStandard: number,
): boolean {
  if (choice === "itemized") return true;
  if (choice === "auto") return Math.max(0, itemizedTotal) >= Math.max(0, statutoryStandard);
  return false;
}
