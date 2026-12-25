import { calculateSafeToSpend } from "../finance/safe-to-spend.js";

const result = calculateSafeToSpend({
  availableBalance: 28_000,
  expectedIncome: 0,
  upcomingObligations: 9_500,
  savingsTarget: 5_000,
  safetyBuffer: 3_000,
  daysRemaining: 10,
});

console.log(JSON.stringify(result, null, 2));
