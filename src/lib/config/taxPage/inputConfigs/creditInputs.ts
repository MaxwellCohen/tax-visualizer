/** Federal credit inputs: CTC, education, saver's credit, other. */
import type { FilingStatus, TaxYearConfig } from "~/lib/tax/data/types";
import type { ConfigItem } from "../types";
import {
    childTaxCredit,
    educationCredits,
    retirementSavingsContributions,
    otherCredit,
} from "../rowMetrics";
import { applySaversCreditPhaseout } from "~/lib/tax/calc/saversCredit";
import { nonNegativeValidator, makeCreditsCappedValidator } from "../inputValidators";
import { getCreditsSankeyRow } from "../sankey/sankeyLayout.helpers";

export function makeCreditInputsConfig(_taxData: TaxYearConfig, _filingStatus: FilingStatus): ConfigItem[] {
    const row = getCreditsSankeyRow(6);
    const creditSankeyNode = { row, col: 3 } as const;

    return [
        {
            id: "input-credit-childTax",
            chartStyle: { fill: "var(--color-chart-credit)", stroke: "var(--color-sankey-link-credits)" },
            labels: { default: "Child Tax Credit", compact: "CTC" },
            description:
                "Calculated from qualifying children and other dependents entered in Settings; maximum per dependent depends on tax year.",
            kindDetail: {
                modelingNote:
                    "Nonrefundable portion offsets income tax after the MAGI phaseout ($50 per $1,000 over $200,000 / $400,000 joint). Refundable Additional CTC and earned income tests are not modeled.",
            },
            calculate: childTaxCredit,
            sankey: {
                node: creditSankeyNode,
            },
        },
        {
            id: "input-credit-education",
            chartStyle: { fill: "var(--color-chart-credit)", stroke: "var(--color-sankey-link-credits)" },
            labels: { default: "Education Credits", compact: "Education" },
            description: "American opportunity credit and/or lifetime learning credit",
            kindDetail: {
                modelingNote: "AOC (up to $2500 per student) or LLC (up to $2000 per return)",
            },
            input: {
                category: "credit",
                displayOrder: 2,
                inputType: "currency",
                subcategories: [{ key: "input-credit-education-education", labelSingle: "Education credits (AOTC / LLC)", labelJoint: "Education credits (AOTC / LLC)" }],
                validate: nonNegativeValidator,
            },
            calculate: educationCredits,
            sankey: {
                node: creditSankeyNode,
            },
        },
        {
            id: "retirementSavingsContributions",
            chartStyle: { fill: "var(--color-chart-credit)", stroke: "var(--color-sankey-link-credits)" },
            labels: { default: "Retirement Savings Contributions (Saver's Credit)", compact: "Saver's Credit" },
            description:
                "Retirement savings contributions credit (Form 8880). Enter the credit you claim; AGI rate tiers cap it (50% / 20% / 10% / 0%). From tax year 2027 this credit only covers ABLE account contributions; retirement contributions get the Saver's Match, which is deposited into the account and does not reduce tax (not modeled).",
            kindDetail: {
                limitNote:
                    "Capped by Form 8880 AGI tiers (rate × $2,000 / $4,000 joint contribution base). Entered amounts above the tier maximum are reduced; AGI above the 10% band zeros the credit.",
            },
            input: {
                category: "credit",
                displayOrder: 3,
                inputType: "currency",
                subcategories: [{ key: "retirementSavingsContributions-retirementSavingsContributions", labelSingle: "Retirement savings contributions (saver's) credit", labelJoint: "Retirement savings contributions (saver's) credit" }],
                getLimit: (yearValues) => yearValues.caps.credits["retirementSavingsContributions"] ?? 2000,
                validate: makeCreditsCappedValidator("retirementSavingsContributions", 2000),
            },
            calculate: (inputs, taxData, filingStatus, context) =>
                applySaversCreditPhaseout({
                    enteredCredit: retirementSavingsContributions(inputs),
                    agi: context.adjustedGrossIncome,
                    filingStatus,
                    phaseout: taxData.saversCreditPhaseout,
                }),
            sankey: {
                node: creditSankeyNode,
            },
        },
        {
            id: "input-credit-other",
            chartStyle: { fill: "var(--color-chart-credit)", stroke: "var(--color-sankey-link-credits)" },
            labels: { default: "Other Federal Credit", compact: "Other" },
            description: "Any other federal income tax credit",
            kindDetail: {
                modelingNote: "Miscellaneous federal credits",
            },
            input: {
                category: "credit",
                displayOrder: 4,
                inputType: "currency",
                subcategories: [
                    { key: "input-credit-other-otherFederalCredit", labelSingle: "Other federal credit", labelJoint: "Other federal credit" },
                    { key: "input-credit-other-childAndDependentCare", labelSingle: "Child and dependent care credit", labelJoint: "Child and dependent care credit" },
                    { key: "input-credit-other-foreignTaxCredit", labelSingle: "Foreign tax credit", labelJoint: "Foreign tax credit" },
                    { key: "input-credit-other-residentialCleanEnergy", labelSingle: "Residential clean energy credit", labelJoint: "Residential clean energy credit" },
                    { key: "input-credit-other-electricVehicleCredit", labelSingle: "Clean vehicle / EV credit", labelJoint: "Clean vehicle / EV credit" },
                    { key: "input-credit-other-generalBusinessCredit", labelSingle: "General business credit", labelJoint: "General business credit" },
                ],
                validate: nonNegativeValidator,
            },
            calculate: otherCredit,
            sankey: {
                node: creditSankeyNode,
            },
        },
    ];
}