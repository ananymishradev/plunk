import { describe, expect, it } from "vitest";

import { calculateSafeToSpend } from "../src/finance/safe-to-spend.js";

describe("calculateSafeToSpend", () => {
  it("reserves obligations, savings, and buffer before dividing by days left", () => {
    const result = calculateSafeToSpend({
      availableBalance: 28_000,
      expectedIncome: 0,
      upcomingObligations: 9_500,
      savingsTarget: 5_000,
      safetyBuffer: 3_000,
      daysRemaining: 10,
    });

    expect(result).toEqual({
      availableForSpending: 10_500,
      safeToSpendToday: 1_050,
      reserveShortfall: 0,
      daysRemaining: 10,
    });
  });

  it("includes dependable income and floors daily allowance to paise", () => {
    const result = calculateSafeToSpend({
      availableBalance: 1_000,
      expectedIncome: 200,
      upcomingObligations: 0,
      savingsTarget: 0,
      safetyBuffer: 0,
      daysRemaining: 3,
    });

    expect(result.availableForSpending).toBe(1_200);
    expect(result.safeToSpendToday).toBe(400);
  });

  it("does not return a negative allowance when reserves exceed funds", () => {
    const result = calculateSafeToSpend({
      availableBalance: 500,
      expectedIncome: 0,
      upcomingObligations: 700,
      savingsTarget: 0,
      safetyBuffer: 100,
      daysRemaining: 5,
    });

    expect(result.availableForSpending).toBe(0);
    expect(result.safeToSpendToday).toBe(0);
    expect(result.reserveShortfall).toBe(300);
  });

  it.each([
    ["negative amount", -1],
    ["non-finite amount", Number.POSITIVE_INFINITY],
  ])("rejects a %s", (_label, amount) => {
    expect(() =>
      calculateSafeToSpend({
        availableBalance: amount,
        expectedIncome: 0,
        upcomingObligations: 0,
        savingsTarget: 0,
        safetyBuffer: 0,
        daysRemaining: 1,
      }),
    ).toThrow(RangeError);
  });

  it("requires at least one day remaining", () => {
    expect(() =>
      calculateSafeToSpend({
        availableBalance: 1_000,
        expectedIncome: 0,
        upcomingObligations: 0,
        savingsTarget: 0,
        safetyBuffer: 0,
        daysRemaining: 0,
      }),
    ).toThrow("daysRemaining must be a positive integer");
  });
});
