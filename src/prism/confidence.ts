import type { SarvamAI } from "sarvamai";

/**
 * Helpers for reading Prism's answers.
 *
 * Background — why these helpers exist:
 *
 * Prism does not return a single "yes/no" or label. It returns a
 * probability for every option, for example:
 *
 *   department -> { billing: 0.80, technical: 0.19, sales: 0.01 }
 *
 * Two questions come up again and again:
 *
 *   1. "How sure is the model?"        -> topProbability()
 *   2. "Should a human look at this?"  -> needsReview()
 *
 * Important distinction:
 * - The SDK also has a `confidence` field on choice/score answers.
 * - That field is *rescaled*: 0 means "evenly split", 1 means "certain".
 * - The helpers below deliberately use the raw top probability instead,
 *   because Prism's raw probabilities are calibrated: when it says 90%,
 *   it is wrong at most about 10% of the time. That makes a simple
 *   ">= 0.9 means act automatically" rule safe to use.
 */

/**
 * The probability of the model's most likely answer.
 *
 * Always returns a number between 0 and 1 (inclusive).
 *
 * How it is computed depends on the question type:
 * - `noul`   (yes/no):   the larger of P(yes) and P(no).
 * - `choice` (pick one): the probability of the chosen option.
 * - `score`  (scale):    the largest single level probability.
 */
export function topProbability(answer: SarvamAI.SystemOneAnswer): number {
  if (answer.type === "noul") {
    return topProbabilityForNoulAnswer(answer);
  }

  if (answer.type === "choice") {
    return topProbabilityForChoiceAnswer(answer);
  }

  // Remaining case: answer.type === "score"
  return topProbabilityForScoreAnswer(answer);
}

/**
 * For a yes/no answer, the model only gives P(yes), called `noul`.
 * P(no) is simply `1 - noul`.
 *
 * The "top" probability is whichever side is more likely:
 * - noul = 0.97 -> P(yes) = 0.97 is top
 * - noul = 0.03 -> P(no)  = 0.97 is top
 */
function topProbabilityForNoulAnswer(
  answer: Extract<SarvamAI.SystemOneAnswer, { type: "noul" }>,
): number {
  const probabilityOfYes = answer.noul;
  const probabilityOfNo = 1 - answer.noul;

  if (probabilityOfYes >= probabilityOfNo) {
    return probabilityOfYes;
  }

  return probabilityOfNo;
}

/**
 * For a pick-one answer, the SDK already tells us the winning option
 * in `answer.choice`, plus a probability for every option.
 *
 * So the top probability is just the probability of that winning option.
 * If it is missing for some reason (should not happen with the real API),
 * fall back to 0 — i.e. "not confident at all".
 */
function topProbabilityForChoiceAnswer(
  answer: Extract<SarvamAI.SystemOneAnswer, { type: "choice" }>,
): number {
  const probabilityOfChosenOption = answer.probabilities[answer.choice];

  if (probabilityOfChosenOption === undefined) {
    return 0;
  }

  return probabilityOfChosenOption;
}

/**
 * For a score answer, probabilities are given per level, for example:
 *
 *   { "0": 0.02, "1": 0.03, "2": 0.12, "3": 0.25, "4": 0.58 }
 *
 * The top probability here is the single largest level probability (0.58
 * in the example). This is a deliberate, simple choice: it answers
 * "how much probability mass sits on the single most likely level?".
 */
function topProbabilityForScoreAnswer(
  answer: Extract<SarvamAI.SystemOneAnswer, { type: "score" }>,
): number {
  let highestProbability = 0;

  for (const probability of Object.values(answer.probabilities)) {
    if (probability > highestProbability) {
      highestProbability = probability;
    }
  }

  return highestProbability;
}

/**
 * Decide whether a human should review this answer.
 *
 * Rule:
 * - Top probability >= threshold  -> confident, no review needed.
 * - Top probability <  threshold  -> not confident, send to a human.
 *
 * The default threshold is 0.9, matching Prism's calibration guidance.
 * Pass a different threshold if your product wants to be more or less
 * cautious (higher = more answers go to humans).
 *
 * Boundary note: exactly 0.9 counts as confident (no review), because
 * the check is "strictly below the threshold".
 */
export function needsReview(
  answer: SarvamAI.SystemOneAnswer,
  threshold: number = 0.9,
): boolean {
  const confidence = topProbability(answer);

  if (confidence < threshold) {
    return true;
  }

  return false;
}
