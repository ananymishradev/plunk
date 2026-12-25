# Sarvam Prism TypeScript Template

Basic TypeScript template for an AI product built on **Sarvam Prism**, a
System-1 *decision* model. Prism does not generate text and needs no output
parsing: you send a `state` (the input to decide on) plus typed `questions`,
and it returns a calibrated probability for every option, in one fast call.

| Question type | Use for | Answer |
| --- | --- | --- |
| `noul` | yes/no | `noul`: probability of yes |
| `choice` | pick one of your options (2–255) | `choice`, `confidence`, `probabilities` |
| `score` | ordered scale (2–10 levels) | `score` (expected level), `legend`, `probabilities` |

Typical uses: routing, triage, moderation, judging agent runs, security
checks, scoring — anywhere you would otherwise prompt a chat model to
"reply with one of these labels" and then parse the reply.

## Quickstart

Requires Node >= 20.

```bash
npm install

# Offline demo with the deterministic mock client (no key, no credits):
npm run example

# Live demo against Sarvam Prism:
SARVAM_API_KEY=<your-key> npm run example
# optional custom ticket:
SARVAM_API_KEY=<your-key> npm run example "I need a refund for a double charge"
```

With no `SARVAM_API_KEY` set, the example runs in mock mode and says so.
To force mock mode explicitly: `PRISM_MOCK=1 npm run example`.

Copy `.env.example` as a starting point for your env vars. The app reads
plain `process.env` (no implicit `.env` loading in plain Node/tsx — export
the vars in your shell, or use your platform's env handling; Next.js loads
`.env.local` automatically later).

## Commands

| Command | What |
| --- | --- |
| `npm run example` | Run the support-ticket triage demo |
| `npm test` | Vitest suite (offline; fake fetch + mock client) |
| `npm run typecheck` | `tsc --noEmit` (strict) |
| `npm run build` | Emit JS + declarations to `dist/` |

## Code map

```
src/
  config.ts            getConfig(): { apiKey?, mock } from SARVAM_API_KEY / PRISM_MOCK
  prism/client.ts      DecisionClient interface + createPrismClient() (official sarvamai SDK)
  prism/mock.ts        Deterministic offline mock with the same interface/shape
  prism/confidence.ts  topProbability() and needsReview(answer, threshold = 0.9)
  examples/triage.ts   Worked example: urgent (noul) + department (choice) + severity (score)
  examples/run-triage.ts  Runnable demo (`npm run example`)
  index.ts             Public exports
test/                  config, confidence, client (injected fake fetch), triage
```

## Using it in your own feature

```ts
import { getConfig, createPrismClient, needsReview } from "./src/index.ts";

const client = createPrismClient(getConfig()); // server-side only

const res = await client.decide({
  model: "sarvam-prism",
  state: { invoice: { vendor: "Acme", total: 1250, status: "overdue" } },
  questions: {
    follow_up: {
      type: "score",
      instructions: "How urgent is follow-up?",
      criteria: ["Can wait", "This week", "Today"],
    },
  },
});

const answer = res.answers.follow_up!; // discriminated by `answer.type`
if (answer.type === "score") console.log(answer.score, answer.legend);
console.log("human review?", needsReview(answer)); // top probability < 0.9
```

Notes:

- **Confidence:** act automatically when the *top probability* is >= ~0.9
  and route the rest to a human (`needsReview`). The SDK's `confidence`
  field is rescaled (0 = even split); `topProbability()` gives the raw value.
- **Limits:** 32,768 tokens per question, 2–255 `choice` options, 2–10
  `score` levels, 60s per request. State is never truncated — oversized
  input fails the whole request with 422.
- **Errors:** SDK `SarvamAIError`s propagate with `statusCode`. Retryable
  failures (429/502/503) are retried by the SDK (default 2 retries).
- **Key handling:** `SARVAM_API_KEY` is server-side only. Never hardcode it
  or expose it to a browser (no `NEXT_PUBLIC_` prefix).

## Next.js (later stage)

This package is shaped to drop into Next.js unchanged:

1. Scaffold the app (`npx create-next-app@latest`) or add `app/` routes here.
2. Add a server route handler, e.g. `app/api/triage/route.ts`, that imports
   `triageTicket(createPrismClient(getConfig()), ticket)` and returns JSON.
3. Put `SARVAM_API_KEY` in `.env.local` (server-only env var).
4. Build the UI against that route: render `department` + `probabilities`,
   and flag answers where `needsReview` is true for a human.

## Links

- Prism docs: https://docs.sarvam.ai/api/token-factory/models/sarvam-prism
- Prism launch post: https://www.sarvam.ai/blogs/sarvam-prism
- JS SDK: `sarvamai` on npm (`SarvamAIClient`, `client.decisions.create`)
