import { describe, expect, it } from "vitest";
import { getStateYearValues } from "~/lib/config/states/index";
import { evaluateTaxScenario } from "~/lib/tax/calc/taxEvaluation";
import { newIncomeSource } from "~/lib/tax/calc/labeledAmountSource";
import {
  nextFederalSlice,
  nextStateRate,
  ordinaryMarginalFromContext,
  unusedStateDeductions,
  wageMarginalFromContext,
  selfEmploymentMarginalFromContext,
} from "~/lib/tax/calc/marginalRate";
import { scheduleFor } from "~/lib/tax/calc/stateIncomeTax";
import { getTaxYearConfig } from "~/lib/tax/data/accessors.impl";
import type { FilingStatus } from "~/lib/tax/data/types";
import { incomeSourcesToRows, taxFormDataFromParts } from "~/lib/tax/form/factories";
import type { ResidenceState } from "~/lib/tax/form/types";

function scenario(filingStatus: FilingStatus, income: { kind: string; amount: number }[], residenceState?: ResidenceState) {
  const taxData = getTaxYearConfig(2026);
  if (!taxData) throw new Error("missing 2026 config");
  const form = taxFormDataFromParts({
    taxYear: 2026,
    filingStatus,
    residenceState,
    incomeRows: incomeSourcesToRows(income.map((row) => newIncomeSource({ ...row, label: row.kind }))),
    pretaxRows: [],
    useItemizedDeductions: false,
    deductionRows: [],
    creditRows: [],
  });
  return evaluateTaxScenario(form.rows, taxData, filingStatus);
}

describe("ordinary marginal rate", () => {
  it("places a $90k single filer in the 22% band with the published room", () => {
    const slice = ordinaryMarginalFromContext(scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 90_000 }]));
    // Taxable 73,900; 22% runs through 105,700.
    expect(slice).toEqual({ rate: 0.22, room: 31_800 });
  });

  it("keeps the next dollar at 0% while the standard deduction is unused", () => {
    const slice = ordinaryMarginalFromContext(scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 10_000 }]));
    expect(slice).toEqual({ rate: 0, room: 6_100 });
  });

  it("starts the 10% band once the standard deduction is exactly used", () => {
    const slice = ordinaryMarginalFromContext(scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 16_100 }]));
    expect(slice).toEqual({ rate: 0.1, room: 12_400 });
  });

  it("charges 0% ordinary tax on the next wage while the deduction is sitting on long-term gains", () => {
    const slice = ordinaryMarginalFromContext(
      scenario("single", [{ kind: "income-longTermCapGains-longTermCapGains-spouse1", amount: 60_000 }]),
    );
    expect(slice).toEqual({ rate: 0, room: 16_100 });
  });

  it("has no ceiling in the top bracket", () => {
    const slice = nextFederalSlice(
      [
        { upTo: 10_000, rate: 0.1 },
        { upTo: null, rate: 0.37 },
      ],
      10_000,
    );
    expect(slice).toEqual({ rate: 0.37, room: null });
  });
});

describe("nextStateRate", () => {
  const schedule = [
    [0, 0.01],
    [50_000, 0.05],
  ] as const;

  it("uses the next bracket when taxable income sits on a ceiling", () => {
    expect(nextStateRate(schedule, 50_000, 0)).toBe(0.05);
  });

  it("stays at 0% while a state deduction remains", () => {
    expect(nextStateRate(schedule, 0, 2_000)).toBe(0);
  });

  it("taxes the first dollar once that deduction is gone", () => {
    expect(nextStateRate(schedule, 0, 0)).toBe(0.01);
  });

  it("matches California's 9.3% band for a $90k wage", () => {
    const context = scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 90_000 }], "CA");
    const entry = getStateYearValues(2026)?.CA;
    if (!entry) throw new Error("missing CA rules");
    expect(
      nextStateRate(scheduleFor(entry, "single"), context.state.taxableIncome, unusedStateDeductions(context)),
    ).toBe(0.093);
  });
});

describe("wageMarginalFromContext", () => {
  it("adds employee Social Security and Medicare to the federal ordinary rate", () => {
    const context = scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 90_000 }]);
    expect(wageMarginalFromContext(context)).toBeCloseTo(0.22 + 0.062 + 0.0145, 5);
  });

  it("includes California's next-dollar rate for a CA wage earner", () => {
    const context = scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 90_000 }], "CA");
    expect(wageMarginalFromContext(context)).toBeCloseTo(0.22 + 0.093 + 0.062 + 0.0145, 5);
  });

  it("drops Social Security once spouse-1 FICA wages reach the wage base", () => {
    const context = scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 200_000 }]);
    // At the Additional Medicare threshold, the next dollar also picks up the 0.9% surtax.
    expect(wageMarginalFromContext(context)).toBeCloseTo(
      ordinaryMarginalFromContext(context).rate + 0.0145 + 0.009,
      5,
    );
  });
});

describe("selfEmploymentMarginalFromContext", () => {
  it("adds SECA on 92.35% of the next dollar to the federal ordinary rate", () => {
    const context = scenario("single", [
      { kind: "income-ordinary-selfEmployment-selfEmployment-spouse1", amount: 50_000 },
    ]);
    const factor = 0.9235;
    expect(selfEmploymentMarginalFromContext(context)).toBeCloseTo(
      ordinaryMarginalFromContext(context).rate + 0.124 * factor + 0.029 * factor,
      5,
    );
  });

  it("is zero when there is no self-employment income", () => {
    const context = scenario("single", [{ kind: "income-ordinary-wages-spouse1", amount: 90_000 }]);
    expect(selfEmploymentMarginalFromContext(context)).toBe(0);
  });
});
