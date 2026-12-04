# Domain context (tax visualizer)

Vocabulary for the tax page pipeline and UI. For the full **ConfigItem** inventory, see [docs/tax-config-items.md](docs/tax-config-items.md). For Sankey edge semantics, see [docs/sankey-links.md](docs/sankey-links.md).

## Core terms

- **Tax year config** — Year-scoped numbers and limits loaded from bundled year values (`TaxYearConfig`); not user input.
- **Line item** — A user-editable money row in the form: income, pretax payroll benefit, itemized-style deduction, or credit. Implemented as typed rows in `TaxFormData.rows` (see `src/lib/tax/form/types.ts`).
- **ConfigItem** — One row in the ordered tax-page **registry**: may define a line-item `input`, a `calculate` pipeline step, Sankey/Mekko placement, and summary metadata. Composed type: identity + tax input slice + chart slice + pipeline slice (`src/lib/config/taxPage/types.ts`).
- **Registry / assembly phases** — `getConfigItems` builds the full ordered list by concatenating named **phases** (`TAX_PAGE_REGISTRY_PHASES` in `src/lib/config/taxPage/taxPage.config.ts`). Order matters for the calculation graph.
- **Tax evaluation context** — Result of one `evaluateTaxScenario` pass (`TaxEvaluationContext` in `src/lib/tax/calc/taxEvaluation.ts`): payroll, SE, deductions, QBI, buckets, credits applied, FIT, net investment income tax, state income tax, take-home. Built once per form evaluation. NIIT uses the year config's `niit` rate and MAGI thresholds on short-term gains, long-term gains, and other ordinary income. QBI is a simplified 20% of SE income after half-SE tax.
- **State year values** — Per-year state income tax rules for all 50 states + DC (`src/lib/config/states/STATE_VALUES_<year>.ts`): brackets, standard deduction (or `"federal"`), flat exemptions or exemption credits, and federal-tax deductibility caps. Sourced from Tax Foundation's January 1 tables plus commented retroactive changes. Phaseouts, other state credits, and local taxes are out of scope. Selected via the `residenceState` setting row (`"none"` = no state tax).
- **Calculated config** — Each `ConfigItem` plus `computedValue` from running `calculate` over current form rows (`calculateAllConfigValues` in `src/lib/tax/calc/calculateTaxes.ts`). Primary numeric **seam** for charts and summary.
- **Scenario** — Serialized `TaxFormData` (for example URL search param); see `src/lib/tax/scenario/`.

## Seams (where behavior is meant to change without edits elsewhere)

- **Registry factories** — Add or change a `ConfigItem` by editing the appropriate factory under `src/lib/config/taxPage/` and keeping ids unique.
- **calculate pipeline** — All computed dollars flow through `calculateAllConfigValues`; favor tests at this boundary. `calculateAllConfigValues` calls `evaluateTaxScenario` once and passes the shared **tax evaluation context** into each `CalculateFn`. Implementations must read `context` fields only — they must not call `evaluateTaxScenario` (or other re-entrant adapters). _Avoid_: per-item re-evaluation helpers such as the former `taxCalculations.ts` pass-throughs.
- **Sankey layout** — Pure builder `buildSankeyLayoutFromCalculatedConfig` (`src/lib/tax/charts/buildSankeyLayout.ts`) separates layout from Solid rendering. Live edge/node catalog: `src/lib/tax/charts/sankeyTopology.ts` (authoritative; factory `sankey:` blocks are transitional and stripped at assembly).
- **Withholding page** — `/withholding` reuses `calculateAllConfigValues` and reads `federalIncomeTax` (post-credit net liability); paycheck math lives in `src/lib/tax/withholding/` and does not add registry phases. State income tax is not part of federal withholding.
- **State income tax** — `calculateStateIncomeTax` (`src/lib/tax/calc/stateIncomeTax.ts`) runs after federal tax (some states deduct it) and is exposed as `context.state` / `context.stateIncomeTax`. Adding a year means adding a `STATE_VALUES_<year>.ts` file and registering it in `src/lib/config/states/index.ts`.
