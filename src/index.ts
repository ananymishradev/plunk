export { getConfig, type PrismConfig } from "./config.js";
export { needsReview, topProbability } from "./prism/confidence.js";
export {
  createPrismClient,
  createMockClient,
  type DecisionClient,
} from "./prism/client.js";
export { triageTicket, type TriageResult } from "./examples/triage.js";
