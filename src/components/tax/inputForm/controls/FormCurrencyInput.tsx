import { createSignal } from "solid-js";
import { useTaxInputCommitToUrl } from "~/components/tax/inputForm/context/TaxInputCommitUrlContext";
import { inputClass, parseCurrencyInput } from "~/components/tax/inputForm/shared";

type Props = {
  value: number;
  onInput: (value: number) => void;
  onBlur?: () => void;
  min?: string;
  step?: string;
  /** Allow net capital losses and other signed amounts. */
  allowNegative?: boolean;
  /** When set, used instead of a wrapping `<label>` (e.g. table cells with column headers). */
  ariaLabel?: string;
  error?: string;
  errorId?: string;
};

export function FormCurrencyInput(props: Props) {
  const commitToUrl = useTaxInputCommitToUrl();
  const [draft, setDraft] = createSignal<string | undefined>(undefined);

  const commitValue = (raw: string) => {
    const parsed = raw === "" ? 0 : parseCurrencyInput(raw);
    props.onInput(props.allowNegative ? parsed : Math.max(0, parsed));
  };

  const onBlur = () => {
    const raw = draft();
    if (raw !== undefined) {
      commitValue(raw);
      setDraft(undefined);
    }
    props.onBlur?.();
    commitToUrl?.();
  };

  return (
    <input
      type="text"
      inputmode="decimal"
      autocomplete="off"
      class={`${inputClass} bg-input text-foreground`}
      value={draft() ?? String(props.value)}
      min={props.min ?? (props.allowNegative ? undefined : "0")}
      step={props.step ?? "1"}
      aria-label={props.ariaLabel}
      aria-invalid={props.error ? "true" : undefined}
      aria-describedby={props.error ? props.errorId : undefined}
      onFocus={() => setDraft(String(props.value))}
      onInput={(e) => {
        const raw = e.currentTarget.value;
        setDraft(raw);
        if (raw !== "") commitValue(raw);
      }}
      onBlur={onBlur}
    />
  );
}
