export interface AllocationBucket {
  name: string;
  percentage: number;
}

export interface BucketAllocation extends AllocationBucket {
  amount: number;
}

/**
 * Split a rupee amount using percentages supplied by the user.
 * Integer paise and largest remainders ensure the allocations add up exactly.
 */
export function allocateByPercentages(
  amount: number,
  buckets: AllocationBucket[],
): BucketAllocation[] {
  const totalPaise = toPaise(amount);

  if (buckets.length === 0) {
    throw new RangeError("at least one allocation bucket is required");
  }

  const names = new Set<string>();
  const percentagesInBasisPoints: number[] = [];

  for (const bucket of buckets) {
    const normalizedName = bucket.name.trim().toLowerCase();
    if (normalizedName === "") {
      throw new RangeError("bucket names cannot be empty");
    }
    if (names.has(normalizedName)) {
      throw new RangeError("bucket names must be unique");
    }
    names.add(normalizedName);

    if (
      !Number.isFinite(bucket.percentage) ||
      bucket.percentage < 0 ||
      bucket.percentage > 100
    ) {
      throw new RangeError("bucket percentages must be between 0 and 100");
    }

    const basisPoints = Math.round(bucket.percentage * 100);
    if (Math.abs(bucket.percentage * 100 - basisPoints) > 1e-8) {
      throw new RangeError("bucket percentages can have at most two decimals");
    }
    percentagesInBasisPoints.push(basisPoints);
  }

  if (percentagesInBasisPoints.reduce((sum, value) => sum + value, 0) !== 10_000) {
    throw new RangeError("bucket percentages must total exactly 100");
  }

  const allocations = percentagesInBasisPoints.map((basisPoints) => {
    const numerator = BigInt(totalPaise) * BigInt(basisPoints);
    return {
      paise: Number(numerator / 10_000n),
      remainder: Number(numerator % 10_000n),
    };
  });

  let remainingPaise =
    totalPaise -
    allocations.reduce((sum, allocation) => sum + allocation.paise, 0);
  const remainderOrder = allocations
    .map((allocation, index) => ({ index, remainder: allocation.remainder }))
    .sort((left, right) => right.remainder - left.remainder);

  for (let index = 0; remainingPaise > 0; index++) {
    const next = remainderOrder[index];
    if (next === undefined) {
      throw new Error("unable to distribute rounding remainder");
    }
    const allocation = allocations[next.index];
    if (allocation === undefined) {
      throw new Error("unable to distribute rounding remainder");
    }
    allocation.paise += 1;
    remainingPaise -= 1;
  }

  return buckets.map((bucket, index) => ({
    name: bucket.name.trim(),
    percentage: bucket.percentage,
    amount: (allocations[index]?.paise ?? 0) / 100,
  }));
}

function toPaise(amount: number): number {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError("amount must be a finite, non-negative amount");
  }

  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError("amount exceeds the supported range");
  }

  return paise;
}
