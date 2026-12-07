/** Ending metrics: take-home pay, federal and state income tax, marginal rates, effective tax rate. */
import {
  ordinaryMarginalFromContext,
  stateMarginalFromContext,
  wageMarginalFromContext,
  selfEmploymentMarginalFromContext,
} from "~/lib/tax/calc/marginalRate";
import type { FilingStatus, TaxYearConfig } from "~/lib/tax/data/types";
import type { ConfigItem } from "../types";

export function makeEndingNodesConfig(_taxData: TaxYearConfig, _filingStatus: FilingStatus): ConfigItem[] {
    return [
        {
            id: "federalPayrollTaxes",
            chartStyle: { fill: "var(--color-chart-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "Federal Payroll", compact: "Federal Payroll" },
            description: "Combined federal payroll taxes from wages and self-employment",
            sankey: {
                node: { row: 2, col: 4 },
            },
        },
        {
            id: "takeHomePay",
            chartRole: "takehome",
            chartStyle: { fill: "var(--color-chart-keep)", stroke: "var(--color-sankey-link-keep)" },
            labels: { default: "Take-Home Pay", compact: "Take-Home Pay" },
            description:
                "Modeled cash after pre-tax deferrals, federal and state income tax, net investment income tax, and payroll taxes",
            sankey: {
                node: { row: 3, col: 4 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.takeHomePay,
            summary: {
                displayOrder: 6,
                format: "currency",
                highlight: true,
            },
        },
        {
            id: "federalIncomeTax",
            chartRole: "tax",
            chartStyle: { fill: "var(--color-chart-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "Federal Income Tax", compact: "Federal Income Tax" },
            description: "Federal income tax on ordinary and LTCG brackets before payroll taxes",
            sankey: {
                node: { row: 4, col: 4 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.federalIncomeTax,
            summary: {
                displayOrder: 4,
                format: "currency",
                highlight: true,
            },
        },
        {
            id: "stateIncomeTax",
            chartRole: "tax",
            chartStyle: { fill: "var(--color-chart-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "State Income Tax", compact: "State Income Tax" },
            description: "State income tax on federal AGI after the state standard deduction and exemptions (no phaseouts, credits, or local tax)",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.stateIncomeTax,
            summary: {
                displayOrder: 4.5,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "netInvestmentIncome",
            chartRole: "income",
            labels: { default: "Net investment income", compact: "Investment income", summary: "Net investment income" },
            description: "Short-term gains, long-term gains, qualified dividends, and other ordinary income. This is the base the 3.8% surtax can reach; wages and self-employment income are left out.",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.netInvestmentIncome,
            summary: {
                displayOrder: 1.9,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "capitalLossDeduction",
            chartRole: "deduction",
            labels: { default: "Capital loss deduction", compact: "Capital loss", summary: "Capital loss deduction" },
            description: "Net capital loss deducted from other ordinary income, capped at $3,000 ($1,500 if married filing separately). Unused loss is not carried forward.",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.metrics.income.capitalLossDeduction,
            summary: {
                displayOrder: 2.5,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "qualifiedBusinessIncomeDeduction",
            chartRole: "deduction",
            labels: {
                default: "Qualified business income deduction",
                compact: "QBI deduction",
                summary: "QBI deduction",
            },
            description:
                "Simplified §199A deduction: 20% of self-employment income after the deductible half of SE tax, limited to 20% of ordinary taxable income. Specified-service, W-2 wage, and UBIA limitations are not modeled.",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.qualifiedBusinessIncomeDeduction,
            summary: {
                displayOrder: 2.7,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "unusedCapitalLoss",
            chartRole: "deduction",
            labels: { default: "Unused capital loss", compact: "Unused loss", summary: "Unused capital loss" },
            description:
                "Net capital loss beyond this year's ordinary-income offset. Enter this amount as next year's prior-year capital loss carryforward to continue the Schedule D chain.",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.metrics.income.unusedCapitalLoss,
            summary: {
                displayOrder: 2.6,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "netInvestmentIncomeTax",
            chartRole: "tax",
            chartStyle: { fill: "var(--color-chart-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "Net Investment Income Tax", compact: "NIIT", summary: "Net investment income tax" },
            description: "3.8% of the lesser of modeled investment income and MAGI over the statutory threshold. Investment expenses on Form 8960 are not subtracted. Not withheld as ordinary income tax.",
            sankey: {
                node: { row: 6, col: 4 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.netInvestmentIncomeTax,
            summary: {
                displayOrder: 4.6,
                format: "currency",
                hideWhenZero: true,
            },
        },

        {
            id: "effectiveTaxRate",
            chartRole: "rate",
            labels: { default: "Effective income-tax rate", compact: "Income-tax rate", summary: "Effective income-tax rate" },
            description: "Federal income tax, including the net investment income tax, plus state income tax, divided by total modeled gross income (excludes payroll and self-employment tax)",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.effectiveTaxRate,
            summary: {
                displayOrder: 7,
                format: "percent",
            },
        },
        {
            id: "ordinaryMarginalRate",
            chartRole: "rate",
            labels: { default: "Next ordinary dollar", compact: "Next ordinary $", summary: "Next ordinary dollar" },
            description: "Federal income-tax rate on the next dollar of ordinary income. 0% while the standard or itemized deduction still absorbs it, including deduction currently applied to long-term gains.",
            calculate: (_inputs, _taxData, _filingStatus, context) => ordinaryMarginalFromContext(context).rate,
            summary: {
                displayOrder: 7.1,
                format: "percent",
            },
        },
        {
            id: "ordinaryBracketRoom",
            chartRole: "rate",
            labels: {
                default: "Ordinary income until next rate",
                compact: "Until next rate",
                summary: "Ordinary income until next rate",
            },
            description: "How much more ordinary income is taxed at the next-dollar rate. Hidden in the top bracket, which has no ceiling.",
            calculate: (_inputs, _taxData, _filingStatus, context) => ordinaryMarginalFromContext(context).room ?? 0,
            summary: {
                displayOrder: 7.2,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "stateMarginalRate",
            chartRole: "rate",
            labels: { default: "Next state dollar", compact: "Next state $", summary: "Next state dollar" },
            description: "State income-tax rate on the next dollar of state taxable income. Hidden when that rate is zero.",
            calculate: (_inputs, _taxData, _filingStatus, context) => stateMarginalFromContext(context),
            summary: {
                displayOrder: 7.3,
                format: "percent",
                hideWhenZero: true,
            },
        },
        {
            id: "wageMarginalRate",
            chartRole: "rate",
            labels: { default: "Next W-2 dollar", compact: "Next W-2 $", summary: "Next W-2 dollar" },
            description:
                "Combined tax on the next dollar of spouse-1 W-2 wages: federal ordinary income tax, state income tax, employee Social Security while under that spouse's wage base, Medicare, and Additional Medicare when household Medicare compensation is already over the threshold. Hidden when there are no W-2 wages.",
            calculate: (_inputs, _taxData, _filingStatus, context) => wageMarginalFromContext(context),
            summary: {
                displayOrder: 7.4,
                format: "percent",
                hideWhenZero: true,
            },
        },
        {
            id: "selfEmploymentMarginalRate",
            chartRole: "rate",
            labels: { default: "Next 1099 dollar", compact: "Next 1099 $", summary: "Next 1099 dollar" },
            description:
                "Combined tax on the next dollar of spouse-1 self-employment income: SECA on 92.35¢ of that dollar (Social Security while under the wage base, Medicare, and Additional Medicare when already over the threshold), plus federal and state income tax on what is left after deducting half of that SE tax (and, for federal tax, the 20% QBI deduction). Hidden when there is no self-employment income.",
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                selfEmploymentMarginalFromContext(context),
            summary: {
                displayOrder: 7.5,
                format: "percent",
                hideWhenZero: true,
            },
        },
    ];
}
