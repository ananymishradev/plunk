
# Sarvam Prism Personal Finance Prototype

A command-line prototype for a personal-finance decision engine built with
TypeScript and Sarvam Prism. It calculates a cash-flow budget with ordinary
code, then asks Prism to select a fixed **adviser-review prompt** from the
financial context you enter.

> **Important:** This prototype does not recommend securities, choose investment
> percentages, or place trades. Every Prism result is for registered-adviser
> review only. Get qualified SEBI/compliance advice before using it with clients.

## Requirements

- Node.js 20 or newer
- npm
- A Sarvam API key for `npm run planner`

## Setup

```bash
npm install
cp .env.example .env
```

Edit `.env` and set your key:

```dotenv
SARVAM_API_KEY=your-key
```

The planner loads `.env` automatically. `.env` is ignored by Git; do not commit
it, paste the key into source code, or expose it in a browser. The planner
requires live Prism and refuses `PRISM_MOCK=1`.

## Run the budget and adviser-review planner

```bash
npm run planner
```

The planner first explains what data will be sent to Sarvam. Type `yes` to
consent, or anything else to cancel before entering financial data. Do not enter
account numbers, passwords, card numbers, or other credentials.

### Input parameters

All money values are entered in rupees. Amounts must be non-negative. Days and
months must be positive whole numbers.

| Prompt | What to enter |
| --- | --- |
| Current available balance | Spendable cash balance now |
| Dependable income arriving before this period ends | Expected income you can rely on before the period ends; enter `0` if none |
| Bills and EMIs still due this period | Obligations not yet paid |
| Savings to set aside this period | Amount you intend to reserve for savings; enter `0` if none |
| Cash buffer to leave untouched | Amount to keep out of the spending pool |
| Days remaining in this period | Count today as one of the remaining days |
| Outstanding credit-card debt | Current unpaid card debt; enter `0` if none |
| Current emergency-fund balance | Amount already held for emergencies |
| Monthly essential expenses | Approximate monthly essential costs |
| Amount you are considering investing | Your proposed amount, not an amount calculated by Prism |
| Investment goal horizon | Time until the goal, in months |
| Self-reported risk tolerance | `low`, `moderate`, or `high` |
| Investment ideas for adviser review | Free text, such as `Nifty 50, blockchain, memecoin` |

The terminal calculation is:

```text
flexible spending pool =
  max(0, balance + dependable income - bills/EMIs - savings set-aside - cash buffer)

safe daily spending =
  flexible spending pool / days remaining, rounded down to the nearest paisa
```

If reserves exceed balance plus dependable income, the pool and daily spending
amount are zero, and the shortfall is displayed. These budget figures do **not**
determine how much to invest.

### What Prism does

Prism receives the entered financial context after consent and chooses one of
these fixed options for an adviser to review:

- `pay_credit_card_debt`
- `build_emergency_reserve`
- `review_near_term_goal`
- `review_sip_cashflow`
- `review_asset_suitability`
- `collect_more_information`

Prism returns the choice and probabilities; it does not write an explanation or
calculate an allocation. If you report any credit-card debt, ordinary code
overrides the routed action to `pay_credit_card_debt`. The model suggestion and
the override are both included in the structured output. Adviser approval is
always required, even when the model probability is high.

The planner prints a structured review record containing the submitted inputs,
model suggestion, probabilities, model name, token usage, timestamp, and any
rule override. It prints this record to the terminal; it does not save a log
file.

## Sample run

Example inputs (the investment ideas are user-provided, not endorsed):

```text
Type yes to continue: yes
Current available balance (₹): 50000
Dependable income arriving before this period ends (₹, enter 0 if none): 0
Bills and EMIs still due this period (₹): 10000
Savings to set aside this period (₹, enter 0 if none): 5000
Cash buffer to leave untouched (₹): 5000
Days remaining in this period, including today: 10
Outstanding credit-card debt (₹, enter 0 if none): 0
Current emergency-fund balance (₹): 100000
Monthly essential expenses (₹): 25000
Amount you are considering investing (₹): 10000
Investment goal horizon (months): 60
Self-reported risk tolerance (low, moderate, high): moderate
Investment ideas for adviser review (comma-separated): Nifty 50, blockchain, memecoin
```

The cash calculation is deterministic:

```text
Balance entered: ₹50,000.00
Expected income: ₹0.00
Reserve for bills/EMIs: ₹10,000.00
Savings set-aside: ₹5,000.00
Cash buffer: ₹5,000.00
Safe daily spending amount: ₹3,000.00
Flexible spending pool after reserves: ₹30,000.00
```

The following is **illustrative output only**; a live Prism response may select
a different review prompt and return different probabilities:

```text
ADVISER REVIEW REQUIRED — do not act on this output.
Prism suggestion: Review suitability of the proposed ideas (review_asset_suitability)
Action routed for adviser: Review suitability of the proposed ideas
Prism probability for its suggestion: 0.570
Model confidence below review threshold: true
Model: sarvam-prism

Structured review record:
{
  "input": {
    "availableBalance": 50000,
    "expectedIncome": 0,
    "upcomingObligations": 10000,
    "savingsTarget": 5000,
    "safetyBuffer": 5000,
    "daysRemaining": 10,
    "creditCardDebt": 0,
    "emergencyFundBalance": 100000,
    "monthlyEssentialExpenses": 25000,
    "proposedInvestmentAmount": 10000,
    "goalHorizonMonths": 60,
    "selfReportedRiskTolerance": "moderate",
    "proposedInvestmentIdeas": "Nifty 50, blockchain, memecoin"
  },
  "modelSuggestion": "review_asset_suitability",
  "actionForAdviser": "review_asset_suitability",
  "probabilities": {
    "pay_credit_card_debt": 0.03,
    "build_emergency_reserve": 0.05,
    "review_near_term_goal": 0.1,
    "review_sip_cashflow": 0.2,
    "review_asset_suitability": 0.57,
    "collect_more_information": 0.05
  },
  "confidenceNeedsReview": true,
  "adviserApprovalRequired": true,
  "ruleOverride": null,
  "model": "sarvam-prism",
  "usage": {
    "input_tokens": 300,
    "output_tokens": 0
  },
  "createdAt": "2026-12-25T12:00:00.000Z"
}
```

If the sample instead reports credit-card debt greater than zero,
`actionForAdviser` becomes `pay_credit_card_debt`; `modelSuggestion` remains
visible so the code override is auditable.

## Other commands

| Command | Description | API key |
| --- | --- | --- |
| `npm run example` | Support-ticket Prism example; uses mock mode when no key is set | Optional |
| `npm run example:safe-to-spend` | Offline safe-to-spend calculation example | Not needed |
| `npm run planner` | Interactive budget calculation and live Prism adviser-review flow | Required |
| `npm test` | Run the offline Vitest suite | Not needed |
| `npm run typecheck` | Type-check the project | Not needed |
| `npm run build` | Build JavaScript and declarations into `dist/` | Not needed |

## Project layout

```text
src/
  config.ts                         Environment configuration
  prism/client.ts                   Sarvam SDK client and mock client
  prism/confidence.ts               Probability and review helpers
  finance/safe-to-spend.ts          Deterministic budget calculation
  finance/investment-review.ts      Fixed Prism choices and adviser routing
  finance/allocation.ts             User-supplied percentage calculator
  examples/run-budget-planner.ts    Interactive terminal planner
  examples/run-safe-to-spend.ts     Offline calculation example
  examples/triage.ts                Prism triage example
test/                               Offline unit tests
```

The percentage calculator is a separate utility; the investment-review planner
does not use it to create a portfolio split.
