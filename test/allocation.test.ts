import { describe, expect, it } from "vitest";

import { allocateByPercentages } from "../src/finance/allocation.js";

describe("allocateByPercentages", () => {
  it("allocates exact paise and preserves the total", () => {
    const result = allocateByPercentages(100, [
      { name: "A", percentage: 33.33 },
      { name: "B", percentage: 33.33 },
      { name: "C", percentage: 33.34 },
    ]);

    expect(result.map((bucket) => bucket.amount)).toEqual([
      33.33, 33.33, 33.34,
    ]);
    expect(result.reduce((sum, bucket) => sum + bucket.amount, 0)).toBe(100);
  });

  it("rejects percentages that do not total 100", () => {
    expect(() =>
      allocateByPercentages(1_000, [
        { name: "Savings", percentage: 50 },
        { name: "Spending", percentage: 40 },
      ]),
    ).toThrow("bucket percentages must total exactly 100");
  });

  it("rejects duplicate and empty bucket names", () => {
    expect(() =>
      allocateByPercentages(100, [
        { name: "Savings", percentage: 50 },
        { name: " savings ", percentage: 50 },
      ]),
    ).toThrow("bucket names must be unique");

    expect(() =>
      allocateByPercentages(100, [{ name: " ", percentage: 100 }]),
    ).toThrow("bucket names cannot be empty");
  });
});
