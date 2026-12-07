/** Plain-text About copy shared by the About page components and `llms-full.txt`. */

export const MODELED = [
  "Federal ordinary income tax brackets for supported filing statuses and tax years.",
  "Long-term capital gains and qualified dividends using 0% / 15% / 20% bands stacked on ordinary taxable income. Short-term and long-term capital losses (entered as negative amounts) net against gains; a leftover net loss offsets other ordinary income up to $3,000 ($1,500 if married filing separately). Prior-year capital loss carryforward can be entered; unused loss is shown for next year.",
  "Employee payroll taxes on W-2 wages, including Social Security wage-base limits and Additional Medicare thresholds.",
  "Self-employment tax on Schedule C–style income, with the deductible half of SE tax, plus a simplified §199A qualified business income deduction (20% of SE income after that half-SE adjustment, limited to 20% of ordinary taxable income; specified-service / wage / UBIA limits are not modeled).",
  "Nonrefundable federal credits entered by the user (or child/other-dependent defaults), capped against income tax. The child tax credit and credit for other dependents use the MAGI phaseout ($50 per $1,000 over $200,000 / $400,000 joint). The saver's credit uses Form 8880 AGI rate tiers (50% / 20% / 10% / 0%).",
  "Pre-tax payroll benefits, standard deductions, and a single user-entered itemized deduction amount, with an optional auto mode that picks whichever deduction is larger.",
  "State income tax for all 50 states and DC: state brackets on federal AGI after the state standard deduction and flat personal / dependent exemptions (or exemption credits), plus capped federal-tax deductions where a state allows them.",
  "Net investment income tax (Form 8960): 3.8% of the lesser of modeled investment income and MAGI over the statutory threshold. Investment income here is short-term gains, long-term gains, qualified dividends, and other ordinary income. Wages and self-employment income are excluded.",
];

export const OMITTED = [
  "Local and city income taxes, state credits and phaseouts, state-specific income adjustments and itemized deductions, and special regimes such as Washington’s capital gains tax.",
  "Other credit phaseouts, refundable Additional CTC / earned income tests, AMT, §199A specified-service / W-2 wage / UBIA limitations, and other specialized regimes.",
  "Employer-side payroll taxes and full W-4 / state withholding worksheets (see the simplified paycheck estimator on Withholding).",
  "Multi-year automatic carryforward chaining, collectibles gains, unrecaptured section 1250 gain, and other special capital-gain rates.",
];

export const ASSUMPTIONS = [
  "Payroll pretax (401(k), HSA, FSA) applies to that spouse’s W-2 wages; deductible IRA can reduce self-employment income.",
  "Deductions are applied to ordinary income first and then to long-term gains.",
  "The charts show teaching-oriented flows and slices, not a literal Form 1040 line order.",
  "Planning-year figures may be directional before final IRS guidance is published.",
  "State rules come from Tax Foundation’s January 1 tables plus known retroactive changes. Married-separate and head-of-household filers use a state’s single schedule unless the state follows the federal standard deduction.",
  "The net investment income tax uses this model's AGI and does not subtract Form 8960 investment expenses.",
];

export const PROVENANCE =
  "The supported tax years in the app are sourced from federal bracket, deduction, long-term capital-gain, and payroll-tax tables encoded in the app itself. Final-year values reflect published inflation adjustments; planning-year values are labeled in the interface so you can distinguish them from final filing guidance.";

export const GLOSSARY = [
  {
    term: "Next ordinary dollar",
    definition:
      "The federal income-tax rate on one more dollar of ordinary income, and how much income is still taxed at that rate. It is 0% while the standard or itemized deduction still absorbs that dollar.",
  },
  {
    term: "Next W-2 dollar",
    definition:
      "Combined tax on one more dollar of spouse-1 W-2 wages: federal ordinary income tax, state income tax, employee Social Security while under that spouse's wage base, Medicare, and Additional Medicare when household Medicare compensation is already over the threshold.",
  },
  {
    term: "Next 1099 dollar",
    definition:
      "Combined tax on one more dollar of spouse-1 self-employment income: SECA on 92.35¢ of that dollar (Social Security while under the wage base, Medicare, and Additional Medicare when already over the threshold), plus federal and state income tax on what is left after deducting half of that SE tax (and, for federal tax, the 20% QBI deduction).",
  },
  {
    term: "Effective tax rate",
    definition:
      "In this app: federal income tax, including the net investment income tax, plus state income tax, divided by total income. Payroll tax is not included.",
  },
  {
    term: "Take-home pay",
    definition: "Gross income minus modeled pre-tax benefits, federal and state income tax, and payroll tax.",
  },
  {
    term: "Ordinary taxable income",
    definition: "Wages, other ordinary income, and short-term gains remaining after modeled deductions.",
  },
  {
    term: "Long-term taxable income",
    definition: "Long-term capital gains remaining after any deduction that is left over after reducing ordinary income.",
  },
];

export const DISCLAIMER =
  "For education only, not tax advice. If you need filing guidance for a real return, consult a qualified CPA, enrolled agent, or tax attorney.";
