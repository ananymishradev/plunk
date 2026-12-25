import type { SarvamAI } from "sarvamai";

import type { DecisionClient } from "../prism/client.js";
import { needsReview } from "../prism/confidence.js";

export type AdviserReviewAction =
  | "pay_credit_card_debt"
  | "build_emergency_reserve"
  | "review_near_term_goal"
  | "review_sip_cashflow"
  | "review_asset_suitability"
  | "collect_more_information";

const ADVISER_REVIEW_ACTIONS: Record<AdviserReviewAction, string> = {
  pay_credit_card_debt:
    "Review credit-card debt repayment before directing money to equity or volatile investments.",
  build_emergency_reserve:
    "Review building or replenishing an emergency reserve before investing.",
  review_near_term_goal:
    "Review liquidity and capital-preservation needs for a goal within three years.",
  review_sip_cashflow:
    "Review whether proposed recurring investments fit cash flow and salary timing.",
  review_asset_suitability:
    "Review whether the proposed investment ideas fit the user's stated horizon and risk tolerance.",
  collect_more_information:
    "Collect more information before discussing an investment action.",
};

export interface InvestmentReviewInput {
  availableBalance: number;
  expectedIncome: number;
  upcomingObligations: number;
  savingsTarget: number;
  safetyBuffer: number;
  daysRemaining: number;
  creditCardDebt: number;
  emergencyFundBalance: number;
  monthlyEssentialExpenses: number;
  proposedInvestmentAmount: number;
  goalHorizonMonths: number;
  selfReportedRiskTolerance: "low" | "moderate" | "high";
  proposedInvestmentIdeas: string;
}

export interface InvestmentReviewResult {
  input: InvestmentReviewInput;
  modelSuggestion: AdviserReviewAction;
  actionForAdviser: AdviserReviewAction;
  probabilities: Record<string, number>;
  confidenceNeedsReview: boolean;
  adviserApprovalRequired: true;
  ruleOverride: string | null;
  model: string;
  usage: SarvamAI.SystemOneUsage;
  createdAt: string;
}

export async function reviewInvestmentPlan(
  client: DecisionClient,
  input: InvestmentReviewInput,
): Promise<InvestmentReviewResult> {
  validateInput(input);

  const response = await client.decide({
    model: "sarvam-prism",
    state: { ...input },
    questions: {
      next_step: {
        type: "choice",
        instructions:
          "Which fixed review prompt should a registered investment adviser consider first? " +
          "This is for adviser review only, not a recommendation to the user.",
        criteria: ADVISER_REVIEW_ACTIONS,
      },
    },
  });

  const answer = response.answers.next_step;
  if (answer === undefined || answer.type !== "choice") {
    throw new Error(
      "reviewInvestmentPlan: Prism did not return the expected choice answer",
    );
  }

  if (!isAdviserReviewAction(answer.choice)) {
    throw new Error(
      "reviewInvestmentPlan: Prism selected an unknown adviser-review action",
    );
  }
  const modelSuggestion = answer.choice;

  if (
    answer.probabilities === undefined ||
    answer.probabilities === null
  ) {
    throw new Error(
      "reviewInvestmentPlan: Prism omitted action probabilities",
    );
  }

  const probabilities: Record<string, number> = {};
  let probabilityTotal = 0;
  for (const action of Object.keys(ADVISER_REVIEW_ACTIONS)) {
    const probability = answer.probabilities[action];
    if (
      probability === undefined ||
      !Number.isFinite(probability) ||
      probability < 0 ||
      probability > 1
    ) {
      throw new Error(
        "reviewInvestmentPlan: Prism returned invalid action probabilities",
      );
    }
    probabilities[action] = probability;
    probabilityTotal += probability;
  }
  if (Math.abs(probabilityTotal - 1) > 0.001) {
    throw new Error(
      "reviewInvestmentPlan: Prism action probabilities do not total 1",
    );
  }

  const selectedProbability = probabilities[modelSuggestion];
  if (
    selectedProbability === undefined ||
    !Number.isFinite(selectedProbability)
  ) {
    throw new Error(
      "reviewInvestmentPlan: Prism omitted the selected action probability",
    );
  }

  const ruleOverride =
    input.creditCardDebt > 0
      ? "Reported credit-card debt takes priority over equity review."
      : null;

  return {
    input,
    modelSuggestion,
    actionForAdviser: ruleOverride
      ? "pay_credit_card_debt"
      : modelSuggestion,
    probabilities,
    confidenceNeedsReview: needsReview(answer),
    adviserApprovalRequired: true,
    ruleOverride,
    model: response.model,
    usage: response.usage,
    createdAt: new Date().toISOString(),
  };
}

function isAdviserReviewAction(value: string): value is AdviserReviewAction {
  return Object.hasOwn(ADVISER_REVIEW_ACTIONS, value);
}

function validateInput(input: InvestmentReviewInput): void {
  const amounts: Array<[string, number]> = [
    ["availableBalance", input.availableBalance],
    ["expectedIncome", input.expectedIncome],
    ["upcomingObligations", input.upcomingObligations],
    ["savingsTarget", input.savingsTarget],
    ["safetyBuffer", input.safetyBuffer],
    ["creditCardDebt", input.creditCardDebt],
    ["emergencyFundBalance", input.emergencyFundBalance],
    ["monthlyEssentialExpenses", input.monthlyEssentialExpenses],
    ["proposedInvestmentAmount", input.proposedInvestmentAmount],
  ];

  for (const [name, amount] of amounts) {
    if (!Number.isFinite(amount) || amount < 0) {
      throw new RangeError(name + " must be a finite, non-negative amount");
    }
  }

  if (!Number.isSafeInteger(input.daysRemaining) || input.daysRemaining < 1) {
    throw new RangeError("daysRemaining must be a positive integer");
  }
  if (
    !Number.isSafeInteger(input.goalHorizonMonths) ||
    input.goalHorizonMonths < 1
  ) {
    throw new RangeError("goalHorizonMonths must be a positive integer");
  }
  if (
    input.selfReportedRiskTolerance !== "low" &&
    input.selfReportedRiskTolerance !== "moderate" &&
    input.selfReportedRiskTolerance !== "high"
  ) {
    throw new RangeError("selfReportedRiskTolerance is invalid");
  }
  if (input.proposedInvestmentIdeas.trim() === "") {
    throw new RangeError("proposedInvestmentIdeas cannot be empty");
  }
}
