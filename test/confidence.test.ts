import { describe, expect, it } from "vitest";
import type { SarvamAI } from "sarvamai";

import { needsReview, topProbability } from "../src/prism/confidence.js";

/**
 * Tests for the confidence helpers in `src/prism/confidence.ts`.
 *
 * The fixtures below imitate real Prism answers, one per answer type,
 * so each helper branch (noul / choice / score) is exercised.
 */

// ---------------------------------------------------------------------------
// Fixtures: one realistic answer per question type
// ---------------------------------------------------------------------------

/**
 * A confident "yes": P(yes) = 0.97, so the top probability is 0.97.
 * At the default 0.9 threshold this should NOT need human review.
 */
const confidentYesAnswer: SarvamAI.SystemOneAnswer = {
  type: "noul",
  noul: 0.97,
};

/**
 * A confident "no": P(yes) = 0.03, so P(no) = 0.97 is the top probability.
 * Same top probability as above, reached from the other side.
 */
const confidentNoAnswer: SarvamAI.SystemOneAnswer = {
  type: "noul",
  noul: 0.03,
};

/**
 * An uncertain pick-one answer: billing wins, but only with p = 0.7.
 * 0.7 is below the default 0.9 threshold, so this SHOULD need review.
 */
const uncertainChoiceAnswer: SarvamAI.SystemOneAnswer = {
  type: "choice",
  choice: "billing",
  confidence: 0.55,
  probabilities: {
    billing: 0.7,
    technical: 0.2,
    sales: 0.1,
  },
};

/**
 * A score answer concentrated on the highest level ("critical", p = 0.8581).
 * The top probability is that largest single level probability.
 */
const scoreAnswer: SarvamAI.SystemOneAnswer = {
  type: "score",
  score: 3.83,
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
};

// ---------------------------------------------------------------------------
// topProbability()
// ---------------------------------------------------------------------------

describe("topProbability", () => {
  it("noul uses the more likely side (yes or no)", () => {
    const topForConfidentYes = topProbability(confidentYesAnswer);
    const topForConfidentNo = topProbability(confidentNoAnswer);

    expect(topForConfidentYes).toBeCloseTo(0.97);
    expect(topForConfidentNo).toBeCloseTo(0.97);
  });

  it("choice uses the probability of the chosen option", () => {
    const topProbabilityValue = topProbability(uncertainChoiceAnswer);

    expect(topProbabilityValue).toBeCloseTo(0.7);
  });

  it("score uses the largest level probability", () => {
    const topProbabilityValue = topProbability(scoreAnswer);

    expect(topProbabilityValue).toBeCloseTo(0.8581);
  });
});

// ---------------------------------------------------------------------------
// needsReview()
// ---------------------------------------------------------------------------

describe("needsReview", () => {
  it("confident noul (0.97) does not need review at the default 0.9 threshold", () => {
    const shouldReview = needsReview(confidentYesAnswer);

    expect(shouldReview).toBe(false);
  });

  it("uncertain choice (0.7) needs review at the default 0.9 threshold", () => {
    const shouldReview = needsReview(uncertainChoiceAnswer);

    expect(shouldReview).toBe(true);
  });

  it("respects a custom threshold", () => {
    // 0.7 is below 0.9 (default) but above 0.6, so a 0.6 threshold
    // means "confident enough, no review needed".
    const shouldReview = needsReview(uncertainChoiceAnswer, 0.6);

    expect(shouldReview).toBe(false);
  });
});
