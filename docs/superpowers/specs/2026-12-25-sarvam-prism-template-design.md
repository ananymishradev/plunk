# Sarvam Prism TypeScript Template — Design

## Intent

Basic, runnable TypeScript template for an AI product built on a System-1
decision model (Sarvam Prism), structured so a Next.js UI can be added later
without rewriting the model layer. Prism does not generate text: it scores
typed questions (`noul` yes/no, `choice`, `score`) about a `state` and returns
calibrated probabilities per option.

## Goals

- Typed wrapper over official `sarvamai` SDK (`client.decisions.create`).
- One worked example covering all three question types.
- Runs and tests pass offline (no API key / no credits needed) via mock mode.
- Server-side only API-key handling, ready for Next.js route handlers later.

## Non-Goals

- No Next.js app yet (later stage, per request).
- No chat/generation models, streaming, images, auth, DB, or UI.
- No live API call in tests or CI.

## Approaches Considered

1. **Official `sarvamai` SDK (picked by user).** `SarvamAIClient` +
   `decisions.create`; SDK types (`SarvamAI.SystemOneRequest/Response`),
   built-in retries/timeouts, injectable `fetch` for tests. Trade-off: tied
   to SDK surface (pinned/fast-moving 1.x line).
2. Thin typed `fetch` client against `POST /v2/systemone`. No dependency,
   full control. Trade-off: hand-rolled errors/retries, more code to maintain.
3. Monorepo now (`apps/web` + `packages/prism`). Cleanest end-state for
   Next.js. Trade-off: workspace/tooling overhead before any product code.

## Design (single package, ESM TypeScript)

```
package.json            sarvamai runtime dep; tsx/vitest/typescript devDeps
tsconfig.json           strict, modern ESM (moduleResolution: bundler)
.env.example            SARVAM_API_KEY=, optional PRISM_MOCK=1
src/
  index.ts              public exports
  config.ts             getConfig(env): { apiKey?, mock } — validates key unless mock
  prism/client.ts       DecisionClient interface + createPrismClient(config):
                        wraps SarvamAIClient, decide(state, questions)
  prism/mock.ts         deterministic mock DecisionClient (keyword heuristics
                        for the triage example; safe defaults otherwise)
  prism/confidence.ts   topProbability(answer), needsReview(answer, 0.9)
  examples/triage.ts    support-ticket triage: urgent (noul) + department
                        (choice) + severity (score), threshold routing
  examples/run-triage.ts  executable demo (mock when PRISM_MOCK=1 / no key)
test/prism.test.ts      injected fake fetch through SDK options + mock client
                        + confidence helpers
README.md               setup, Prism concepts, Next.js-next-steps note
```

Key calls (builder's, correctable):
- `DecisionClient` interface decouples example/tests from SDK; Next.js API
  route later imports `createPrismClient()` server-side only.
- Mock mode is explicit (`PRISM_MOCK=1`) and the demo falls back to it with a
  printed warning when no key is set, so a first run never fails on config.
- No zod: config checks env presence only; question-shape
  validation stays with the API/SDK (422 with `param` path).
- Errors: SDK `SarvamAIError` propagates; example prints status/message.
  Retry policy = SDK defaults (`maxRetries: 2`).

## Verification

- `npm install && npm run typecheck && npm test && npm run build`
- `npm run example` (mock) prints triage result with probabilities.
- Live call only if user provides key: `SARVAM_API_KEY=... npm run example`.

## Later (out of scope now)

Next.js: `app/api/triage/route.ts` calls `triageTicket()` server-side;
UI posts ticket text, renders `choice/probabilities`, flags <0.9 for review.
