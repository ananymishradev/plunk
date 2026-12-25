import type { SarvamAI } from "sarvamai";
import type { DecisionClient } from "./client.js";

/**
 * Deterministic offline stand-in for Sarvam Prism.
 *
 * NOT a model: simple keyword heuristics so the template runs/demo/tests
 * without an API key or credits. Probabilities are shaped exactly like the
 * real API (sum to 1, rescaled confidence, score legend) so downstream code
 * cannot tell the difference. Never use for real decisions.
 */

const URGENT_WORDS = [
  "urgent",
  "failing",
  "outage",
  "down",
  "critical",
  "revenue",
  "broken",
  "error",
];

const OPTION_WORDS: Record<string, string[]> = {
  billing: ["billing", "payment", "payments", "invoice", "refund", "charge", "charged"],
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
  sales: ["sales", "sale", "buy", "pricing", "quote", "enquiry", "inquiry", "demo", "purchase"],
};

function stateText(state: SarvamAI.SystemOneRequest["state"]): string {
  return (typeof state === "string" ? state : JSON.stringify(state)).toLowerCase();
}

function rescaledConfidence(topP: number, n: number): number {
  if (n <= 1) return 1;
  return Math.min(1, Math.max(0, (topP - 1 / n) / (1 - 1 / n)));
}

function normalize(weights: number[]): number[] {
  const total = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => w / total);
}

function mockAnswer(
  question: SarvamAI.SystemOneQuestion,
  state: string,
): SarvamAI.SystemOneAnswer {
  switch (question.type) {
    case "noul": {
      // Judge urgency from the state only — instructions like "Is this
      // urgent...?" would otherwise always match the word "urgent".
      const urgent = URGENT_WORDS.some((w) => state.includes(w));
      return { type: "noul", noul: urgent ? 0.92 : 0.15 };
    }
    case "choice": {
      const ids = Object.keys(question.criteria);
      const scoreOf = (id: string): number => {
        const words = OPTION_WORDS[id] ?? [id.toLowerCase()];
        return words.reduce((acc, w) => acc + (state.includes(w) ? 1 : 0), 0);
      };
      let top = ids[0]!;
      let topScore = -1;
      for (const id of ids) {
        const s = scoreOf(id);
        if (s > topScore) {
          topScore = s;
          top = id;
        }
      }
      const probabilities: Record<string, number> = {};
      const rest = ids.length > 1 ? 0.3 / (ids.length - 1) : 0;
      for (const id of ids) probabilities[id] = id === top ? 0.7 : rest;
      return {
        type: "choice",
        choice: top,
        confidence: rescaledConfidence(0.7, ids.length),
        probabilities,
      };
    }
    case "score": {
      const n = question.criteria.length;
      const urgent = URGENT_WORDS.some((w) => state.includes(w));
      const weights = question.criteria.map((_, i) => {
        if (urgent) return i + 1;
        const center = (n - 1) / 2;
        return Math.max(0.2, 2 - Math.abs(i - center));
      });
      const probs = normalize(weights);
      const probabilities: Record<string, number> = {};
      const legend: Record<string, string> = {};
      probs.forEach((p, i) => {
        probabilities[String(i)] = p;
        legend[String(i)] = question.criteria[i]!;
      });
      const score = probs.reduce((acc, p, i) => acc + i * p, 0);
      return {
        type: "score",
        score,
        confidence: rescaledConfidence(Math.max(...probs), n),
        legend,
        probabilities,
      };
    }
  }
}

export function createMockClient(): DecisionClient {
  return {
    async decide(req: SarvamAI.SystemOneRequest): Promise<SarvamAI.SystemOneResponse> {
      const state = stateText(req.state);
      const answers: Record<string, SarvamAI.SystemOneAnswer> = {};
      for (const [id, question] of Object.entries(req.questions)) {
        answers[id] = mockAnswer(question, state);
      }
      return {
        model: req.model,
        answers,
        usage: {
          input_tokens: Math.max(1, Math.ceil(JSON.stringify(req.state).length / 4)),
          output_tokens: 0,
        },
      };
    },
  };
}
