/**
 * Public entry point of the template.
 *
 * App code (today: examples; later: Next.js server routes) should import
 * from here instead of reaching into individual files:
 *
 *   import { getConfig, createPrismClient, triageTicket } from "./index.js";
 *
 * Everything below is a re-export — the real definitions live in their
 * own focused modules:
 *
 *   src/config.ts             environment -> config
 *   src/prism/client.ts       DecisionClient + real/mock factories
 *   src/prism/confidence.ts   topProbability / needsReview helpers
 *   src/examples/triage.ts    support-ticket triage example
 */

// --- Configuration ---------------------------------------------------------

export { getConfig } from "./config.js";
export type { PrismConfig } from "./config.js";

// --- Reading Prism answers -------------------------------------------------

export { needsReview } from "./prism/confidence.js";
export { topProbability } from "./prism/confidence.js";

// --- Clients ---------------------------------------------------------------

export { createPrismClient } from "./prism/client.js";
export { createMockClient } from "./prism/client.js";
export type { DecisionClient } from "./prism/client.js";

// --- Worked example --------------------------------------------------------

export { triageTicket } from "./examples/triage.js";
export type { TriageResult } from "./examples/triage.js";

// --- Personal finance calculations ----------------------------------------

export { calculateSafeToSpend } from "./finance/safe-to-spend.js";
export type {
  SafeToSpendInput,
  SafeToSpendResult,
} from "./finance/safe-to-spend.js";
export { allocateByPercentages } from "./finance/allocation.js";
export type {
  AllocationBucket,
  BucketAllocation,
} from "./finance/allocation.js";
export { reviewInvestmentPlan } from "./finance/investment-review.js";
export type {
  AdviserReviewAction,
  InvestmentReviewInput,
  InvestmentReviewResult,
} from "./finance/investment-review.js";
