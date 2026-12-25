import type { SarvamAI } from "sarvamai";

import type { DecisionClient } from "./client.js";

/**
 * Offline mock client — a stand-in for the real Sarvam Prism model.
 *
 * IMPORTANT: this is NOT a model and must never be used for real decisions.
 *
 * Why it exists:
 * - The template must run, demo, and test before anyone has an API key
 *   or API credits.
 * - It returns answers in exactly the same shape as the real API:
 *   probabilities sum to 1, `confidence` is rescaled the same way,
 *   `score` answers carry a `legend`, and `usage.output_tokens` is 0.
 * - Because the shape matches, app code cannot tell mock from real,
 *   and switching to live mode is a config change, not a code change.
 *
 * How it "decides": simple keyword matching over the lower-cased state
 * text. It is deliberately obvious and deterministic — same input always
 * produces the same output — so demos and tests are stable.
 *
 * Layout of this file:
 * - Constants: keyword lists.
 * - Small helpers: text cleanup, probability math.
 * - One function per question type: noul / choice / score.
 * - `createMockClient()`: assembles everything behind `DecisionClient`.
 */

// ---------------------------------------------------------------------------
// Keyword lists
// ---------------------------------------------------------------------------

/**
 * Words that suggest a ticket is urgent or severe.
 *
 * Used by:
 * - `noul` questions   -> higher P(yes) when any word is present.
 * - `score` questions  -> probabilities skew toward higher severity levels.
 */
const URGENT_WORDS: string[] = [
  "urgent",
  "failing",
  "outage",
  "down",
  "critical",
  "revenue",
  "broken",
  "error",
];

/**
 * Extra words checked for each well-known option id.
 *
 * The triage example uses the option ids `billing`, `technical`, `sales`.
 * For any other option id, the mock falls back to checking whether the
 * option id itself appears in the ticket text (see `findWordsForOption`).
 */
const OPTION_WORDS: Record<string, string[]> = {
  billing: [
    "billing",
    "payment",
    "payments",
    "invoice",
    "refund",
    "charge",
    "charged",
  ],
  technical: [
    "technical",
    "outage",
    "bug",
    "error",
    "failing",
    "failed",
    "down",
    "broken",
    "crash",
    "stopped working",
    "not working",
    "checkout",
  ],
  sales: [
    "sales",
    "sale",
    "buy",
    "pricing",
    "quote",
    "enquiry",
    "inquiry",
    "demo",
    "purchase",
  ],
};

/**
 * Fixed P(yes) returned for urgent-sounding `noul` states.
 * 0.92 is above the usual 0.9 "act automatically" threshold,
 * so urgent mock tickets will normally not be flagged for review.
 */
const MOCK_URGENT_YES_PROBABILITY = 0.92;

/**
 * Fixed P(yes) returned when no urgent word is found.
 */
const MOCK_CALM_YES_PROBABILITY = 0.15;

/**
 * Fixed probability given to the winning option in `choice` answers.
 * The remaining probability is split evenly between all other options.
 */
const MOCK_WINNING_CHOICE_PROBABILITY = 0.7;

// ---------------------------------------------------------------------------
// Small text helpers
// ---------------------------------------------------------------------------

/**
 * Convert a Prism `state` into searchable lower-case text.
 *
 * Prism accepts a string, an object, or an array as state.
 * - Strings are used as-is.
 * - Objects/arrays are turned into JSON text. That mirrors the real API,
 *   which renders non-string state as compact JSON before scoring.
 *
 * Lower-casing means keyword checks never need to worry about case:
 * "OUTAGE" and "outage" behave the same.
 */
function convertStateToSearchableText(
  state: SarvamAI.SystemOneRequest["state"],
): string {
  if (typeof state === "string") {
    return state.toLowerCase();
  }

  const jsonText = JSON.stringify(state);
  return jsonText.toLowerCase();
}

/**
 * Does the text contain at least one urgent word?
 *
 * Note: callers pass only the *state* text here, never the question
 * instructions. That matters: an instruction like "Is this urgent?"
 * contains the word "urgent" itself, and would otherwise make every
 * single question look urgent.
 */
function stateLooksUrgent(searchableStateText: string): boolean {
  for (const word of URGENT_WORDS) {
    if (searchableStateText.includes(word)) {
      return true;
    }
  }

  return false;
}

// ---------------------------------------------------------------------------
// Small probability helpers
// ---------------------------------------------------------------------------

/**
 * Rescale a top probability into the SDK's `confidence` range [0, 1].
 *
 * The real API defines confidence so that:
 * - an even split across all options -> confidence 0
 * - one option with probability 1   -> confidence 1
 *
 * Formula (same as the SDK documents):
 *
 *   confidence = (pTop - 1/n) / (1 - 1/n)
 *
 * where `n` is the number of options.
 *
 * Edge cases:
 * - `optionCount <= 1`: there is nothing to be uncertain about -> 1.
 * - The result is clamped into [0, 1] to guard against float dust.
 */
function calculateRescaledConfidence(
  topProbability: number,
  optionCount: number,
): number {
  if (optionCount <= 1) {
    return 1;
  }

  const evenSplitProbability = 1 / optionCount;
  const rescaled =
    (topProbability - evenSplitProbability) / (1 - evenSplitProbability);

  if (rescaled < 0) {
    return 0;
  }

  if (rescaled > 1) {
    return 1;
  }

  return rescaled;
}

/**
 * Turn a list of weights into probabilities that sum to exactly 1.
 *
 * Example: weights [1, 1, 2] -> probabilities [0.25, 0.25, 0.5].
 *
 * Callers build weights first (easier to reason about than probabilities),
 * then normalize once here.
 */
function convertWeightsToProbabilities(weights: number[]): number[] {
  let totalWeight = 0;

  for (const weight of weights) {
    totalWeight = totalWeight + weight;
  }

  const probabilities: number[] = [];

  for (const weight of weights) {
    const probability = weight / totalWeight;
    probabilities.push(probability);
  }

  return probabilities;
}

/**
 * Estimate input tokens for the mock `usage` block.
 *
 * The real API counts tokens precisely. The mock only needs a believable
 * non-negative number, so it uses the common rough estimate:
 * about 4 characters per token, rounded up, at least 1.
 * `output_tokens` is always 0 for Prism, and the mock mirrors that.
 */
function estimateInputTokens(
  state: SarvamAI.SystemOneRequest["state"],
): number {
  const stateAsJson = JSON.stringify(state);
  const estimatedTokens = Math.ceil(stateAsJson.length / 4);

  if (estimatedTokens < 1) {
    return 1;
  }

  return estimatedTokens;
}

// ---------------------------------------------------------------------------
// Answering each question type
// ---------------------------------------------------------------------------

/**
 * Produce a mock answer for a yes/no (`noul`) question.
 *
 * Rule: if the state sounds urgent, answer P(yes) = 0.92, else 0.15.
 */
function answerNoulQuestion(
  searchableStateText: string,
): Extract<SarvamAI.SystemOneAnswer, { type: "noul" }> {
  const isUrgent = stateLooksUrgent(searchableStateText);

  if (isUrgent) {
    return {
      type: "noul",
      noul: MOCK_URGENT_YES_PROBABILITY,
    };
  }

  return {
    type: "noul",
    noul: MOCK_CALM_YES_PROBABILITY,
  };
}

/**
 * Which words should be checked for a given `choice` option id?
 *
 * - Known ids (`billing`, `technical`, `sales`) use `OPTION_WORDS`.
 * - Any other id falls back to checking the id text itself,
 *   so `{ support: "...", legal: "..." }` still gets sensible behavior:
 *   the ticket word "legal" counts as a hit for option `legal`.
 */
function findWordsForOption(optionId: string): string[] {
  const knownWords = OPTION_WORDS[optionId];

  if (knownWords !== undefined) {
    return knownWords;
  }

  return [optionId.toLowerCase()];
}

/**
 * Count how many of an option's words appear in the state text.
 *
 * Each distinct word present counts once, no matter how often it repeats.
 * This is a scoring heuristic for the mock only — not a real model.
 */
function countKeywordHitsForOption(
  optionId: string,
  searchableStateText: string,
): number {
  const wordsToCheck = findWordsForOption(optionId);

  let hitCount = 0;

  for (const word of wordsToCheck) {
    if (searchableStateText.includes(word)) {
      hitCount = hitCount + 1;
    }
  }

  return hitCount;
}

/**
 * Pick the winning option id: the one with the most keyword hits.
 *
 * Tie-breaking: the first option (in the caller's order) with the
 * highest score wins. Because every option starts with no hits treated
 * as score 0 candidates, a ticket matching nothing at all picks the
 * first option. That keeps the mock total and deterministic.
 *
 * Note: this deliberately mimics "first option wins ties" rather than
 * randomizing, so tests and demos never flake.
 */
function findWinningOptionId(
  optionIds: string[],
  searchableStateText: string,
): string {
  let winningOptionId = optionIds[0];
  let winningHitCount = -1;

  for (const optionId of optionIds) {
    const hitCount = countKeywordHitsForOption(
      optionId,
      searchableStateText,
    );

    if (hitCount > winningHitCount) {
      winningHitCount = hitCount;
      winningOptionId = optionId;
    }
  }

  // `optionIds[0]` is only undefined for an empty criteria object,
  // which the real API rejects with 422. Fall back to "" so this
  // stays a total function without a non-null assertion.
  return winningOptionId ?? "";
}

/**
 * Build the probability map for a `choice` answer.
 *
 * Rule:
 * - Winning option gets 0.7.
 * - Every other option shares the remaining 0.3 evenly.
 *
 * Example with 3 options and winner "technical":
 *   { billing: 0.15, technical: 0.7, sales: 0.15 }
 */
function buildChoiceProbabilities(
  optionIds: string[],
  winningOptionId: string,
): Record<string, number> {
  const probabilities: Record<string, number> = {};

  let eachLosingOptionProbability = 0;

  if (optionIds.length > 1) {
    const remainingProbability =
      1 - MOCK_WINNING_CHOICE_PROBABILITY;
    eachLosingOptionProbability =
      remainingProbability / (optionIds.length - 1);
  }

  for (const optionId of optionIds) {
    if (optionId === winningOptionId) {
      probabilities[optionId] = MOCK_WINNING_CHOICE_PROBABILITY;
    } else {
      probabilities[optionId] = eachLosingOptionProbability;
    }
  }

  return probabilities;
}

/**
 * Produce a mock answer for a pick-one (`choice`) question.
 */
function answerChoiceQuestion(
  question: Extract<SarvamAI.SystemOneQuestion, { type: "choice" }>,
  searchableStateText: string,
): Extract<SarvamAI.SystemOneAnswer, { type: "choice" }> {
  // Step 1: the option ids are the keys of `criteria`.
  // Example: { billing: "Payments...", technical: "..." }
  //          -> ["billing", "technical"]
  const optionIds = Object.keys(question.criteria);

  // Step 2: choose a winner by keyword hits.
  const winningOptionId = findWinningOptionId(
    optionIds,
    searchableStateText,
  );

  // Step 3: turn the winner into a full probability map.
  const probabilities = buildChoiceProbabilities(
    optionIds,
    winningOptionId,
  );

  // Step 4: confidence is the rescaled top probability (see helper above).
  const confidence = calculateRescaledConfidence(
    MOCK_WINNING_CHOICE_PROBABILITY,
    optionIds.length,
  );

  return {
    type: "choice",
    choice: winningOptionId,
    confidence: confidence,
    probabilities: probabilities,
  };
}

/**
 * Build one weight per severity level.
 *
 * Two shapes are used:
 *
 * - Urgent state: weights rise with the level (`1, 2, 3, ...`),
 *   so higher severity levels become more likely.
 *
 * - Calm state: weights form a hill centered on the middle level,
 *   so "somewhere in the middle" is most likely and extremes are rare.
 *   Example for 5 levels: weights roughly [0.2, 1, 2, 1, 0.2]-style
 *   before a floor is applied (see code).
 */
function buildScoreWeights(
  levelCount: number,
  isUrgent: boolean,
): number[] {
  const weights: number[] = [];

  // Index of the middle level. For 5 levels: (5 - 1) / 2 = 2 (the 3rd level).
  const centerIndex = (levelCount - 1) / 2;

  for (let levelIndex = 0; levelIndex < levelCount; levelIndex++) {
    if (isUrgent) {
      // Later (more severe) levels get proportionally larger weights.
      const weight = levelIndex + 1;
      weights.push(weight);
    } else {
      // Distance from the center lowers the weight, floored at 0.2
      // so extreme levels stay possible, just unlikely.
      const distanceFromCenter = Math.abs(levelIndex - centerIndex);
      const weight = Math.max(0.2, 2 - distanceFromCenter);
      weights.push(weight);
    }
  }

  return weights;
}

/**
 * Compute the expected score level from level probabilities.
 *
 * This mirrors the real API definition:
 *
 *   score = sum of (levelIndex * probabilityOfLevel)
 *
 * Level indexes start at 0 (lowest first), so the result is a float
 * in [0, levelCount - 1]. For example, probabilities concentrated
 * on the last of 5 levels give a score near 4.
 */
function calculateExpectedScore(probabilities: number[]): number {
  let expectedScore = 0;

  for (let levelIndex = 0; levelIndex < probabilities.length; levelIndex++) {
    const probability = probabilities[levelIndex] ?? 0;
    expectedScore = expectedScore + levelIndex * probability;
  }

  return expectedScore;
}

/**
 * Find the largest probability in a list.
 *
 * Used for the rescaled `confidence` of score answers, and returns 0
 * for an empty list instead of throwing on `Math.max(...[])`.
 */
function findHighestProbability(probabilities: number[]): number {
  let highestProbability = 0;

  for (const probability of probabilities) {
    if (probability > highestProbability) {
      highestProbability = probability;
    }
  }

  return highestProbability;
}

/**
 * Produce a mock answer for an ordered-scale (`score`) question.
 *
 * The real answer contains four pieces, and all four are built here:
 * - `probabilities`: one probability per level, keyed "0", "1", ...
 * - `legend`:        maps each key back to the level text the caller sent.
 * - `score`:         expected level (float), see `calculateExpectedScore`.
 * - `confidence`:    rescaled decisiveness, 0..1.
 */
function answerScoreQuestion(
  question: Extract<SarvamAI.SystemOneQuestion, { type: "score" }>,
  searchableStateText: string,
): Extract<SarvamAI.SystemOneAnswer, { type: "score" }> {
  // Step 1: how many levels are there, and does the state sound urgent?
  const levelCount = question.criteria.length;
  const isUrgent = stateLooksUrgent(searchableStateText);

  // Step 2: weights -> probabilities (summing to 1).
  const weights = buildScoreWeights(levelCount, isUrgent);
  const levelProbabilities = convertWeightsToProbabilities(weights);

  // Step 3: reshape the probabilities array into the API's keyed form,
  // and build the legend from the caller's level descriptions.
  const probabilities: Record<string, number> = {};
  const legend: Record<string, string> = {};

  for (let levelIndex = 0; levelIndex < levelCount; levelIndex++) {
    const key = String(levelIndex);

    probabilities[key] = levelProbabilities[levelIndex] ?? 0;

    const levelDescription = question.criteria[levelIndex] ?? "";
    legend[key] = levelDescription;
  }

  // Step 4: expected score + confidence, exactly as documented for the API.
  const score = calculateExpectedScore(levelProbabilities);
  const highestProbability = findHighestProbability(levelProbabilities);
  const confidence = calculateRescaledConfidence(
    highestProbability,
    levelCount,
  );

  return {
    type: "score",
    score: score,
    confidence: confidence,
    legend: legend,
    probabilities: probabilities,
  };
}

/**
 * Route one question to the mock answer builder for its type.
 */
function answerQuestion(
  question: SarvamAI.SystemOneQuestion,
  searchableStateText: string,
): SarvamAI.SystemOneAnswer {
  if (question.type === "noul") {
    return answerNoulQuestion(searchableStateText);
  }

  if (question.type === "choice") {
    return answerChoiceQuestion(question, searchableStateText);
  }

  // Remaining case: question.type === "score"
  return answerScoreQuestion(question, searchableStateText);
}

// ---------------------------------------------------------------------------
// Public factory
// ---------------------------------------------------------------------------

/**
 * Create the offline mock client.
 *
 * The returned object satisfies `DecisionClient`, so it can be dropped
 * in anywhere the real client is used (demos, tests, offline dev).
 *
 * For each incoming request it:
 * 1. Converts `state` to searchable text once.
 * 2. Answers every question independently, keyed by the same ids
 *    the caller used — just like the real API.
 * 3. Returns the model id the caller asked for, plus a `usage` block
 *    with `output_tokens: 0` (Prism never generates output tokens).
 */
export function createMockClient(): DecisionClient {
  const mockClient: DecisionClient = {
    async decide(
      request: SarvamAI.SystemOneRequest,
    ): Promise<SarvamAI.SystemOneResponse> {
      // Step 1: searchable text, computed once per request.
      const searchableStateText = convertStateToSearchableText(request.state);

      // Step 2: answer every question under its original id.
      const answers: Record<string, SarvamAI.SystemOneAnswer> = {};

      for (const entry of Object.entries(request.questions)) {
        const questionId = entry[0];
        const question = entry[1];

        const answer = answerQuestion(question, searchableStateText);
        answers[questionId] = answer;
      }

      // Step 3: assemble the response in the real API's shape.
      const response: SarvamAI.SystemOneResponse = {
        model: request.model,
        answers: answers,
        usage: {
          input_tokens: estimateInputTokens(request.state),
          output_tokens: 0,
        },
      };

      return response;
    },
  };

  return mockClient;
}
