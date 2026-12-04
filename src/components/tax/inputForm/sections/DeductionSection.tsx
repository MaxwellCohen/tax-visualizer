import { For, Show, createMemo } from "solid-js";
import Accordion from "~/components/ui/Accordion";
import { rowsToTaxCalculationInputs } from "~/lib/tax/calc/inputs";
import type { DeductionChoice } from "~/lib/tax/calc/deductionChoice";
import { parseDeductionChoice } from "~/lib/tax/calc/deductionChoice";
import type { TaxFormDeductionRow, TaxFormRow } from "~/lib/tax/form/types";
import { sumLabeledAmountSources } from "~/lib/tax/calc/labeledAmountSource";
import { useConfigItemsForSection } from "~/components/tax/inputForm/hooks/useConfigItemsForSection";
import { itemizedDeductionSelectOptions } from "~/components/tax/inputForm/shared";
import { getFilingStatusFromRows } from "~/lib/tax/calc/inputs";
import { useTaxInputCommitToUrl } from "~/components/tax/inputForm/context/TaxInputCommitUrlContext";
import { useTaxInputForm } from "~/components/tax/inputForm/context/TaxInputFormContext";
import { money } from "~/lib/format/moneyFormat";
import { useStableTypedRowIds } from "~/components/tax/inputForm/hooks/useStableTypedRowIds";
import { settingRowFieldMountKey, settingRowIndex } from "~/lib/tax/form/rows";
import { LineItemsTableBlock } from "~/components/tax/inputForm/sections/LineItemsTableBlock";

const CHOICES: { value: DeductionChoice; label: string }[] = [
  { value: "standard", label: "Standard deduction" },
  { value: "itemized", label: "Itemized deductions" },
  { value: "auto", label: "Better of the two" },
];

function patchDeductionChoice(rows: TaxFormRow[], choice: DeductionChoice): TaxFormRow[] {
  const i = settingRowIndex(rows, "useItemizedDeductions");
  if (i < 0) return rows;
  const r = rows[i];
  if (r.type !== "setting" || r.id !== "useItemizedDeductions") return rows;
  const next = [...rows];
  next[i] = { ...r, value: choice };
  return next;
}

function deductionChoiceFromRows(rows: TaxFormRow[]): DeductionChoice {
  const i = settingRowIndex(rows, "useItemizedDeductions");
  const row = i >= 0 ? rows[i] : undefined;
  if (row?.type === "setting" && row.id === "useItemizedDeductions") {
    return parseDeductionChoice(row.value);
  }
  return "standard";
}

export function DeductionSection() {
  const {
    taxInput,
    setTaxInput,
    standardDeduction,
    itemizedBeatsStandard,
    taxData,
    validationCtx,
    rowActions,
  } = useTaxInputForm();
  const commitToUrl = useTaxInputCommitToUrl();
  const calc = createMemo(() => rowsToTaxCalculationInputs(taxInput().rows));
  const itemizedTotal = () => sumLabeledAmountSources(calc().itemizedDeductions);
  const useItemizedFieldMountKey = createMemo(() =>
    settingRowFieldMountKey(taxInput().rows, "useItemizedDeductions"),
  );
  const deductionChoice = createMemo(() => deductionChoiceFromRows(taxInput().rows));
  const useItemized = createMemo(() => calc().useItemizedDeductions);
  const showItemizedEditor = createMemo(
    () => deductionChoice() === "itemized" || deductionChoice() === "auto",
  );
  const deductionRows = createMemo(() =>
    taxInput().rows.filter((r): r is TaxFormDeductionRow => r.type === "deduction"),
  );
  const deductionRowIds = useStableTypedRowIds(taxInput, "deduction");

  const filingStatus = createMemo(() => getFilingStatusFromRows(taxInput().rows) ?? "single");
  const deductionConfigItems = useConfigItemsForSection(taxData, filingStatus, "deduction");
  const deductionKindOptions = createMemo(() => itemizedDeductionSelectOptions("deduction", deductionConfigItems()));

  const summaryAmount = () => (useItemized() ? itemizedTotal() : standardDeduction());

  const showClearAll = createMemo(() => deductionRows().length > 0);

  return (
    <Accordion
      summary={
        <>
          <h2 class="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-faint-foreground font-heading">
            Deductions
          </h2>
          <span class="text-sm tabular-nums text-muted-foreground">{money.format(summaryAmount())}</span>
        </>
      }
      bodyClass="space-y-4"
    >
      <Show when={useItemizedFieldMountKey()} keyed>
        <fieldset class="space-y-2">
          <legend class="text-sm text-muted-foreground">Which deduction to use</legend>
          <div class="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:gap-4" role="radiogroup" aria-label="Deduction method">
            <For each={CHOICES}>
              {(choice) => (
                <label class="flex cursor-pointer items-center gap-2.5 text-sm text-muted-foreground">
                  <input
                    type="radio"
                    name="deduction-choice"
                    value={choice.value}
                    checked={deductionChoice() === choice.value}
                    onInput={() => {
                      setTaxInput((prev) => ({
                        ...prev,
                        rows: patchDeductionChoice(prev.rows, choice.value),
                      }));
                    }}
                    onBlur={() => {
                      commitToUrl?.();
                    }}
                    class="h-4 w-4 accent-accent"
                  />
                  {choice.label}
                </label>
              )}
            </For>
          </div>
        </fieldset>
      </Show>
      <p class="text-xs leading-relaxed text-muted-foreground">
        Standard deduction for this year and filing status: {money.format(standardDeduction())}.
        <Show when={deductionChoice() === "auto"}>
          {" "}
          Auto is currently using the {useItemized() ? "itemized" : "standard"} deduction
          ({money.format(summaryAmount())}).
        </Show>
      </p>

      <Show when={showItemizedEditor()}>
        <>
          <LineItemsTableBlock
            description={
              <p class="text-xs leading-relaxed text-muted-foreground">
                Choose a Schedule A–style category per line; optional label for your notes. SALT is
                clamped to this year’s cap. Enter medical and mortgage amounts after floors and
                debt limits — those rules are not applied here.
              </p>
            }
            addLabel="Add line"
            onAdd={rowActions.addItemizedDeduction}
            onClearAll={rowActions.clearAllItemizedDeductions}
            showClearAll={showClearAll}
            kindColumnHeader="Category"
            labelColumnHeader="Label (optional)"
            amountColumnHeader="Amount"
            rowType="deduction"
            rowIds={deductionRowIds}
            removeAt={rowActions.removeItemizedDeductionAt}
            taxInput={taxInput}
            setTaxInput={setTaxInput}
            taxData={taxData}
            validationCtx={validationCtx}
            detailVariant="deduction"
            configItems={deductionConfigItems}
            kindDataLabel="Category"
            kindSelectLabel="Deduction category"
            labelPlaceholder="e.g. details, payee"
            kindOptions={deductionKindOptions}
            removeEntity="line"
          />
          <p
            class={`rounded-lg border px-3 py-2 text-xs leading-relaxed ${
              itemizedBeatsStandard()
                ? "border-border bg-accent-muted text-accent"
                : "border-warning-border bg-warning-bg text-warning-text"
            }`}
            role="status"
          >
            {itemizedBeatsStandard()
              ? `Itemized deductions currently exceed the standard deduction by ${money.format(itemizedTotal() - standardDeduction())}.`
              : `Itemized deductions are currently ${money.format(standardDeduction() - itemizedTotal())} below the standard deduction, so the standard deduction would usually produce a lower federal tax bill.`}
          </p>
        </>
      </Show>
    </Accordion>
  );
}
