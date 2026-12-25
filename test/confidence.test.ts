import { describe, expect, it } from "vitest";
import { needsReview, topProbability } from "../src/prism/confidence.js";
import type { SarvamAI } from "sarvamai";

const noulHigh: SarvamAI.SystemOneAnswer = { type: "noul", noul: 0.97 };
const noulLow: SarvamAI.SystemOneAnswer = { type: "noul", noul: 0.03 };
const choiceUncertain: SarvamAI.SystemOneAnswer = {
  type: "choice",
  choice: "billing",
  confidence: 0.55,
  probabilities: { billing: 0.7, technical: 0.2, sales: 0.1 },
};
const scoreAnswer: SarvamAI.SystemOneAnswer = {
  type: "score",
  score: 3.83,
  confidence: 0.916,
  legend: { "0": "trivial", "1": "minor", "2": "moderate", "3": "major", "4": "critical" },
  probabilities: { "0": 0.0026, "1": 0.0034, "2": 0.0115, "3": 0.1245, "4": 0.8581 },
};

describe("topProbability", () => {
  it("noul uses the more likely side", () => {
    expect(topProbability(noulHigh)).toBeCloseTo(0.97);
    expect(topProbability(noulLow)).toBeCloseTo(0.97);
  });

  it("choice uses the probability of the chosen option", () => {
    expect(topProbability(choiceUncertain)).toBeCloseTo(0.7);
  });

  it("score uses the largest level probability", () => {
    expect(topProbability(scoreAnswer)).toBeCloseTo(0.8581);
  });
});

describe("needsReview", () => {
  it("confident noul (0.97) does not need review at 0.9", () => {
    expect(needsReview(noulHigh)).toBe(false);
  });

  it("uncertain choice (0.7) needs review at default 0.9", () => {
    expect(needsReview(choiceUncertain)).toBe(true);
  });

  it("respects a custom threshold", () => {
    expect(needsReview(choiceUncertain, 0.6)).toBe(false);
  });
});
