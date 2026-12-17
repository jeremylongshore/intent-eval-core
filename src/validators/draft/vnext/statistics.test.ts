/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * The statistics functions against the worked examples published in the lab
 * methods (intent-eval-lab 129 and 130). The expected numbers below are copied
 * from the method documents, not produced by this code.
 */

import { describe, expect, it } from 'vitest';
import {
  DRAFT_MDE_MULTIPLIER,
  DRAFT_RECOMPUTE_TOLERANCE,
  DRAFT_Z_95,
  isEncodedStatistic,
  meetsLowerBound,
  minimumDetectableEffect,
  newcombeInterval,
  passAllKEstimate,
  statisticAgrees,
  wilsonInterval,
  zeroFailureFloor,
} from './statistics.js';

const tally = (passed: number, graded: number) => ({ graded, passed });

describe('Wilson interval (method 129 section 4.1)', () => {
  it.each([
    [3, 3, 0.439],
    [5, 5, 0.566],
    [10, 10, 0.722],
    [20, 20, 0.839],
    [30, 30, 0.886],
  ])('%i of %i has lower bound %f', (passed, graded, lower) => {
    const interval = wilsonInterval(tally(passed, graded));
    expect(interval.lower).toBeCloseTo(lower, 3);
    expect(interval.upper).toBeLessThanOrEqual(1);
    expect(interval.upper).toBeGreaterThan(0.999999);
  });

  it.each([
    [9, 10, 0.596, 0.982],
    [8, 10, 0.49, 0.943],
    [27, 30, 0.744, 0.965],
    [29, 30, 0.833, 0.994],
  ])('%i of %i is [%f, %f]', (passed, graded, lower, upper) => {
    const interval = wilsonInterval(tally(passed, graded));
    expect(interval.lower).toBeCloseTo(lower, 3);
    expect(interval.upper).toBeCloseTo(upper, 3);
  });

  it('stays inside [0, 1] at both ends', () => {
    const none = wilsonInterval(tally(0, 7));
    expect(none.lower).toBeGreaterThanOrEqual(0);
    expect(none.lower).toBeLessThan(1e-12);
    expect(wilsonInterval(tally(7, 7)).upper).toBeLessThanOrEqual(1);
    expect(wilsonInterval(tally(0, 1)).upper).toBeLessThan(1);
  });

  it('uses the quantile the method states', () => {
    expect(DRAFT_Z_95).toBe(1.959963984540054);
  });
});

describe('exact decision and floors (method 129 sections 5 and 6)', () => {
  it.each([
    [0.5, 4],
    [0.6, 6],
    [0.7, 9],
    [0.8, 16],
    [0.9, 35],
  ])('a threshold of %f needs %i trials with no failure', (threshold, floor) => {
    expect(zeroFailureFloor(threshold)).toBe(floor);
    expect(meetsLowerBound(tally(floor, floor), threshold)).toBe(true);
    expect(meetsLowerBound(tally(floor - 1, floor - 1), threshold)).toBe(false);
  });

  it('agrees with the rounded bound away from the threshold and needs no square root near it', () => {
    expect(meetsLowerBound(tally(18, 20), 0.6)).toBe(true);
    expect(meetsLowerBound(tally(11, 20), 0.6)).toBe(false);
    // A rate above the threshold is not enough: the lower bound must clear it.
    expect(meetsLowerBound(tally(13, 20), 0.6)).toBe(false);
  });

  it('88 of 100 is the fewest correct items that reach 0.80 (method 130 section 6)', () => {
    expect(meetsLowerBound(tally(88, 100), 0.8)).toBe(true);
    expect(meetsLowerBound(tally(87, 100), 0.8)).toBe(false);
  });
});

describe('pass-all-k (method 129 section 7)', () => {
  it.each([
    [1, 0.9, 0.596],
    [3, 0.7, 0.212],
    [5, 0.5, 0.075],
  ])('9 of 10 at k=%i: estimate %f, bound %f', (k, estimate, bound) => {
    expect(passAllKEstimate(tally(9, 10), k)).toBeCloseTo(estimate, 3);
    expect(wilsonInterval(tally(9, 10)).lower ** k).toBeCloseTo(bound, 3);
  });

  it('is zero when fewer than k trials passed, and never negative', () => {
    expect(passAllKEstimate(tally(2, 10), 3)).toBe(0);
    expect(passAllKEstimate(tally(0, 10), 2)).toBe(0);
  });

  it('is the all-k estimate, not pass@k', () => {
    // 18 of 20 at k=3: C(18,3)/C(20,3) = 816/1140.
    expect(passAllKEstimate(tally(18, 20), 3)).toBeCloseTo(816 / 1140, 12);
  });
});

describe('baseline difference and MDE (method 129 section 8)', () => {
  it('10 of 10 against 6 of 10 gives [0.038, 0.687]', () => {
    const interval = newcombeInterval(tally(10, 10), tally(6, 10));
    expect(interval.difference).toBeCloseTo(0.4, 12);
    expect(interval.lower).toBeCloseTo(0.038, 3);
    expect(interval.upper).toBeCloseTo(0.687, 3);
  });

  it('stays inside [-1, 1]', () => {
    const worst = newcombeInterval(tally(0, 1), tally(1, 1));
    expect(worst.lower).toBeGreaterThanOrEqual(-1);
    const best = newcombeInterval(tally(1, 1), tally(0, 1));
    expect(best.upper).toBeLessThanOrEqual(1);
  });

  it.each([
    [10, 0.5, 0.626],
    [30, 0.5, 0.362],
    [50, 0.5, 0.28],
    [100, 0.5, 0.198],
    [200, 0.5, 0.14],
    [10, 0.7, 0.574],
    [100, 0.7, 0.182],
  ])('%i trials per arm at a mean rate of %f gives %f', (n, rate, mde) => {
    const result = minimumDetectableEffect(tally(rate * n, n), tally(rate * n, n));
    expect(result.reference_rate).toBeCloseTo(rate, 12);
    expect(Math.abs(result.mde - mde)).toBeLessThan(0.0011);
  });

  it('uses the multiplier exactly as the method writes it, and the smaller arm', () => {
    expect(DRAFT_MDE_MULTIPLIER).toBe(2.802);
    const unequal = minimumDetectableEffect(tally(3, 3), tally(1, 2));
    expect(unequal.reference_rate).toBe(0.75);
    expect(unequal.mde).toBeCloseTo(2.802 * Math.sqrt((2 * 0.75 * 0.25) / 2), 12);
    // No upper bound: above 1 means no lift is detectable at this size.
    expect(unequal.mde).toBeGreaterThan(1);
  });
});

describe('number encoding and tolerance', () => {
  it('accepts at most six decimal places', () => {
    expect(isEncodedStatistic(0.698966)).toBe(true);
    expect(isEncodedStatistic(1)).toBe(true);
    expect(isEncodedStatistic(0)).toBe(true);
    expect(isEncodedStatistic(-0.192592)).toBe(true);
    expect(isEncodedStatistic(0.6989658)).toBe(false);
  });

  it('accepts a value rounded to six places and nothing further away', () => {
    const exact = wilsonInterval(tally(18, 20)).lower;
    expect(statisticAgrees(0.698966, exact)).toBe(true);
    expect(statisticAgrees(0.698967, exact)).toBe(false);
    expect(statisticAgrees(0.698965, exact)).toBe(false);
    expect(DRAFT_RECOMPUTE_TOLERANCE).toBe(5e-7 + 1e-9);
  });
});
