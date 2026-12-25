import { describe, expect, it, vi } from "vitest";
import { SarvamAIError } from "sarvamai";
import { createPrismClient, createMockClient } from "../src/prism/client.js";
import type { SarvamAI } from "sarvamai";

const request: SarvamAI.SystemOneRequest = {
  model: "sarvam-prism",
  state: "My Stripe integration stopped working and all checkout payments are failing.",
  questions: {
    urgent: { type: "noul", instructions: "Is this urgent and revenue-impacting?" },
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

const canned200 = {
  model: "sarvam-prism",
  answers: {
    urgent: { type: "noul", noul: 0.9782 },
    department: {
      type: "choice",
      choice: "billing",
      confidence: 0.7065,
      probabilities: { billing: 0.8044, technical: 0.1869, sales: 0.0087 },
    },
    severity: {
      type: "score",
      score: 3.832,
      confidence: 0.916,
      legend: { "0": "trivial", "1": "minor", "2": "moderate", "3": "major", "4": "critical" },
      probabilities: { "0": 0.0026, "1": 0.0034, "2": 0.0115, "3": 0.1245, "4": 0.8581 },
    },
  },
  usage: { input_tokens: 153, output_tokens: 0 },
};

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("createPrismClient (real SDK, injected fetch)", () => {
  it("sends sarvam-prism request and passes answers through unchanged", async () => {
    const fakeFetch = vi.fn(
      async (_input: Parameters<typeof fetch>[0], _init?: Parameters<typeof fetch>[1]) =>
        jsonResponse(200, canned200),
    );
    const client = createPrismClient({ apiKey: "sk-test", mock: false }, fakeFetch as typeof fetch);

    const res = await client.decide(request);

    expect(res.model).toBe("sarvam-prism");
    expect(res.answers.department).toMatchObject({ type: "choice", choice: "billing" });
    // score expected level + legend pass through unchanged
    expect(res.answers.severity).toMatchObject({
      type: "score",
      score: 3.832,
      legend: { "4": "critical" },
    });
    expect(res.usage).toEqual({ input_tokens: 153, output_tokens: 0 });

    const [, init] = fakeFetch.mock.calls[0]!;
    const sentBody = JSON.parse(String(init?.body)) as { model: string };
    expect(sentBody.model).toBe("sarvam-prism");
  });

  it("propagates SDK errors instead of swallowing them (422)", async () => {
    const fakeFetch = vi.fn(async () =>
      jsonResponse(422, {
        error: {
          message: "questions.urgent: missing instructions",
          code: "unprocessable_entity_error",
          request_id: "req-1",
          param: "questions.urgent",
        },
      }),
    );
    const client = createPrismClient({ apiKey: "sk-test", mock: false }, fakeFetch as typeof fetch);

    const err = await client.decide(request).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(SarvamAIError);
    expect((err as SarvamAIError).statusCode).toBe(422);
  });

  it("throws clear error when no apiKey and not mock", () => {
    expect(() => createPrismClient({ mock: false })).toThrow(/apiKey|SARVAM_API_KEY/i);
  });
});

describe("mock client", () => {
  it("returns valid shape with probabilities summing to 1", async () => {
    const res = await createMockClient().decide(request);
    expect(res.model).toBe("sarvam-prism");
    expect(res.usage.output_tokens).toBe(0);

    const dept = res.answers.department!;
    expect(dept.type).toBe("choice");
    if (dept.type === "choice") {
      const sum = Object.values(dept.probabilities).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1);
    }
    const sev = res.answers.severity!;
    expect(sev.type).toBe("score");
    if (sev.type === "score") {
      const sum = Object.values(sev.probabilities).reduce((a, b) => a + b, 0);
      expect(sum).toBeCloseTo(1);
      expect(sev.legend["0"]).toBe("trivial");
    }
    expect(res.answers.urgent).toMatchObject({ type: "noul" });
  });

  it("createPrismClient returns mock when config.mock", async () => {
    const res = await createPrismClient({ mock: true }).decide(request);
    expect(res.answers.department?.type).toBe("choice");
  });
});
