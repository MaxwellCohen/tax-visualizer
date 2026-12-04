import { describe, expect, it } from "vitest";
import { calculateScenario } from "~/lib/tax/api/calculateScenario";

describe("calculateScenario", () => {
  it("summarizes a single-filer W-2 scenario", () => {
    const result = calculateScenario({ year: 2026, filingStatus: "single", lineItems: { wages: 90_000 } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const s = result.value;
    expect(s.grossIncome).toBe(90_000);
    expect(s.adjustedGrossIncome).toBe(90_000);
    expect(s.deduction).toEqual({ type: "standard", amount: 16_100 });
    expect(s.taxableIncome).toBe(73_900);
    expect(s.federalIncomeTax).toBe(10_970);
    expect(s.stateIncomeTax).toBe(0);
    expect(s.netInvestmentIncomeTax).toBe(0);
    expect(s.payrollTaxes).toEqual({ socialSecurity: 5_580, medicare: 1_305, selfEmployment: 0, total: 6_885 });
    expect(s.totalTax).toBe(17_855);
    expect(s.takeHomePay).toBe(72_145);
    expect(s.rates.federalMarginalRate).toBe(0.22);
    expect(s.rates.federalBracketRoom).toBe(31_800);
    expect(s.rates.wageMarginalRate).toBeCloseTo(0.22 + 0.062 + 0.0145, 5);
    expect(s.rates.effectiveTotalTaxRate).toBeCloseTo(17_855 / 90_000, 4);
    expect(s.shareUrl).toBe("/?year=2026&filingStatus=single&wages=90000");
    expect(s.warnings).toEqual([]);
  });

  it("reports a 10% next dollar once the standard deduction is exactly used", () => {
    const result = calculateScenario({ year: 2026, filingStatus: "single", lineItems: { wages: 16_100 } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rates.federalMarginalRate).toBe(0.1);
    expect(result.value.rates.federalBracketRoom).toBe(12_400);
  });

  it("keeps the next ordinary dollar at 0% under the standard deduction", () => {
    const result = calculateScenario({ year: 2026, filingStatus: "single", lineItems: { wages: 10_000 } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.rates.federalMarginalRate).toBe(0);
    expect(result.value.rates.federalBracketRoom).toBe(6_100);
  });

  it("adds the 3.8% net investment income tax on gains above the threshold", () => {
    const result = calculateScenario({
      year: 2026,
      filingStatus: "single",
      lineItems: { wages: 250_000, ltcg: 40_000 },
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.netInvestmentIncomeTax).toBeCloseTo(1_520, 2);
    expect(result.value.totalTax).toBeCloseTo(
      result.value.federalIncomeTax + result.value.payrollTaxes.total + 1_520,
      2,
    );
    expect(result.value.takeHomePay).toBeCloseTo(250_000 + 40_000 - result.value.totalTax, 2);
  });

  it("adds state income tax for a residence state", () => {
    const result = calculateScenario({ year: 2026, filingStatus: "single", state: "ca", lineItems: { wages: 90_000 } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.value.input.state).toBe("CA");
    expect(result.value.stateIncomeTax).toBeGreaterThan(0);
    expect(result.value.rates.stateMarginalRate).toBe(0.093);
    expect(result.value.totalTax).toBeCloseTo(17_855 + result.value.stateIncomeTax, 2);
    expect(result.value.shareUrl).toContain("state=CA");
  });

  it("rejects invalid input with actionable messages", () => {
    const result = calculateScenario({
      year: 1999,
      filingStatus: "joint",
      state: "ZZ",
      lineItems: { wages: 1 },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.errors.join("\n")).toMatch(/year must be one of 2027, 2026, 2025, 2024, 2023/);
    expect(result.errors.join("\n")).toMatch(/filingStatus must be one of single, marriedJoint/);
    expect(result.errors.join("\n")).toMatch(/state must be "none" or a two-letter code/);
  });

  it("rejects unknown line items, negative amounts, and amounts over caps", () => {
    const result = calculateScenario({
      year: 2026,
      lineItems: { salary: 1, wages: -5, hsa: 1_000_000 },
    });
    expect(result.ok).toBe(false);
    if (result.ok) return;
    const text = result.errors.join("\n");
    expect(text).toMatch(/Unknown line item id\(s\) for single: salary\. Valid ids: wages \(income-ordinary-wages-spouse1\)/);
    expect(text).toMatch(/lineItems\.wages: Cannot be negative/);
    expect(text).toMatch(/lineItems\.hsa: Cannot exceed/);
  });

  it("rejects non-object bodies", () => {
    expect(calculateScenario("nope")).toEqual({ ok: false, errors: ["Body must be a JSON object."] });
  });
});
