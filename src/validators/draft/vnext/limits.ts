/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Evidence limits profile (`iep-limits`), version 1, and its validators.
 * Record 132 Q4: limits are enforced on both sides and never by truncation. A
 * producer over its limit refuses to emit and splits the evidence into several
 * rows. A consumer treats an over-limit row as not-pass. The numbers live in
 * this profile, not in any predicate, so a producer limit can move without a new
 * predicate version. Consumer ceilings sit at or above producer limits and only
 * ever rise.
 *
 * EVERY NUMBER IN VERSION 1 IS A PLACEHOLDER. Record 132 requires the first real
 * numbers to come from measured staging rows. No staging row exists yet.
 *
 * The data file is `schemas/draft/vnext/limits-profile.json`; a test holds the
 * constant below equal to it.
 */

import { z } from 'zod';
import { DRAFT_NOTICE, draftFinding, shapeFindings } from './_shared.js';
import type { DraftFinding, DraftPath, DraftWriteResult } from './_shared.js';

export const DRAFT_LIMITS_PROFILE_ID = 'iep-limits' as const;

export const DRAFT_LIMIT_NAMES = [
  'row_bytes',
  'cells_per_row',
  'skipped_graders',
  'identifier_length',
  'ledger_cases',
  'ledger_bytes',
] as const;
export type DraftLimitName = (typeof DRAFT_LIMIT_NAMES)[number];

export const DraftLimitSchema = z.strictObject({
  /** A producer at or under this value may emit. Over it, the producer refuses. */
  producer: z.number().int().min(1),
  /** A consumer reads up to this value. Over it, the row is not-pass. */
  consumer: z.number().int().min(1),
  unit: z.enum(['bytes', 'items', 'characters']),
  /** True until the number is set from measured staging rows. */
  provisional: z.boolean(),
  measures: z.string().min(1),
});
export type DraftLimit = z.infer<typeof DraftLimitSchema>;

const ObservedFixtureSchema = z.strictObject({
  cells_per_row: z.number().int().nonnegative(),
  measurement_bytes: z.number().int().nonnegative(),
  skipped_graders: z.number().int().nonnegative(),
  longest_string: z.number().int().nonnegative(),
  ledger_cases: z.number().int().nonnegative(),
  ledger_bytes: z.number().int().nonnegative(),
});

export const DraftLimitsProfileShapeSchema = z.strictObject({
  $comment: z.literal(DRAFT_NOTICE),
  profile: z.literal(DRAFT_LIMITS_PROFILE_ID),
  version: z.number().int().min(1),
  provisional: z.boolean(),
  basis: z.string().min(1),
  rules: z.strictObject({
    truncation: z.literal('never'),
    over_limit_on_write: z.literal('refuse_and_split_rows'),
    over_limit_on_read: z.literal('not_pass'),
    consumer_ceilings: z.literal('only_rise'),
    sharding: z.string().min(1),
  }),
  limits: z.strictObject({
    row_bytes: DraftLimitSchema,
    cells_per_row: DraftLimitSchema,
    skipped_graders: DraftLimitSchema,
    identifier_length: DraftLimitSchema,
    ledger_cases: DraftLimitSchema,
    ledger_bytes: DraftLimitSchema,
  }),
  /** What validation report 018 lets us measure. Constructed fixtures, not staging rows. */
  observed: z.strictObject({
    source: z.string().min(1),
    caveat: z.string().min(1),
    fixtures: z.strictObject({ jrig: ObservedFixtureSchema, plugin_eval: ObservedFixtureSchema }),
  }),
});
export type DraftLimitsProfile = z.infer<typeof DraftLimitsProfileShapeSchema>;

const PLACEHOLDER = true;

/** Limits profile version 1. Placeholder numbers; see the file header. */
export const DRAFT_LIMITS_PROFILE: DraftLimitsProfile = {
  $comment: DRAFT_NOTICE,
  profile: DRAFT_LIMITS_PROFILE_ID,
  version: 1,
  provisional: true,
  basis:
    'PROVISIONAL. Every number is a placeholder, to be set from measured staging rows before the first production signature (intent-eval-lab record 132, Q4 and exit criterion E6). The consumer ceiling is four times the producer limit as a placeholder ratio. Each value must also end up below the transparency log entry limit, which has not been measured here.',
  rules: {
    truncation: 'never',
    over_limit_on_write: 'refuse_and_split_rows',
    over_limit_on_read: 'not_pass',
    consumer_ceilings: 'only_rise',
    sharding:
      'A producer over a row limit splits the evidence into several rows by task_id. No statistic spans rows, so splitting changes no statistic.',
  },
  limits: {
    row_bytes: {
      producer: 65536,
      consumer: 262144,
      unit: 'bytes',
      provisional: PLACEHOLDER,
      measures:
        'UTF-8 byte length of the in-toto Statement JSON that carries the row, as signed. A consumer checks this before parsing.',
    },
    cells_per_row: {
      producer: 256,
      consumer: 1024,
      unit: 'items',
      provisional: PLACEHOLDER,
      measures: 'Entries in measurement.cells.',
    },
    skipped_graders: {
      producer: 64,
      consumer: 256,
      unit: 'items',
      provisional: PLACEHOLDER,
      measures: 'Entries in measurement.run_completeness.skipped_graders.',
    },
    identifier_length: {
      producer: 256,
      consumer: 1024,
      unit: 'characters',
      provisional: PLACEHOLDER,
      measures: 'Length of any single string in measurement or in a case ledger.',
    },
    ledger_cases: {
      producer: 4096,
      consumer: 16384,
      unit: 'items',
      provisional: PLACEHOLDER,
      measures: 'Entries in a case ledger cases array.',
    },
    ledger_bytes: {
      producer: 4194304,
      consumer: 16777216,
      unit: 'bytes',
      provisional: PLACEHOLDER,
      measures: 'UTF-8 byte length of the canonical case ledger content.',
    },
  },
  observed: {
    source: '000-docs/018b-AA-EVAL-vnext-two-emitter-fixtures.json',
    caveat:
      'Derived from the two constructed fixtures of validation report 018: the measurement object and the case ledger of each, as compact UTF-8 JSON, in the superseded revision 1 shape. Report 018 states no sizes itself. These are not staging rows and they set no limit. A test recomputes them from the committed file.',
    fixtures: {
      jrig: {
        cells_per_row: 1,
        measurement_bytes: 1310,
        skipped_graders: 0,
        longest_string: 71,
        ledger_cases: 1,
        ledger_bytes: 70,
      },
      plugin_eval: {
        cells_per_row: 1,
        measurement_bytes: 1320,
        skipped_graders: 0,
        longest_string: 71,
        ledger_cases: 1,
        ledger_bytes: 77,
      },
    },
  },
};

/** Validate a limits profile: shape, and no consumer ceiling below its producer limit. */
export function validateDraftLimitsProfile(input: unknown): DraftWriteResult {
  const parsed = DraftLimitsProfileShapeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, findings: shapeFindings(parsed.error, 'MALFORMED', []) };
  }
  const findings = DRAFT_LIMIT_NAMES.filter(
    (name) => parsed.data.limits[name].consumer < parsed.data.limits[name].producer,
  ).map((name) =>
    draftFinding(
      'LIMITS_CONSUMER_BELOW_PRODUCER',
      ['limits', name],
      `The consumer ceiling for ${name} is below the producer limit, so a valid row could be unreadable.`,
    ),
  );
  return { ok: findings.length === 0, findings };
}

/**
 * The ratchet between two profile versions: a consumer ceiling never goes
 * down, and a producer limit never rises above the previous consumer ceiling,
 * so a reader still on the previous profile can read every row a producer on
 * the new one may emit.
 */
export function checkDraftLimitsRatchet(
  previous: DraftLimitsProfile,
  next: DraftLimitsProfile,
): DraftFinding[] {
  const findings: DraftFinding[] = [];
  if (next.version < previous.version) {
    findings.push(
      draftFinding('LIMITS_VERSION_DECREASED', ['version'], 'A profile version never goes down.'),
    );
  }
  for (const name of DRAFT_LIMIT_NAMES) {
    if (next.limits[name].consumer < previous.limits[name].consumer) {
      findings.push(
        draftFinding(
          'LIMITS_CONSUMER_CEILING_LOWERED',
          ['limits', name, 'consumer'],
          `The consumer ceiling for ${name} went from ${previous.limits[name].consumer} to ${next.limits[name].consumer}. Ceilings only rise.`,
        ),
      );
    }
    if (next.limits[name].producer > previous.limits[name].consumer) {
      findings.push(
        draftFinding(
          'LIMITS_PRODUCER_ABOVE_PREVIOUS_CEILING',
          ['limits', name, 'producer'],
          `The producer limit for ${name} (${next.limits[name].producer}) is above the previous consumer ceiling (${previous.limits[name].consumer}), so readers on the previous profile would refuse valid rows.`,
        ),
      );
    }
  }
  return findings;
}

/**
 * Check one measured value against one limit. The message names the limit, the
 * measured value, where the limit is defined and what to do.
 */
export function draftLimitFindings(
  profile: DraftLimitsProfile,
  name: DraftLimitName,
  side: 'producer' | 'consumer',
  measured: number,
  path: DraftPath,
): DraftFinding[] {
  const limit = profile.limits[name][side];
  if (measured <= limit) return [];
  const where = `${profile.profile}/${profile.version}${profile.provisional ? ', provisional' : ''}`;
  const action =
    side === 'producer'
      ? 'Refuse to emit and split the evidence into several rows by task_id. Never truncate.'
      : 'Treat the row as not-pass and record it as not covered.';
  return [
    draftFinding(
      'OVER_LIMIT',
      path,
      `${name}=${measured} exceeds the ${side} limit ${limit} (${where}). ${action}`,
    ),
  ];
}
