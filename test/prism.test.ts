import { describe, expect, it, vi } from "vitest";
import { SarvamAIError } from "sarvamai";
import type { SarvamAI } from "sarvamai";

import { createMockClient, createPrismClient } from "../src/prism/client.js";

/**
 * Tests for the Prism clients in `src/prism/client.ts`.
 *
 * Strategy:
 * - The REAL client is tested with an injected fake `fetch`.
 *   That runs the actual `sarvamai` SDK code (request building, response
 *   parsing, error mapping) with zero network calls.
 * - The MOCK client is tested directly for response shape.
 *
 * The canned 200 response below mirrors the example in the official
 * Sarvam Prism documentation, so the test data doubles as documentation.
 */

// ---------------------------------------------------------------------------
// Shared request used by most tests
// ---------------------------------------------------------------------------

const triageRequest: SarvamAI.SystemOneRequest = {
  model: "sarvam-prism",

  state:
    "My Stripe integration stopped working and all checkout payments are failing.",

  questions: {
    urgent: {
      type: "noul",
      instructions: "Is this urgent and revenue-impacting?",
    },

    department: {
      type: "choice",
      instructions: "Which team should handle this?",
      criteria: {
        billing: "Payments or invoices",
        technical: "Bugs or outages",
        sales: "New business enquiries",
      },
    },

    severity: {
      type: "score",
      instructions: "Rate the severity.",
      criteria: ["trivial", "minor", "moderate", "major", "critical"],
    },
  },
};

// ---------------------------------------------------------------------------
// Canned API response (from the Sarvam docs example)
// ---------------------------------------------------------------------------

const cannedSuccessfulResponseBody = {
  model: "sarvam-prism",

  answers: {
    urgent: {
      type: "noul",
      noul: 0.9782,
    },

    department: {
      type: "choice",
      choice: "billing",
      confidence: 0.7065,
      probabilities: {
        billing: 0.8044,
        technical: 0.1869,
        sales: 0.0087,
      },
    },

    severity: {
      type: "score",
      score: 3.832,
      confidence: 0.916,
      legend: {
        "0": "trivial",
        "1": "minor",
        "2": "moderate",
        "3": "major",
        "4": "critical",
      },
      probabilities: {
        "0": 0.0026,
        "1": 0.0034,
        "2": 0.0115,
        "3": 0.1245,
        "4": 0.8581,
      },
    },
  },

  usage: {
    input_tokens: 153,
    output_tokens: 0,
  },
};

// ---------------------------------------------------------------------------
// Small test helpers
// ---------------------------------------------------------------------------

/**
 * Build a real `Response` object with a JSON body — the same kind of
 * object the SDK's fetch layer expects to receive.
 */
function makeJsonResponse(status: number, body: unknown): Response {
  const serializedBody = JSON.stringify(body);

  const response = new Response(serializedBody, {
    status: status,
    headers: {
      "Content-Type": "application/json",
    },
  });

  return response;
}

/**
 * Create a fake `fetch` that always returns the same JSON response,
 * and records how it was called (so tests can inspect the request).
 *
 * The returned mock is cast to `typeof fetch` at the call site,
 * because the SDK client option expects the standard fetch signature.
 */
function makeFakeFetchThatReturns(status: number, body: unknown) {
  async function fakeFetchImplementation(
    _input: Parameters<typeof fetch>[0],
    _init?: Parameters<typeof fetch>[1],
  ): Promise<Response> {
    return makeJsonResponse(status, body);
  }

  const fakeFetch = vi.fn(fakeFetchImplementation);
  return fakeFetch;
}

/**
 * Add up all values in a probability map.
 * Used to check the invariant "probabilities sum to 1".
 */
function sumProbabilities(probabilities: Record<string, number>): number {
  let total = 0;

  for (const probability of Object.values(probabilities)) {
    total = total + probability;
  }

  return total;
}

// ---------------------------------------------------------------------------
// Real (SDK-backed) client, via injected fake fetch
// ---------------------------------------------------------------------------

describe("createPrismClient (real SDK, injected fake fetch)", () => {
  it("sends a sarvam-prism request and passes answers through unchanged", async () => {
    // Arrange: fake fetch returns the canned success response.
    const fakeFetch = makeFakeFetchThatReturns(200, cannedSuccessfulResponseBody);

    const client = createPrismClient(
      { apiKey: "sk-test", mock: false },
      fakeFetch as typeof fetch,
    );

    // Act: one decide() call.
    const response = await client.decide(triageRequest);

    // Assert: model + answers pass through exactly as the API sent them.
    expect(response.model).toBe("sarvam-prism");

    expect(response.answers.department).toMatchObject({
      type: "choice",
      choice: "billing",
    });

    // The score's expected level and legend must survive unchanged —
    // this is the passthrough the app relies on for display.
    expect(response.answers.severity).toMatchObject({
      type: "score",
      score: 3.832,
      legend: {
        "4": "critical",
      },
    });

    expect(response.usage).toEqual({
      input_tokens: 153,
      output_tokens: 0,
    });

    // Assert: the request the SDK actually sent carried our model id.
    // (This proves the full SDK request path ran, not just our wrapper.)
    const firstCallArguments = fakeFetch.mock.calls[0];

    if (firstCallArguments === undefined) {
      throw new Error("Expected the fake fetch to have been called once.");
    }

    const sentInit = firstCallArguments[1];
    const sentBodyText = String(sentInit?.body);
    const sentBody = JSON.parse(sentBodyText) as { model: string };

    expect(sentBody.model).toBe("sarvam-prism");
  });

  it("propagates SDK errors instead of swallowing them (422)", async () => {
    // Arrange: fake fetch simulates the API rejecting the request.
    const fakeFetch = makeFakeFetchThatReturns(422, {
      error: {
        message: "questions.urgent: missing instructions",
        code: "unprocessable_entity_error",
        request_id: "req-1",
        param: "questions.urgent",
      },
    });

    const client = createPrismClient(
      { apiKey: "sk-test", mock: false },
      fakeFetch as typeof fetch,
    );

    // Act: capture whatever decide() throws, instead of letting it fly.
    const caughtError = await client.decide(triageRequest).catch(
      (error: unknown) => error,
    );

    // Assert: the SDK's own error type, with its HTTP status intact.
    expect(caughtError).toBeInstanceOf(SarvamAIError);

    const sarvamError = caughtError as SarvamAIError;
    expect(sarvamError.statusCode).toBe(422);
  });

  it("throws a clear error when no apiKey is set and mock is off", () => {
    const createClientWithoutThrowing = () => {
      return createPrismClient({ mock: false });
    };

    expect(createClientWithoutThrowing).toThrow(/apiKey|SARVAM_API_KEY/i);
  });
});

// ---------------------------------------------------------------------------
// Mock client
// ---------------------------------------------------------------------------

describe("mock client", () => {
  it("returns the real API's shape, with probabilities summing to 1", async () => {
    // Act
    const mockClient = createMockClient();
    const response = await mockClient.decide(triageRequest);

    // Assert: envelope.
    expect(response.model).toBe("sarvam-prism");
    expect(response.usage.output_tokens).toBe(0);

    // Assert: department (choice) answer.
    const departmentAnswer = response.answers.department;

    if (departmentAnswer === undefined) {
      throw new Error("Expected a department answer from the mock client.");
    }

    expect(departmentAnswer.type).toBe("choice");

    if (departmentAnswer.type === "choice") {
      const departmentProbabilityTotal = sumProbabilities(
        departmentAnswer.probabilities,
      );
      expect(departmentProbabilityTotal).toBeCloseTo(1);
    }

    // Assert: severity (score) answer, including its legend.
    const severityAnswer = response.answers.severity;

    if (severityAnswer === undefined) {
      throw new Error("Expected a severity answer from the mock client.");
    }

    expect(severityAnswer.type).toBe("score");

    if (severityAnswer.type === "score") {
      const severityProbabilityTotal = sumProbabilities(
        severityAnswer.probabilities,
      );
      expect(severityProbabilityTotal).toBeCloseTo(1);
      expect(severityAnswer.legend["0"]).toBe("trivial");
    }

    // Assert: urgent (noul) answer exists with the right type.
    expect(response.answers.urgent).toMatchObject({
      type: "noul",
    });
  });

  it("createPrismClient returns the mock client when config.mock is true", async () => {
    // Act: mock config, no key needed.
    const client = createPrismClient({ mock: true });
    const response = await client.decide(triageRequest);

    // Assert: we got a normal choice answer back, offline.
    const departmentAnswer = response.answers.department;

    if (departmentAnswer === undefined) {
      throw new Error("Expected a department answer from the mock client.");
    }

    expect(departmentAnswer.type).toBe("choice");
  });
});
