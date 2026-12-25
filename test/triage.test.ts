import { describe, expect, it } from "vitest";

import { createMockClient } from "../src/prism/client.js";
import type { DecisionClient } from "../src/prism/client.js";

import { triageTicket } from "../src/examples/triage.js";

/**
 * Tests for the triage example in `src/examples/triage.ts`.
 *
 * These tests run against the mock client, so they verify the example's
 * logic (question building, answer extraction, review flags) fully
 * offline. Live-API behavior is covered in `test/prism.test.ts`.
 */

describe("triageTicket", () => {
  it("routes a checkout-outage ticket to technical, with typed answers", async () => {
    // Arrange: the documentation's example ticket.
    const ticket =
      "My Stripe integration stopped working and all checkout payments are failing.";

    // Act
    const client = createMockClient();
    const result = await triageTicket(client, ticket);

    // Assert: urgent (yes/no question)
    expect(result.urgent.type).toBe("noul");

    // Assert: department (pick-one question)
    // The mock sees "stopped working" + "failing" + "checkout",
    // which are technical keywords, so technical wins over billing.
    expect(result.department.type).toBe("choice");
    expect(result.department.choice).toBe("technical");

    // Assert: severity (ordered scale question)
    expect(result.severity.type).toBe("score");
    expect(result.severity.legend["4"]).toBe("critical");

    // Assert: review flags.
    // Mock urgency for this ticket is 0.92, which is >= 0.9,
    // so the urgent answer is confident and needs no human review.
    expect(result.needsReview.urgent).toBe(false);
  });

  it("routes a billing-only ticket to billing, and not urgent", async () => {
    // Arrange: a calm, clearly-billing ticket (refund of a double charge).
    const ticket =
      "I was charged twice on my invoice, please refund this payment.";

    // Act
    const client = createMockClient();
    const result = await triageTicket(client, ticket);

    // Assert: billing wins, and the ticket does not read as urgent.
    expect(result.department.choice).toBe("billing");
    expect(result.urgent.noul).toBeLessThan(0.5);
  });

  it("throws a clear error when the API omits a requested answer", async () => {
    // Arrange: a deliberately broken client that answers nothing.
    // This simulates a malformed/misbehaving API response and proves
    // triageTicket fails loudly instead of returning undefined fields.
    const brokenClient: DecisionClient = {
      async decide() {
        return {
          model: "sarvam-prism",
          answers: {},
          usage: {
            input_tokens: 1,
            output_tokens: 0,
          },
        };
      },
    };

    // Act + Assert: triaging should reject, naming the missing question.
    const triagePromise = triageTicket(brokenClient, "anything");

    await expect(triagePromise).rejects.toThrow(/urgent/);
  });
});
