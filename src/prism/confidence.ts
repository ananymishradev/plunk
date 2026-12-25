import type { SarvamAI } from "sarvamai";

/**
 * Probability of the model's top answer, in [0, 1].
 *
 * Note this is the raw top probability, NOT the SDK's rescaled `confidence`
 * field (which is 0 for an even split). Prism's probabilities are calibrated:
 * act automatically at/above ~0.9, route the rest to a human.
 */
export function topProbability(answer: SarvamAI.SystemOneAnswer): number {
  switch (answer.type) {
    case "noul":
      return Math.max(answer.noul, 1 - answer.noul);
    case "choice":
      return answer.probabilities[answer.choice] ?? 0;
    case "score":
      return Math.max(0, ...Object.values(answer.probabilities));
  }
}

/** True when the top probability is below `threshold` (default 0.9). */
export function needsReview(
  answer: SarvamAI.SystemOneAnswer,
  threshold = 0.9,
): boolean {
  return topProbability(answer) < threshold;
}
