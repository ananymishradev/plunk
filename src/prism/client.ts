import { SarvamAIClient, type SarvamAI } from "sarvamai";
import type { PrismConfig } from "../config.js";
import { createMockClient } from "./mock.js";

export { createMockClient } from "./mock.js";

/**
 * The one-method interface the rest of the app depends on.
 * Real implementation wraps the official `sarvamai` SDK; the mock
 * implements the same shape for offline development/tests.
 * A later Next.js route handler just calls `createPrismClient(getConfig())`
 * server-side and passes the result around as a `DecisionClient`.
 */
export interface DecisionClient {
  decide(req: SarvamAI.SystemOneRequest): Promise<SarvamAI.SystemOneResponse>;
}

export function createPrismClient(
  config: PrismConfig,
  fetchImpl?: typeof fetch,
): DecisionClient {
  if (config.mock) return createMockClient();

  if (!config.apiKey) {
    throw new Error(
      "createPrismClient: missing apiKey. Pass SARVAM_API_KEY via getConfig(), " +
        "or set PRISM_MOCK=1 to use the mock client.",
    );
  }

  const sdk = new SarvamAIClient({
    apiSubscriptionKey: config.apiKey,
    ...(fetchImpl ? { fetch: fetchImpl } : {}),
  });

  return {
    async decide(req: SarvamAI.SystemOneRequest): Promise<SarvamAI.SystemOneResponse> {
      // SDK errors (SarvamAIError with statusCode/body) propagate unchanged.
      // Retryable failures (429/502/503) are retried by the SDK (maxRetries=2).
      return await sdk.decisions.create(req);
    },
  };
}
