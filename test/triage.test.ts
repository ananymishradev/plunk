import { describe, expect, it } from "vitest";
import { createMockClient } from "../src/prism/client.js";
import { triageTicket } from "../src/examples/triage.js";
import type { DecisionClient } from "../src/prism/client.js";

describe("triageTicket", () => {
  it("routes checkout-outage ticket to technical with typed answers", async () => {
    const result = await triageTicket(
      createMockClient(),
      "My Stripe integration stopped working and all checkout payments are failing.",
    );

    expect(result.urgent.type).toBe("noul");
    expect(result.department.type).toBe("choice");
    expect(result.department.choice).toBe("technical");
    expect(result.severity.type).toBe("score");
    expect(result.severity.legend["4"]).toBe("critical");
    expect(result.needsReview.urgent).toBe(false); // mock urgent = 0.92
  });

  it("routes billing-only ticket to billing", async () => {
    const result = await triageTicket(
      createMockClient(),
      "I was charged twice on my invoice, please refund this payment.",
    );
    expect(result.department.choice).toBe("billing");
    expect(result.urgent.noul).toBeLessThan(0.5); // calm billing ask, not urgent
  });

  it("throws when the API omits a requested answer", async () => {
    const broken: DecisionClient = {
      async decide() {
        return {
          model: "sarvam-prism",
          answers: {},
          usage: { input_tokens: 1, output_tokens: 0 },
        };
      },
    };
    await expect(triageTicket(broken, "anything")).rejects.toThrow(/urgent/);
  });
});
