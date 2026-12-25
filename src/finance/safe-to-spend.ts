export interface SafeToSpendInput {
  /** Cash currently available, in rupees. */
  availableBalance: number;
  /** Income expected before the end of the spending period, in rupees. */
  expectedIncome: number;
  /** Bills and EMIs due before the end of the spending period, in rupees. */
  upcomingObligations: number;
  /** Savings amount still to set aside during this period, in rupees. */
  savingsTarget: number;
  /** Minimum cash to keep untouched, in rupees. */
  safetyBuffer: number;
  /** Days left in the period, including today. */
  daysRemaining: number;
}

export interface SafeToSpendResult {
  /** Total money left after income, obligations, savings, and buffer. */
  availableForSpending: number;
  /** Per-day allowance, rounded down to the nearest paisa. */
  safeToSpendToday: number;
  /** Amount by which obligations, savings, and buffer exceed available funds. */
  reserveShortfall: number;
  daysRemaining: number;
}

/**
 * Calculate an even daily spending allowance from explicit rupee amounts.
 * Expected income should only include dependable income due within the period.
 */
export function calculateSafeToSpend(
  input: SafeToSpendInput,
): SafeToSpendResult {
  const availableBalance = toPaise(input.availableBalance, "availableBalance");
  const expectedIncome = toPaise(input.expectedIncome, "expectedIncome");
  const upcomingObligations = toPaise(
    input.upcomingObligations,
    "upcomingObligations",
  );
  const savingsTarget = toPaise(input.savingsTarget, "savingsTarget");
  const safetyBuffer = toPaise(input.safetyBuffer, "safetyBuffer");

  if (!Number.isSafeInteger(input.daysRemaining) || input.daysRemaining < 1) {
    throw new RangeError("daysRemaining must be a positive integer");
  }

  const availablePaise = availableBalance + expectedIncome;
  const reservedPaise = upcomingObligations + savingsTarget + safetyBuffer;
  const unreservedPaise = availablePaise - reservedPaise;

  if (
    !Number.isSafeInteger(availablePaise) ||
    !Number.isSafeInteger(reservedPaise) ||
    !Number.isSafeInteger(unreservedPaise)
  ) {
    throw new RangeError("combined amounts exceed the supported range");
  }

  const spendablePaise = Math.max(0, unreservedPaise);
  const shortfallPaise = Math.max(0, -unreservedPaise);

  return {
    availableForSpending: spendablePaise / 100,
    safeToSpendToday: Math.floor(spendablePaise / input.daysRemaining) / 100,
    reserveShortfall: shortfallPaise / 100,
    daysRemaining: input.daysRemaining,
  };
}

function toPaise(amount: number, fieldName: string): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError(fieldName + " must be a finite, non-negative amount");
  }

  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(fieldName + " exceeds the supported range");
  }

  return paise;
}
