// fallow-ignore-file code-duplication
/** Deduction-related config nodes: 0% tax brackets (standard/itemized), deduction amounts, mekko slices. */
import type { FilingStatus, TaxYearConfig } from "~/lib/tax/data/types";
import type { ConfigItem } from "../types";
import { takeHomeAllocation } from "~/lib/tax/charts/sankeyMoneyFlow";

export function make0taxIncomeNodesConfig(_taxData: TaxYearConfig, _filingStatus: FilingStatus): ConfigItem[] {
    return [
        {
            id: "standardDeduction",
            chartStyle: { fill: "var(--color-chart-deduction-node)", stroke: "var(--color-sankey-link-keep)" },
            labels: { default: "0% tax", compact: "Standard Ded." },
            description: "Standard deduction you keep. Payroll, state income tax, and NIIT are separate ribbons, so this band is only the dollars that continue to take-home.",
            sankey: {
                node: { row: 3, col: 3 },
                links: [
                    { source: "standardDeduction", target: "takeHomePay", row: 3, col: 3 },
                ],
            },
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                context.metrics.useItemizedDeductions ? 0 : takeHomeAllocation(context).deduction.net,
        },
        {
            id: "itemizedDeductions",
            chartStyle: { fill: "var(--color-chart-deduction-node)", stroke: "var(--color-sankey-link-keep)" },
            labels: { default: "Itemized Deductions", compact: "Itemized Ded." },
            description: "Itemized deductions you keep. Payroll, state income tax, and NIIT are separate ribbons, so this band is only the dollars that continue to take-home.",
            sankey: {
                node: { row: 3, col: 3 },
                links: [
                    { source: "itemizedDeductions", target: "takeHomePay", row: 3, col: 3 },
                ],
            },
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                context.metrics.useItemizedDeductions ? takeHomeAllocation(context).deduction.net : 0,
        },
    ];
}

export function makeDeductionAmountNodesConfig(_taxData: TaxYearConfig, _filingStatus: FilingStatus): ConfigItem[] {
    return [
        {
            id: "ordinaryTaxableIncome",
            chartRole: "income",
            chartStyle: { fill: "var(--color-sankey-node-3)", stroke: "var(--color-sankey-link)" },
            labels: { default: "After pretax", compact: "After pretax", summary: "Ordinary Taxable Income" },
            description: "Ordinary income after payroll pretax and deductible IRA. This bar splits into payroll tax, the deduction you keep, and each tax bracket.",
            sankey: {
                node: { row: 2, col: 2 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                context.taxableIncomeAfterDeductions,
            summary: {
                displayOrder: 1.5,
                format: "currency",
            },
        },
        {
            id: "longTermTaxableIncome",
            chartRole: "income",
            chartStyle: { fill: "var(--color-chart-ltcg)", stroke: "var(--color-sankey-link)" },
            labels: { default: "LTCG Taxable Income", compact: "LTCG Taxable", summary: "Long-Term Capital Gains" },
            description: "Long-term gains flowing to preferential LTCG brackets",
            sankey: {
                node: { row: 3, col: 2 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.ltcgTaxableIncome,
            summary: {
                displayOrder: 1.8,
                format: "currency",
            },
        },
        {
            id: "taxableIncome",
            chartRole: "deduction",
            labels: { default: "Total Taxable Income", compact: "Taxable Income", summary: "Taxable Income" },
            description: "Federal taxable income after deductions (ordinary + LTCG pipeline)",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.totalTaxableIncome,
            summary: {
                displayOrder: 3,
                format: "currency",
            },
        },
        {
            id: "stateTaxableIncome",
            chartRole: "deduction",
            labels: { default: "State Taxable Income", compact: "State Taxable", summary: "State Taxable Income" },
            description: "Federal AGI less the state standard deduction, exemptions, and any allowed federal income tax deduction",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.state.taxableIncome,
            summary: {
                displayOrder: 3.5,
                format: "currency",
                hideWhenZero: true,
            },
        },
        // {
        //     id: "netInvestmentIncome",
        //     label: "Net Investment Income",
        //     shortLabel: "Investment Income",
        //     calculate: (inputs) => {
        //         return ordinaryIncome(inputs) + shortTermCapGains(inputs) + longTermCapGains(inputs);
        //     },
        // },
        {
            id: "federalTaxCreditsApplied",
            chartRole: "credit",
            chartStyle: { fill: "var(--color-chart-credit)", stroke: "var(--color-sankey-link-credits)" },
            labels: { default: "Federal Credits Applied", compact: "Credits Applied" },
            description: "Sum of federal credits applied against income tax in this model",
            calculate: (_inputs, _taxData, _filingStatus, context) => context.federalTaxCreditsApplied,
            summary: {
                displayOrder: 5.5,
                format: "currency",
                hideWhenZero: true,
            },
        },
        {
            id: "socialSecurityTax",
            chartStyle: { fill: "var(--color-sankey-node-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "Social Security Tax", compact: "SS Tax" },
            description: "Employee Social Security (OASDI) on wages up to the wage base",
            sankey: {
                node: { row: 4, col: 1 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.payrollTaxBreakdown.socialSecurityTax,
        },
        {
            id: "medicareTax",
            chartStyle: { fill: "var(--color-sankey-node-tax)", stroke: "var(--color-sankey-link-tax)" },
            labels: { default: "Medicare Tax", compact: "Medicare Tax" },
            description: "Employee Medicare tax on wages (including additional Medicare when modeled)",
            sankey: {
                node: { row: 4, col: 1 },
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.payrollTaxBreakdown.medicareTax,
        },
    ];
}

/** Mekko vertical slices before federal brackets: deferrals, SE adjustment, deduction shield, QBI. */
export function makeMekkoSliceNodesConfig(_taxData: TaxYearConfig, _filingStatus: FilingStatus): ConfigItem[] {
    return [
        {
            id: "mekkoPretaxDeferrals",
            chartRole: "pretax",
            chartStyle: { fill: "var(--color-chart-pretax)", stroke: "var(--color-chart-pretax)" },
            labels: { default: "Pre-tax deferrals", compact: "Pre-tax deferrals" },
            description: "Total payroll pre-tax deferrals in the Mekko income split",
            mekko: {
                    row: 0,
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.metrics.pretax.all,
        },
        {
            id: "mekkoSelfEmploymentTaxDeduction",
            chartRole: "seAdjustment",
            chartStyle: { fill: "var(--color-chart-pretax)", stroke: "var(--color-chart-pretax)" },
            labels: { default: "½ self-employment tax (deductible)", compact: "½ SE tax" },
            description: "Deductible half of self-employment tax (above-the-line)",
            mekko: {
                
                    row: 2,
                
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.selfEmploymentDeduction,
        },
        {
            id: "mekkoDeductionShieldNet",
            chartRole: "deduction",
            chartStyle: { fill: "var(--color-sankey-link-keep)", stroke: "var(--color-sankey-link-keep)" },
            labels: { default: "Standard / itemized (shielded ordinary, net of payroll)", compact: "Deduction shield" },
            description: "Standard or itemized deduction shield on ordinary income after payroll offset",
            mekko: {
                    row: 3,
            
            },
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                context.metrics.useItemizedDeductions
                    ? context.itemizedDeductions
                    : context.standardDeduction,
        },
        {
            id: "mekkoQualifiedBusinessIncomeDeduction",
            chartRole: "deduction",
            chartStyle: { fill: "var(--color-sankey-link-keep)", stroke: "var(--color-sankey-link-keep)" },
            labels: {
                default: "Qualified business income deduction",
                compact: "QBI deduction",
            },
            description: "Simplified §199A deduction shielded from ordinary taxable income",
            mekko: {
                row: 4,
            },
            calculate: (_inputs, _taxData, _filingStatus, context) =>
                context.qualifiedBusinessIncomeDeduction,
        },
        {
            id: "mekkoPayrollTaxFromShield",
            chartRole: "payrollTax",
            chartStyle: { fill: "var(--color-chart-tax)", stroke: "var(--color-chart-tax)" },
            labels: { default: "Payroll taxes (wage FICA)", compact: "Payroll taxes" },
            description: "Wage payroll taxes attributed to the deduction-shield slice",
            mekko: {
                    row: 1,
            },
            calculate: (_inputs, _taxData, _filingStatus, context) => context.payrollTax,
        },
    ];
}