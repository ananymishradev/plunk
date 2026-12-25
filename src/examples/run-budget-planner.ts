import "dotenv/config";

import { createInterface } from "node:readline";
import { stdin, stdout } from "node:process";

import { getConfig } from "../config.js";
import { createPrismClient } from "../prism/client.js";
import {
  reviewInvestmentPlan,
  type AdviserReviewAction,
  type InvestmentReviewInput,
} from "../finance/investment-review.js";
import { calculateSafeToSpend } from "../finance/safe-to-spend.js";

const terminal = createInterface({ input: stdin, output: stdout });
const inputLines = terminal[Symbol.asyncIterator]();
const rupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
});

async function askLine(prompt: string): Promise<string> {
  stdout.write(prompt);
  const nextLine = await inputLines.next();
  if (nextLine.done) {
    throw new Error("input ended before all planner questions were answered");
  }
  return nextLine.value;
}

async function askAmount(prompt: string): Promise<number> {
  while (true) {
    const answer = await askLine(prompt);
    const amount = Number(answer.trim());
    if (answer.trim() !== "" && Number.isFinite(amount) && amount >= 0) {
      return amount;
    }
    console.log("Enter a non-negative amount in rupees (for example, 25000).");
  }
}

async function askPositiveInteger(prompt: string): Promise<number> {
  while (true) {
    const answer = await askLine(prompt);
    const value = Number(answer.trim());
    if (Number.isSafeInteger(value) && value > 0) {
      return value;
    }
    console.log("Enter a whole number greater than zero.");
  }
}

async function askRiskTolerance(): Promise<InvestmentReviewInput["selfReportedRiskTolerance"]> {
  while (true) {
    const answer = (await askLine(
      "Self-reported risk tolerance (low, moderate, high): ",
    ))
      .trim()
      .toLowerCase();
    if (answer === "low" || answer === "moderate" || answer === "high") {
      return answer;
    }
    console.log("Enter low, moderate, or high.");
  }
}

async function askInvestmentIdeas(): Promise<string> {
  while (true) {
    const ideas = (await askLine(
      "Investment ideas for adviser review (comma-separated): ",
    )).trim();
    if (ideas !== "") {
      return ideas;
    }
    console.log("Enter at least one idea to review.");
  }
}

const ACTION_LABELS: Record<AdviserReviewAction, string> = {
  pay_credit_card_debt: "Review credit-card debt repayment first",
  build_emergency_reserve: "Review emergency-fund needs",
  review_near_term_goal: "Review near-term goal liquidity",
  review_sip_cashflow: "Review SIP affordability and salary timing",
  review_asset_suitability: "Review suitability of the proposed ideas",
  collect_more_information: "Collect more information before discussing investments",
};

async function main(): Promise<void> {
  const config = getConfig();
  if (config.mock) {
    throw new Error(
      "Investment review requires live Prism. Unset PRISM_MOCK and set SARVAM_API_KEY; mock results must not be used for investment review.",
    );
  }
  const client = createPrismClient(config);

  console.log("Personal budget and investment-review prototype");
  console.log(
    "Prism selects a fixed adviser-review prompt. It does not create text or allocate money.",
  );
  console.log(
    "Your financial inputs and proposed ideas will be sent to Sarvam Prism. Do not enter account numbers or credentials.",
  );
  console.log(
    "Any result is for registered-adviser review only; it is not an investment recommendation.",
  );
  console.log("");

  const consent = (await askLine("Type yes to continue: ")).trim().toLowerCase();
  if (consent !== "yes") {
    console.log("Cancelled; no financial data was sent.");
    return;
  }

  const availableBalance = await askAmount("Current available balance (₹): ");
  const expectedIncome = await askAmount(
    "Dependable income arriving before this period ends (₹, enter 0 if none): ",
  );
  const upcomingObligations = await askAmount(
    "Bills and EMIs still due this period (₹): ",
  );
  const savingsTarget = await askAmount(
    "Savings to set aside this period (₹, enter 0 if none): ",
  );
  const safetyBuffer = await askAmount(
    "Cash buffer to leave untouched (₹): ",
  );
  const daysRemaining = await askPositiveInteger(
    "Days remaining in this period, including today: ",
  );
  const creditCardDebt = await askAmount(
    "Outstanding credit-card debt (₹, enter 0 if none): ",
  );
  const emergencyFundBalance = await askAmount(
    "Current emergency-fund balance (₹): ",
  );
  const monthlyEssentialExpenses = await askAmount(
    "Monthly essential expenses (₹): ",
  );
  const proposedInvestmentAmount = await askAmount(
    "Amount you are considering investing (₹): ",
  );
  const goalHorizonMonths = await askPositiveInteger(
    "Investment goal horizon (months): ",
  );
  const selfReportedRiskTolerance = await askRiskTolerance();
  const proposedInvestmentIdeas = await askInvestmentIdeas();

  const plan = calculateSafeToSpend({
    availableBalance,
    expectedIncome,
    upcomingObligations,
    savingsTarget,
    safetyBuffer,
    daysRemaining,
  });

  console.log("");
  console.log(`Balance entered: ${rupees.format(availableBalance)}`);
  console.log(`Expected income: ${rupees.format(expectedIncome)}`);
  console.log(`Reserve for bills/EMIs: ${rupees.format(upcomingObligations)}`);
  console.log(`Savings set-aside: ${rupees.format(savingsTarget)}`);
  console.log(`Cash buffer: ${rupees.format(safetyBuffer)}`);
  console.log(
    `Safe daily spending amount: ${rupees.format(plan.safeToSpendToday)}`,
  );
  console.log(
    `Flexible spending pool after reserves: ${rupees.format(plan.availableForSpending)}`,
  );

  if (plan.reserveShortfall > 0) {
    console.log(
      `Reserve shortfall: ${rupees.format(plan.reserveShortfall)}.`,
    );
  }

  const reviewInput: InvestmentReviewInput = {
    availableBalance,
    expectedIncome,
    upcomingObligations,
    savingsTarget,
    safetyBuffer,
    daysRemaining,
    creditCardDebt,
    emergencyFundBalance,
    monthlyEssentialExpenses,
    proposedInvestmentAmount,
    goalHorizonMonths,
    selfReportedRiskTolerance,
    proposedInvestmentIdeas,
  };
  const review = await reviewInvestmentPlan(client, reviewInput);
  console.log("");
  console.log("ADVISER REVIEW REQUIRED — do not act on this output.");
  console.log(
    `Prism suggestion: ${ACTION_LABELS[review.modelSuggestion]} (${review.modelSuggestion})`,
  );
  console.log(
    `Action routed for adviser: ${ACTION_LABELS[review.actionForAdviser]}`,
  );
  if (review.ruleOverride !== null) {
    console.log(`Code rule override: ${review.ruleOverride}`);
  }
  console.log(
    `Prism probability for its suggestion: ${(review.probabilities[review.modelSuggestion] ?? 0).toFixed(3)}`,
  );
  console.log(
    `Model confidence below review threshold: ${String(review.confidenceNeedsReview)}`,
  );
  console.log(`Model: ${review.model}`);
  console.log("");
  console.log("Structured review record:");
  console.log(JSON.stringify(review, null, 2));
}

try {
  await main();
} catch (error) {
  console.error(error);
  process.exitCode = 1;
} finally {
  terminal.close();
}
