import type { SarvamAI } from "sarvamai";
import type { DecisionClient } from "../prism/client.js";
import { needsReview } from "../prism/confidence.js";

type NoulAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "noul" }>;
type ChoiceAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "choice" }>;
type ScoreAnswer = Extract<SarvamAI.SystemOneAnswer, { type: "score" }>;

export interface TriageResult {
  ticket: string;
  urgent: NoulAnswer;
  department: ChoiceAnswer;
  severity: ScoreAnswer;
  /** Per-question: top probability < 0.9 → send to a human. */
  needsReview: { urgent: boolean; department: boolean; severity: boolean };
  usage: SarvamAI.SystemOneUsage;
}

function expectAnswer<T extends SarvamAI.SystemOneAnswer>(
  answers: Record<string, SarvamAI.SystemOneAnswer>,
  id: string,
  type: T["type"],
): T {
  const answer = answers[id];
  if (!answer || answer.type !== type) {
    throw new Error(
      `triageTicket: expected a '${type}' answer for question '${id}', got ${
        answer ? `'${answer.type}'` : "no answer"
      }`,
    );
  }
  return answer as T;
}

/**
 * Worked example from the Sarvam Prism docs: one state (a support ticket),
 * three typed questions answered in a single Prism call.
 *
 * Later in Next.js: call this from a server route handler / server action,
 * never from the browser (it needs the API key via the client).
 */
export async function triageTicket(
  client: DecisionClient,
  ticket: string,
): Promise<TriageResult> {
  const res = await client.decide({
    model: "sarvam-prism",
    state: ticket,
    questions: {
      urgent: {
        type: "noul",
        instructions: "Is this urgent and revenue-impacting?",
      },
      department: {
        type: "choice",
        instructions: "Which team should handle this?",
        criteria: {
          billing: "Payments or invoices",
          technical: "Bugs or outages",
          sales: "New business enquiries",
        },
      },
      severity: {
        type: "score",
        instructions: "Rate the severity.",
        criteria: ["trivial", "minor", "moderate", "major", "critical"],
      },
    },
  });

  const urgent = expectAnswer<NoulAnswer>(res.answers, "urgent", "noul");
  const department = expectAnswer<ChoiceAnswer>(res.answers, "department", "choice");
  const severity = expectAnswer<ScoreAnswer>(res.answers, "severity", "score");

  return {
    ticket,
    urgent,
    department,
    severity,
    needsReview: {
      urgent: needsReview(urgent),
      department: needsReview(department),
      severity: needsReview(severity),
    },
    usage: res.usage,
  };
}
