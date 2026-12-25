# Sarvam Prism TypeScript Template Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Runnable TypeScript template wrapping Sarvam Prism (`sarvamai` SDK) with a triage example, mock mode, and tests — ready for a Next.js UI later.

**Architecture:** Single ESM package. `DecisionClient` interface hides the SDK; `createPrismClient` returns the real SDK-backed client or the deterministic mock. Pure helpers (`config`, `confidence`) are testable without network. Example consumes only the interface, so a future Next.js route handler swaps in unchanged.

**Tech Stack:** TypeScript strict, `sarvamai@^1.1.25`, vitest, tsx, Node >=20.

**Spec:** `docs/superpowers/specs/2026-12-25-sarvam-prism-template-design.md`

## Global Constraints

- Runtime dep only: `sarvamai`. Dev deps: `typescript`, `vitest`, `tsx`, `@types/node`.
- Model ID exactly `sarvam-prism`; question types exactly `noul | choice | score`.
- API key from `SARVAM_API_KEY` env only, server-side; never hardcode, never client-expose.
- Mock when `PRISM_MOCK=1`; example falls back to mock (with warning) when no key set.
- No Next.js, DOM, DB, auth, or live API calls in tests.
- Project is not a git repo: skip commit steps unless `git init` is separately requested.

## Review Focus

- Missing key and not mock → clear config error before any SDK call (Task 1 test).
- Mock triage: payment keywords → `billing`, outage keywords → `technical`, urgent → high `noul` (Task 2 test).
- Answer with top probability < 0.9 → `needsReview` true; >= 0.9 → false (Task 1 test).
- SDK error (fake fetch 422) propagates as `SarvamAIError`, not swallowed/remapped (Task 2 test).
- `score` answer `score/legend/probabilities` pass through unchanged (Task 2 test).

---

### Task 1: Scaffold, config, confidence helpers

**Files:**
- Create: `package.json`, `tsconfig.json`, `.gitignore`, `.env.example`
- Create: `src/config.ts`, `src/prism/confidence.ts`, `src/index.ts` (barrel, extended later)
- Test: `test/config.test.ts`, `test/confidence.test.ts`

**Interfaces:**
- Produces: `interface PrismConfig { apiKey?: string; mock: boolean }`
- Produces: `getConfig(env?: Record<string, string | undefined>): PrismConfig` — throws `Error` naming `SARVAM_API_KEY`/`PRISM_MOCK` when neither set.
- Produces: `topProbability(answer: SarvamAI.SystemOneAnswer): number` — noul: `max(noul, 1-noul)`; choice: `probabilities[choice]`; score: max probability value.
- Produces: `needsReview(answer, threshold = 0.9): boolean` — `topProbability(answer) < threshold`.

- [ ] **Step 1: Write failing tests** for `getConfig` (key present, `PRISM_MOCK=1`, neither → throws) and `topProbability`/`needsReview` (noul 0.97→false, choice top 0.7→true, score max 0.86→true at 0.9).
- [ ] **Step 2: Run** `npm i -D typescript vitest tsx @types/node && npm i sarvamai@^1.1.25`, then `npx vitest run test/config.test.ts test/confidence.test.ts` → FAIL (modules missing).
- [ ] **Step 3: Implement** the two modules + scaffold files (`type: module`, scripts `build/typecheck/test/example`, tsconfig `strict`, `moduleResolution: bundler`, `target ES2022`).
- [ ] **Step 4: Run** tests + `npm run typecheck` → PASS.

### Task 2: Prism client + mock client

**Files:**
- Create: `src/prism/client.ts`, `src/prism/mock.ts`
- Test: `test/prism.test.ts`

**Interfaces:**
- Consumes: `PrismConfig`, `getConfig` (Task 1).
- Produces: `interface DecisionClient { decide(req: SarvamAI.SystemOneRequest): Promise<SarvamAI.SystemOneResponse> }`
- Produces: `createPrismClient(config: PrismConfig, fetchImpl?: typeof fetch): DecisionClient` — mock if `config.mock`, else `new SarvamAIClient({ apiSubscriptionKey: config.apiKey, fetch: fetchImpl })`; `await client.decisions.create(req)` (await returns parsed body).
- Produces: `createMockClient(): DecisionClient` — deterministic; generic defaults (noul 0.85 if state text suggests urgency else 0.15, choice: first option 0.7/rest split, score: middle-heavy), probabilities sum to 1, `usage.output_tokens: 0`.

- [ ] **Step 1: Write failing tests:** (a) real client with injected fake `fetch` returning canned 200 Prism JSON → answers pass through incl. `score.legend`; (b) fake fetch 422 → rejects with `SarvamAIError` (statusCode 422); (c) mock client → same shape, probabilities sum to 1.
- [ ] **Step 2: Run** `npx vitest run test/prism.test.ts` → FAIL.
- [ ] **Step 3: Implement** `client.ts` + `mock.ts`; re-export from `src/index.ts`.
- [ ] **Step 4: Run** full `npx vitest run && npm run typecheck` → PASS.

### Task 3: Triage example, runner, README, verification

**Files:**
- Create: `src/examples/triage.ts`, `src/examples/run-triage.ts`, `README.md`
- Test: `test/triage.test.ts`

**Interfaces:**
- Consumes: `DecisionClient`, `needsReview` (Tasks 1–2).
- Produces: `triageTicket(client: DecisionClient, ticket: string): Promise<TriageResult>` where `TriageResult` exposes typed `urgent` (noul), `department` (choice), `severity` (score) answers narrowed from `SystemOneAnswer` by `type`, plus `needsReview` flags. Questions: `urgent` noul "Is this urgent and revenue-impacting?", `department` choice `{billing, technical, sales}` with descriptions, `severity` score `["trivial","minor","moderate","major","critical"]`; model `sarvam-prism`.
- Produces: `run-triage.ts` prints JSON result; uses mock + warning when no key.

- [ ] **Step 1: Write failing test:** mock client + "checkout payments are failing" ticket → `department.choice === "technical"`, `urgent.type === "noul"`, result flags present.
- [ ] **Step 2: Run** `npx vitest run test/triage.test.ts` → FAIL.
- [ ] **Step 3: Implement** triage + runner; README (setup, `.env`, Prism concepts, mock mode, "Next.js later: import server-side in a route handler").
- [ ] **Step 4: Verify:** `npm run typecheck && npm test && npm run build && npm run example` → all pass, example prints probabilities (mock).

## Self-Review

- Spec coverage: SDK wrapper (T2), example all 3 types (T3), mock/offline (T2), env config (T1), Next.js-later note (T3 README). Non-goals excluded. No gaps.
- Review Focus items each pinned to a named test above.
- Types consistent across tasks (`DecisionClient.decide`, `PrismConfig`, helper names unchanged).
- Proportion: plan ≈ spec length; code bodies left to implementer where signature+tests determine them.
