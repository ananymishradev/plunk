import { describe, expect, it, vi } from "vitest";
import type { SarvamAI } from "sarvamai";

import type { DecisionClient } from "../src/prism/client.js";
import {
  reviewInvestmentPlan,
  type InvestmentReviewInput,
} from "../src/finance/investment-review.js";

const input: InvestmentReviewInput = {
  availableBalance: 50_000,
  expectedIncome: 0,
  upcomingObligations: 10_000,
  savingsTarget: 5_000,
  safetyBuffer: 5_000,
  daysRemaining: 10,
  creditCardDebt: 0,
  emergencyFundBalance: 100_000,
  monthlyEssentialExpenses: 25_000,
  proposedInvestmentAmount: 10_000,
  goalHorizonMonths: 60,
  selfReportedRiskTolerance: "moderate",
  proposedInvestmentIdeas: "Nifty 50, blockchain, memecoin",
};

function response(
  choice: string,
): SarvamAI.SystemOneResponse {
  return {
    model: "sarvam-prism",
    answers: {
      next_step: {
        type: "choice",
        choice,
        confidence: 0.5,
        probabilities: {
          pay_credit_card_debt: 0.1,
          build_emergency_reserve: 0.1,
          review_near_term_goal: 0.1,
          review_sip_cashflow: 0.1,
          review_asset_suitability: 0.5,
          collect_more_information: 0.1,
        },
      },
    },
    usage: { input_tokens: 100, output_tokens: 0 },
  };
}

describe("reviewInvestmentPlan", () => {
  it("asks Prism a fixed-choice question and always routes the result to an adviser", async () => {
    const decide = vi.fn(async () => response("review_asset_suitability"));
    const client: DecisionClient = { decide };

    const result = await reviewInvestmentPlan(client, input);

    expect(decide).toHaveBeenCalledWith(
      expect.objectContaining({
        model: "sarvam-prism",
        state: input,
        questions: {
          next_step: expect.objectContaining({
            type: "choice",
            criteria: expect.objectContaining({
              review_asset_suitability: expect.any(String),
            }),
          }),
        },
      }),
    );
    expect(result.modelSuggestion).toBe("review_asset_suitability");
    expect(result.actionForAdviser).toBe("review_asset_suitability");
    expect(result.adviserApprovalRequired).toBe(true);
    expect(result.confidenceNeedsReview).toBe(true);
    expect(result.probabilities.review_asset_suitability).toBe(0.5);
    expect(result.createdAt).toEqual(expect.any(String));
  });

  it("overrides the model suggestion when credit-card debt is reported", async () => {
    const client: DecisionClient = {
      async decide() {
        return response("review_asset_suitability");
      },
    };

    const result = await reviewInvestmentPlan(client, {
      ...input,
      creditCardDebt: 12_000,
    });

    expect(result.modelSuggestion).toBe("review_asset_suitability");
    expect(result.actionForAdviser).toBe("pay_credit_card_debt");
    expect(result.ruleOverride).toContain("credit-card debt");
    expect(result.adviserApprovalRequired).toBe(true);
  });

  it("rejects an unknown model action instead of passing it through", async () => {
    const client: DecisionClient = {
      async decide() {
        return response("memecoin");
      },
    };

    await expect(reviewInvestmentPlan(client, input)).rejects.toThrow(
      "unknown adviser-review action",
    );
  });

  it("rejects invalid financial input before calling Prism", async () => {
    const decide = vi.fn(async () => response("review_asset_suitability"));
    const client: DecisionClient = { decide };

    await expect(
      reviewInvestmentPlan(client, { ...input, creditCardDebt: -1 }),
    ).rejects.toThrow(RangeError);
    expect(decide).not.toHaveBeenCalled();
  });
});
