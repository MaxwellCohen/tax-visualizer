import { For, createMemo, type Accessor } from "solid-js";
import { getTaxYearFromRows, rowsToTaxCalculationInputs } from "~/lib/tax/calc/inputs";
import type { TaxFormData } from "~/lib/tax/form/types";
import type { ScenarioPreset } from "~/lib/tax/scenario/types";

type Props = {
  presets: ScenarioPreset[];
  taxInput: Accessor<TaxFormData>;
  onApplyPreset: (presetId: string) => void;
};

function taxFormSignature(input: TaxFormData): string {
  return JSON.stringify(rowsToTaxCalculationInputs(input.rows));
}

export function ScenarioToolsPresets(props: Props) {
  const currentSignature = createMemo(() => taxFormSignature(props.taxInput()));
  const presetSignatures = createMemo(() => {
    const year = getTaxYearFromRows(props.taxInput().rows);
    return new Map(props.presets.map((preset) => [preset.id, taxFormSignature(preset.buildInput(year))]));
  });
  const selectedId = createMemo(() => {
    const current = currentSignature();
    for (const [id, signature] of presetSignatures()) {
      if (signature === current) return id;
    }
    return null;
  });

  return (
    <div class="grid gap-3 grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      <For each={props.presets}>
        {(preset) => {
          const selected = () => selectedId() === preset.id;
          return (
            <button
              type="button"
              class={[
                "rounded-lg border border-border-subtle bg-surface-alt p-4 text-left transition-[color,background-color,box-shadow,outline-color]",
                { "outline-2 outline-accent outline-offset-2": selected() },
              ]}
              aria-pressed={selected() ? "true" : "false"}
              onClick={() => props.onApplyPreset(preset.id)}
            >
              <div class="text-[0.65rem] font-semibold uppercase tracking-[0.15em] text-faint-foreground font-heading">
                Preset
              </div>
              <div class="mt-2 text-sm font-semibold text-foreground">{preset.label}</div>
              <p class="mt-1 text-xs leading-relaxed text-muted-foreground">{preset.description}</p>
            </button>
          );
        }}
      </For>
    </div>
  );
}
