import type { SarvamAI } from "sarvamai";

import type { DecisionClient } from "../prism/client.js";
import { needsReview } from "../prism/confidence.js";

/**
 * Worked example: support-ticket triage with Sarvam Prism.
 *
 * The idea, in one sentence:
 * Send one support ticket ("state") to Prism together with three typed
 * questions, and get three structured answers back in a single call:
 *
 *   1. `urgent`     (noul)   -> "Is this urgent and revenue-impacting?"
 *   2. `department` (choice) -> "Which team should handle this?"
 *   3. `severity`   (score)  -> "Rate the severity, trivial..critical."
 *
 * This example is taken from the Sarvam Prism documentation, because it
 * nicely shows all three question types that Prism supports.
 *
 * Later, in Next.js: call `triageTicket()` from a server route handler
 * or server action. Never call it from browser code — it leads to the
 * API key, and the key must stay on the server.
 */

// ---------------------------------------------------------------------------
// Answer types
// ---------------------------------------------------------------------------

/**
 * Narrowed answer types, one per question in this example.
 *
 * Prism returns a discriminated union: every answer carries a `type`
 * field ("noul" | "choice" | "score"), and TypeScript can narrow the
 * union with `Extract<...>` so each field below has exactly the
 * properties that belong to its type — no casting at call sites.
 */
type NoulAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "noul" }>;
type ChoiceAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "choice" }>;
type ScoreAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "score" }>;

/**
 * Everything `triageTicket()` learned about one ticket.
 */
export interface TriageResult {
  /** The original ticket text that was sent as Prism's `state`. */
  ticket: string;

  /** P(yes) for "Is this urgent and revenue-impacting?" */
  urgent: NoulAnswer;

  /** Winning team plus probabilities for every team. */
  department: ChoiceAnswer;

  /** Expected severity level (0 = trivial .. 4 = critical) plus legend. */
  severity: ScoreAnswer;

  /**
   * Per-question human-review flags.
   *
   * `true` means "top probability is below 0.9 — a person should check
   * this answer before the app acts on it automatically".
   */
  needsReview: {
    urgent: boolean;
    department: boolean;
    severity: boolean;
  };

  /** Token usage reported by the API for this call. */
  usage: SarvamAI.SystemOneUsage;
}

// ---------------------------------------------------------------------------
// The questions we ask Prism
// ---------------------------------------------------------------------------

/**
 * The three typed questions, exactly as they are sent to Prism.
 *
 * Kept in their own function so the request shape is easy to read,
 * copy, and adapt for a real product. Each question needs:
 *
 * - `type`:         "noul" | "choice" | "score"
 * - `instructions`: what to ask about the state (the ticket)
 * - `criteria`:     for choice, option id -> when that option applies;
 *                   for score, level descriptions, lowest first.
 *
 * Kept as a named function (rather than an inline literal buried inside
 * `triageTicket`) so the flow of `triageTicket` reads top-to-bottom.
 */
function buildTriageQuestions(): SarvamAI.SystemOneRequest["questions"] {
  const questions: SarvamAI.SystemOneRequest["questions"] = {
    // Question 1: yes/no.
    // Answer shape: { type: "noul", noul: <probability of yes> }
    urgent: {
      type: "noul",
      instructions: "Is this urgent and revenue-impacting?",
    },

    // Question 2: pick exactly one team.
    // Each criterion describes *when* that option is the right answer.
    // Answer shape: { type: "choice", choice, confidence, probabilities }
    department: {
      type: "choice",
      instructions: "Which team should handle this?",
      criteria: {
        billing: "Payments or invoices",
        technical: "Bugs or outages",
        sales: "New business enquiries",
      },
    },

    // Question 3: ordered severity scale, lowest level first.
    // Answer shape: { type: "score", score, confidence, legend, probabilities }
    // `score` is a float in [0, 4] here (expected level).
    severity: {
      type: "score",
      instructions: "Rate the severity.",
      criteria: ["trivial", "minor", "moderate", "major", "critical"],
    },
  };

  return questions;
}

// ---------------------------------------------------------------------------
// Reading the answers back safely
// ---------------------------------------------------------------------------

/**
 * Fetch one answer from Prism's response and check its type.
 *
 * Why check at runtime when TypeScript already knows the shape?
 * Because TypeScript types describe what the API *promises* to return.
 * If the API (or a mock, or a future provider) returns something else —
 * a missing question id, or an answer of the wrong type — this function
 * fails loudly with a useful message instead of letting `undefined`
 * flow into the app and explode somewhere confusing.
 *
 * @param answers  The full answers map from the Prism response.
 * @param questionId  The id we sent, e.g. "urgent".
 * @param expectedType  The answer type we expect, e.g. "noul".
 */
function getRequiredAnswerOfType<AnswerType extends SarvamAI.SystemOneAnswer>(
  answers: Record<string, SarvamAI.SystemOneAnswer>,
  questionId: string,
  expectedType: AnswerType["type"],
): AnswerType {
  const answer = answers[questionId];

  // Case 1: the API did not answer this question at all.
  if (answer === undefined) {
    throw new Error(
      "triageTicket: expected a '" +
        expectedType +
        "' answer for question '" +
        questionId +
        "', got no answer",
    );
  }

  // Case 2: it answered, but with the wrong type.
  if (answer.type !== expectedType) {
    throw new Error(
      "triageTicket: expected a '" +
        expectedType +
        "' answer for question '" +
        questionId +
        "', got '" +
        answer.type +
        "'",
    );
  }

  // The checks above prove the runtime shape matches AnswerType,
  // so this cast is safe.
  return answer as AnswerType;
}

// ---------------------------------------------------------------------------
// Main entry point
// ---------------------------------------------------------------------------

/**
 * Triage one support ticket using Prism.
 *
 * Steps:
 * 1. Build the three typed questions.
 * 2. Send one request: the ticket is the `state`, the questions are
 *    asked all together (cheaper in tokens than three separate calls,
 *    because the state is only counted once).
 * 3. Pull each answer out by its question id, with a type check.
 * 4. Compute a human-review flag per question (`needsReview`).
 * 5. Return everything in one flat, easy-to-use object.
 *
 * @param client  Any `DecisionClient` — real SDK client or mock.
 * @param ticket  The support ticket text to triage.
 */
export async function triageTicket(
  client: DecisionClient,
  ticket: string,
): Promise<TriageResult> {
  // Step 1 + 2: build the request and send it in one call.
  const request: SarvamAI.SystemOneRequest = {
    model: "sarvam-prism",
    state: ticket,
    questions: buildTriageQuestions(),
  };

  const response = await client.decide(request);

  // Step 3: extract the three answers, each with its expected type.
  const urgentAnswer = getRequiredAnswerOfType<NoulAnswer>(
    response.answers,
    "urgent",
    "noul",
  );

  const departmentAnswer = getRequiredAnswerOfType<ChoiceAnswer>(
    response.answers,
    "department",
    "choice",
  );

  const severityAnswer = getRequiredAnswerOfType<ScoreAnswer>(
    response.answers,
    "severity",
    "score",
  );

  // Step 4 + 5: assemble the result, including review flags.
  const result: TriageResult = {
    ticket: ticket,
    urgent: urgentAnswer,
    department: departmentAnswer,
    severity: severityAnswer,
    needsReview: {
      urgent: needsReview(urgentAnswer),
      department: needsReview(departmentAnswer),
      severity: needsReview(severityAnswer),
    },
    usage: response.usage,
  };

  return result;
}
