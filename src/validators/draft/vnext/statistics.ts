/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * The statistics of method `iep-stats/1` (intent-eval-lab 129), written as pure
 * functions so the write-side validator can refuse a row whose emitted
 * statistics do not follow from its counts. This is an invariant check on a
 * contract, not a gate: no policy is applied here.
 *
 * Number rule (Core RFC 017, revision 2026-12-16, section 6):
 *   - counts are JSON integers;
 *   - every statistic is the binary64 result rounded to the nearest value with
 *     six decimal places and written without an exponent;
 *   - a reader recomputes from the counts in binary64 and accepts an emitted
 *     value within `DRAFT_RECOMPUTE_TOLERANCE` of its own result. That is half a
 *     unit in the sixth place, the rounding the encoding allows, plus the 1e-9
 *     that method 129 section 4 allows between two unrounded implementations;
 *   - a decision never uses a rounded statistic. It uses the algebraic test of
 *     method 129 section 5 on the counts (`meetsLowerBound`).
 */

/** Two-sided 95% standard normal quantile (method 129 section 4). */
export const DRAFT_Z_95 = 1.959963984540054;
/**
 * The multiplier of the minimum detectable effect, exactly as method 129
 * section 8.2 writes it: `1.960 + 0.842`. The method states these two quantiles
 * to three decimals, unlike the interval quantile above, and this draft follows
 * the method text so one published formula gives one value.
 */
export const DRAFT_MDE_MULTIPLIER = 2.802;
/** Decimal places every emitted statistic carries. */
export const DRAFT_STATISTIC_DECIMALS = 6;
/** Largest accepted gap between an emitted statistic and its recomputed value. */
export const DRAFT_RECOMPUTE_TOLERANCE = 5e-7 + 1e-9;

const SCALE = 10 ** DRAFT_STATISTIC_DECIMALS;

export interface DraftTally {
  readonly graded: number;
  readonly passed: number;
}

function clamp(value: number, low: number, high: number): number {
  return Math.min(high, Math.max(low, value));
}

/** True when `value` has at most six decimal places. */
export function isEncodedStatistic(value: number): boolean {
  return Math.round(value * SCALE) / SCALE === value;
}

/** True when an emitted statistic agrees with its recomputed value. */
export function statisticAgrees(emitted: number, recomputed: number): boolean {
  return Math.abs(emitted - recomputed) <= DRAFT_RECOMPUTE_TOLERANCE;
}

/** Wilson score interval, two-sided 95%, clamped to [0, 1]. Needs `graded >= 1`. */
export function wilsonInterval(tally: DraftTally): { lower: number; upper: number } {
  const n = tally.graded;
  const rate = tally.passed / n;
  const z2 = DRAFT_Z_95 * DRAFT_Z_95;
  const denominator = 1 + z2 / n;
  const center = (rate + z2 / (2 * n)) / denominator;
  const half = (DRAFT_Z_95 * Math.sqrt((rate * (1 - rate)) / n + z2 / (4 * n * n))) / denominator;
  return { lower: clamp(center - half, 0, 1), upper: clamp(center + half, 0, 1) };
}

/**
 * Pass-all-k estimate: the chance that all `k` trials pass, `C(passed, k) /
 * C(graded, k)`. This is not pass@k (at least one of k). Needs `1 <= k <= graded`.
 */
export function passAllKEstimate(tally: DraftTally, k: number): number {
  let estimate = 1;
  for (let i = 0; i < k; i += 1) estimate *= (tally.passed - i) / (tally.graded - i);
  return Math.max(0, estimate);
}

/** Newcombe hybrid score interval for `with - without` (method 129 section 8.1). */
export function newcombeInterval(
  withArm: DraftTally,
  withoutArm: DraftTally,
): { difference: number; lower: number; upper: number } {
  const p1 = withArm.passed / withArm.graded;
  const p2 = withoutArm.passed / withoutArm.graded;
  const w1 = wilsonInterval(withArm);
  const w2 = wilsonInterval(withoutArm);
  const difference = p1 - p2;
  return {
    difference,
    lower: clamp(difference - Math.hypot(p1 - w1.lower, w2.upper - p2), -1, 1),
    upper: clamp(difference + Math.hypot(w1.upper - p1, p2 - w2.lower), -1, 1),
  };
}

/**
 * Minimum detectable effect at 80% power (method 129 section 8.2), with the
 * mean of the two arms' rates as the reference rate. Method 129 states the
 * formula for equal arms. For unequal arms this draft uses the smaller arm,
 * which is the conservative reading; the method has not yet ruled on it.
 */
export function minimumDetectableEffect(
  withArm: DraftTally,
  withoutArm: DraftTally,
): { mde: number; reference_rate: number } {
  const reference = (withArm.passed / withArm.graded + withoutArm.passed / withoutArm.graded) / 2;
  const n = Math.min(withArm.graded, withoutArm.graded);
  return {
    mde: DRAFT_MDE_MULTIPLIER * Math.sqrt((2 * reference * (1 - reference)) / n),
    reference_rate: reference,
  };
}

/** Smallest `graded` at which a perfect record clears `threshold` (method 129 section 6). */
export function zeroFailureFloor(threshold: number): number {
  return Math.ceil((DRAFT_Z_95 * DRAFT_Z_95 * threshold) / (1 - threshold));
}

/**
 * The exact comparison of method 129 section 5: the Wilson lower bound is at
 * least `threshold` exactly when the rate is at least `threshold` and
 * `graded * (rate - threshold)^2 >= z^2 * threshold * (1 - threshold)`.
 */
export function meetsLowerBound(tally: DraftTally, threshold: number): boolean {
  const rate = tally.passed / tally.graded;
  return (
    rate >= threshold &&
    tally.graded * (rate - threshold) ** 2 >= DRAFT_Z_95 * DRAFT_Z_95 * threshold * (1 - threshold)
  );
}
