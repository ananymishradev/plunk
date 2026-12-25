import { SarvamAIClient } from "sarvamai";
import type { SarvamAI } from "sarvamai";

import type { PrismConfig } from "../config.js";
import { createMockClient } from "./mock.js";

// Re-exported here so callers only need one import for client factories:
//   import { createPrismClient, createMockClient } from "./prism/client.js";
export { createMockClient } from "./mock.js";

/**
 * The single operation the rest of the app needs from Prism.
 *
 * Why hide the SDK behind this small interface?
 *
 * - App code (examples today, Next.js routes later) depends only on this
 *   one method, not on SDK details.
 * - The mock client can implement the same interface, so demos and tests
 *   run offline with zero changes to app code.
 * - If we ever swap providers, only this file changes.
 *
 * Example:
 *
 *   const response = await client.decide({
 *     model: "sarvam-prism",
 *     state: "user ticket text...",
 *     questions: {
 *       urgent: { type: "noul", instructions: "Is this urgent?" },
 *     },
 *   });
 *
 *   response.answers.urgent; // { type: "noul", noul: 0.97 }
 */
export interface DecisionClient {
  decide(
    request: SarvamAI.SystemOneRequest,
  ): Promise<SarvamAI.SystemOneResponse>;
}

/**
 * Create the right client for the given configuration.
 *
 * Behavior:
 * - `config.mock === true`  -> returns the offline mock client.
 * - `config.mock === false` -> returns a client that calls the real
 *                              Sarvam API through the official SDK.
 *
 * @param config     From `getConfig()` in `src/config.ts`.
 * @param fetchImpl  Optional custom `fetch` implementation.
 *                   Production code normally omits this.
 *                   Tests pass a fake `fetch` so the real SDK code runs
 *                   without any network call.
 */
export function createPrismClient(
  config: PrismConfig,
  fetchImpl?: typeof fetch,
): DecisionClient {
  // Step 1: mock mode short-circuits everything. No key is needed,
  // and no network call will ever be made.
  if (config.mock) {
    return createMockClient();
  }

  // Step 2: real mode needs a key. `getConfig()` already enforces this,
  // but check again here so a hand-built config cannot slip through.
  if (!config.apiKey) {
    throw new Error(
      "createPrismClient: missing apiKey. " +
        "Pass SARVAM_API_KEY via getConfig(), " +
        "or set PRISM_MOCK=1 to use the mock client.",
    );
  }

  // Step 3: build the real SDK client and wrap it in our interface.
  return createSdkBackedClient(config.apiKey, fetchImpl);
}

/**
 * Build a `DecisionClient` on top of the official `sarvamai` SDK.
 *
 * Notes on SDK behavior (verified against sarvamai@1.1.25):
 * - `client.decisions.create(request)` sends `POST /v2/systemone`.
 * - Awaiting it resolves to the parsed response body.
 * - Errors are thrown as `SarvamAIError` subclasses with a `statusCode`.
 *   We let them propagate unchanged so callers can branch on the status.
 * - Retryable failures (429, 502, 503) are retried by the SDK itself
 *   (default: 2 retries). Non-retryable 4xx errors are not retried.
 */
function createSdkBackedClient(
  apiKey: string,
  fetchImpl?: typeof fetch,
): DecisionClient {
  // The SDK accepts a plain options object. Only set `fetch` when the
  // caller actually provided one (tests), so production uses the
  // SDK's own default fetch.
  const sdkOptions: ConstructorParameters<typeof SarvamAIClient>[0] = {
    apiSubscriptionKey: apiKey,
  };

  if (fetchImpl !== undefined) {
    sdkOptions.fetch = fetchImpl;
  }

  const sdkClient = new SarvamAIClient(sdkOptions);

  // Wrap the SDK client's `decisions.create` call behind our interface.
  const client: DecisionClient = {
    async decide(
      request: SarvamAI.SystemOneRequest,
    ): Promise<SarvamAI.SystemOneResponse> {
      const response = await sdkClient.decisions.create(request);
      return response;
    },
  };

  return client;
}
