/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Draft `measurement` object, revision 2, for `gate-result/v1` (Core RFC 017,
 * revision 2026-12-16; intent-eval-lab record 132 Q1). `gate-result/v1` itself
 * is untouched: its canonical schema and its writer and reader schemas do not
 * know this member. This module validates a v1 row that carries the draft
 * member, so emitters and consumers can be built and tested against it on the
 * staging log.
 *
 * Two entry points:
 *   - `validateDraftGateResultRowForWrite`: the strict producer check. It
 *     enforces every cross-field invariant the JSON Schema cannot express.
 *   - `readDraftGateResultRow`: the forward-compatible reader. It drops members
 *     it does not know and maps every value it does not know to not valid. An
 *     unknown value never counts as a pass and is never valid-and-ignored.
 *
 * Both share one shape and one set of invariants, so they cannot disagree about
 * a member they both know.
 */

import { z } from 'zod';
import { GateResultV1ReaderSchema, GateResultV1Schema } from '../../v1/gate-result-v1.js';
import {
  DRAFT_PREDICATE_TYPES,
  DRAFT_SHA256_DIGEST_PATTERN,
  DraftAttestationReferenceSchema,
  DraftCountsSchema,
  DraftDigestSetSchema,
  DraftIdentifierSchema,
  DraftToolVersionSchema,
  attestationReferenceFindings,
  countsArithmeticHolds,
  draftFinding,
  isRecord,
  isSha256DigestSet,
  longestString,
  shapeFindings,
  signingModeFindings,
  unknownMembers,
  unknownValueFinding,
} from './_shared.js';
import type { DraftFinding, DraftPath, DraftWriteResult } from './_shared.js';
import { readDraftCaseLedger, sumDraftLedgerCounts } from './case-ledger.js';
import { DRAFT_LIMITS_PROFILE, draftLimitFindings } from './limits.js';
import type { DraftLimitsProfile } from './limits.js';
import {
  DRAFT_REASON_CODE_REGISTRY,
  draftRegistryVersionString,
  lookupDraftReasonCode,
  parseDraftRegistryVersion,
} from './reason-codes.js';
import {
  isEncodedStatistic,
  meetsLowerBound,
  minimumDetectableEffect,
  newcombeInterval,
  passAllKEstimate,
  statisticAgrees,
  wilsonInterval,
  zeroFailureFloor,
} from './statistics.js';

/** The statistics method this revision knows. It fixes the interval methods and confidence. */
export const DRAFT_STATS_METHOD = 'iep-stats/1' as const;
export const DRAFT_INTERVAL_METHOD = 'wilson' as const;
export const DRAFT_DIFFERENCE_INTERVAL_METHOD = 'newcombe' as const;
export const DRAFT_CONFIDENCE = 0.95 as const;
export const DRAFT_PROVENANCE_CLASSES = ['executed', 'reported'] as const;
export const DRAFT_SUITE_ROLES = ['capability', 'regression'] as const;
export const DRAFT_BASELINE_ARMS = ['with', 'without'] as const;

/** RFC 6838 media type, lowercase. */
const MEDIA_TYPE_PATTERN = /^[a-z0-9][a-z0-9!#$&^_.+-]*\/[a-z0-9][a-z0-9!#$&^_.+-]*$/;

const IntervalSchema = z.object({
  method: z.string(),
  confidence: z.number(),
  lower: z.number(),
  upper: z.number(),
});

const CellEntrySchema = z.object({
  /** The cell key of method 129 section 2. */
  cell: z.object({
    task_id: DraftIdentifierSchema,
    task_version: DraftIdentifierSchema,
    config_id: DraftIdentifierSchema,
    config_version: DraftIdentifierSchema,
    model: DraftIdentifierSchema,
    grader_snapshot_digest: z.string(),
  }),
  criterion_id: DraftIdentifierSchema,
  /**
   * The join key to the judge card that graded this cell (RFC 017 § 16.1 item 11):
   * the judge configuration digest and the rubric digest. Absent when no judge graded it.
   */
  judge: z.object({ identity_digest: z.string(), rubric_digest: z.string() }).optional(),
  counts: DraftCountsSchema,
  interval: IntervalSchema,
  /** The chance that all k trials pass. Not pass@k. */
  pass_all_k: z.object({ k: z.number().int(), estimate: z.number(), lower: z.number() }).optional(),
  baseline: z
    .object({
      arms: z.array(
        z.object({
          arm: z.string(),
          config_id: DraftIdentifierSchema,
          config_version: DraftIdentifierSchema,
          graded: z.number().int().nonnegative(),
          passed: z.number().int().nonnegative(),
        }),
      ),
      difference: z.number(),
      interval: IntervalSchema,
      mde: z.number(),
      mde_reference_rate: z.number(),
    })
    .optional(),
  decision: z.object({
    threshold: z.number(),
    under_sampled: z.boolean(),
    reason: z.object({
      code: z.string(),
      outcome_class: z.string(),
      registry_version: z.string(),
    }),
  }),
});

/**
 * Shape of `measurement`, revision 2. One shape serves both sides: the reader
 * drops members it does not know, and the writer refuses them
 * (`UNKNOWN_MEMBER`). Closed value sets are plain strings here and are checked
 * after the parse (`UNKNOWN_VALUE`), which is what lets a reader keep a row it
 * cannot fully verify and mark it not valid instead of failing to parse it.
 *
 * This is a shape only. It does not enforce the invariants; use
 * `validateDraftGateResultRowForWrite` or `readDraftGateResultRow`.
 */
export const DraftMeasurementShapeSchema = z.object({
  methods: z.object({ stats: z.string() }),
  cells: z.array(CellEntrySchema),
  pins: z.object({
    /** The resolved model id the provider reported. Never an alias. */
    model_id: DraftIdentifierSchema,
    harness: DraftToolVersionSchema,
    judge_model_id: DraftIdentifierSchema.optional(),
  }),
  provenance_class: z.string(),
  run_completeness: z.object({
    partial: z.boolean(),
    skipped_graders: z.array(DraftIdentifierSchema),
  }),
  suite_role: z.string().optional(),
  /** Typed reference to the independently signed case ledger. */
  case_ledger: DraftAttestationReferenceSchema.optional(),
  /** The ingested bytes a `reported` row attests to. */
  source_artifact: z
    .object({ media_type: z.string().regex(MEDIA_TYPE_PATTERN), digest: DraftDigestSetSchema })
    .optional(),
  /**
   * Must-understand members (RFC 017 § 8 rule 7). Each entry names a member of
   * `measurement` (`name`) or of every cell (`cells.name`) that a reader must
   * know to decide the row. A reader that does not know a listed member marks
   * the row not valid instead of dropping the member, so a later revision can
   * add a member that restricts a pass and older readers cannot ignore it.
   */
  critical: z.array(z.string()).optional(),
});
export type DraftMeasurement = z.infer<typeof DraftMeasurementShapeSchema>;
type DraftCellEntry = DraftMeasurement['cells'][number];

/** Members of `measurement` this revision defines. */
export const DRAFT_MEASUREMENT_MEMBERS: readonly string[] = Object.keys(
  DraftMeasurementShapeSchema.shape,
);
/** Members of a cell this revision defines. */
export const DRAFT_CELL_MEMBERS: readonly string[] = Object.keys(CellEntrySchema.shape);
const CRITICAL_ENTRY_PATTERN = /^(cells\.)?[a-z][a-z0-9_]*$/;

/**
 * Must-understand check. Reader and writer: every listed member must be one
 * this revision defines. Writer only: entries are unique and each names a
 * member the producer actually emitted.
 */
function criticalFindings(
  m: DraftMeasurement,
  raw: Readonly<Record<string, unknown>>,
  forWrite: boolean,
): DraftFinding[] {
  const out: DraftFinding[] = [];
  const entries = m.critical ?? [];
  entries.forEach((entry, index) => {
    const path: DraftPath = ['measurement', 'critical', index];
    const cellMember = entry.startsWith('cells.') ? entry.slice('cells.'.length) : null;
    const known =
      CRITICAL_ENTRY_PATTERN.test(entry) &&
      (cellMember === null
        ? DRAFT_MEASUREMENT_MEMBERS.includes(entry)
        : DRAFT_CELL_MEMBERS.includes(cellMember));
    if (!known) {
      out.push(
        draftFinding(
          'CRITICAL_MEMBER_UNKNOWN',
          path,
          `The producer marks "${entry}" as must-understand and this revision does not define it. The row cannot be decided without it.`,
        ),
      );
      return;
    }
    if (!forWrite) return;
    if (entries.indexOf(entry) !== index) {
      out.push(draftFinding('CRITICAL_MEMBER_DUPLICATE', path, `"${entry}" is listed twice.`));
    }
    // `raw` already parsed as a measurement, so `cells` is an array of objects.
    const cells = raw['cells'] as readonly Readonly<Record<string, unknown>>[];
    const present =
      cellMember === null
        ? Object.hasOwn(raw, entry)
        : cells.length > 0 && cells.every((cell) => Object.hasOwn(cell, cellMember));
    if (!present) {
      out.push(
        draftFinding(
          'CRITICAL_MEMBER_ABSENT',
          path,
          `"${entry}" is marked must-understand but the producer did not emit it${cellMember === null ? '' : ' in every cell'}.`,
        ),
      );
    }
  });
  return out;
}

/** The row's `runner` is the harness the measurement pins. */
function runnerFindings(m: DraftMeasurement, runner: string): DraftFinding[] {
  return runner === m.pins.harness
    ? []
    : [
        draftFinding(
          'RUNNER_PIN_MISMATCH',
          ['runner'],
          `The row's runner "${runner}" is not the harness the measurement pins ("${m.pins.harness}").`,
        ),
      ];
}

/**
 * The caller supplies the signed byte length. It can be checked from below: the
 * signed statement carries the row, so it is never shorter than the row's own
 * compact JSON. A caller that understates it has not measured what was signed.
 */
function serializedBytesFindings(input: unknown, declared: number): DraftFinding[] {
  const text = JSON.stringify(input) as string | undefined;
  const actual = text === undefined ? 0 : new TextEncoder().encode(text).length;
  return declared >= actual
    ? []
    : [
        draftFinding(
          'SERIALIZED_BYTES_UNDERSTATED',
          [],
          `serialized_bytes is ${declared}, but the row alone is ${actual} bytes of compact JSON. Measure the signed statement, not a guess.`,
        ),
      ];
}

/**
 * A passing row may not claim a dimension it carries no statistics for: every
 * entry of `coverage.dimensions_evaluated` needs a cell for that criterion.
 */
function coverageFindings(
  m: DraftMeasurement,
  gateDecision: string,
  dimensions: readonly string[],
): DraftFinding[] {
  if (gateDecision !== 'pass') return [];
  const criteria = new Set(m.cells.map((cell) => cell.criterion_id));
  return dimensions.flatMap((dimension, index) =>
    criteria.has(dimension)
      ? []
      : [
          draftFinding(
            'COVERAGE_WITHOUT_CELL',
            ['coverage', 'dimensions_evaluated', index],
            `The row passes and claims "${dimension}" as evaluated, but carries no cell for it.`,
          ),
        ],
  );
}

/** Row-level members with a closed value set. */
function rowValueFindings(m: DraftMeasurement): DraftFinding[] {
  const root: DraftPath = ['measurement'];
  const out: DraftFinding[] = [];
  if (m.methods.stats !== DRAFT_STATS_METHOD) {
    out.push(unknownValueFinding([...root, 'methods', 'stats'], m.methods.stats));
  }
  if (!DRAFT_PROVENANCE_CLASSES.some((v) => v === m.provenance_class)) {
    out.push(unknownValueFinding([...root, 'provenance_class'], m.provenance_class));
  }
  if (m.suite_role !== undefined && !DRAFT_SUITE_ROLES.some((v) => v === m.suite_role)) {
    out.push(unknownValueFinding([...root, 'suite_role'], m.suite_role));
  }
  if (m.case_ledger) {
    out.push(
      ...attestationReferenceFindings(m.case_ledger, DRAFT_PREDICATE_TYPES.CASE_LEDGER_V1, [
        ...root,
        'case_ledger',
      ]),
    );
  }
  if (m.source_artifact && !isSha256DigestSet(m.source_artifact.digest)) {
    out.push(unknownValueFinding([...root, 'source_artifact', 'digest'], m.source_artifact.digest));
  }
  return out;
}

/** Cell members with a closed value set. A cell with any of these is unverifiable. */
function cellValueFindings(cell: DraftCellEntry, path: DraftPath): DraftFinding[] {
  const out: DraftFinding[] = [];
  if (!DRAFT_SHA256_DIGEST_PATTERN.test(cell.cell.grader_snapshot_digest)) {
    out.push(
      unknownValueFinding(
        [...path, 'cell', 'grader_snapshot_digest'],
        cell.cell.grader_snapshot_digest,
      ),
    );
  }
  if (cell.judge) {
    for (const name of ['identity_digest', 'rubric_digest'] as const) {
      if (!DRAFT_SHA256_DIGEST_PATTERN.test(cell.judge[name]))
        out.push(unknownValueFinding([...path, 'judge', name], cell.judge[name]));
    }
  }
  if (cell.interval.method !== DRAFT_INTERVAL_METHOD) {
    out.push(unknownValueFinding([...path, 'interval', 'method'], cell.interval.method));
  }
  if (cell.interval.confidence !== DRAFT_CONFIDENCE) {
    out.push(unknownValueFinding([...path, 'interval', 'confidence'], cell.interval.confidence));
  }
  if (cell.baseline) {
    if (cell.baseline.interval.method !== DRAFT_DIFFERENCE_INTERVAL_METHOD) {
      out.push(
        unknownValueFinding(
          [...path, 'baseline', 'interval', 'method'],
          cell.baseline.interval.method,
        ),
      );
    }
    if (cell.baseline.interval.confidence !== DRAFT_CONFIDENCE) {
      out.push(
        unknownValueFinding(
          [...path, 'baseline', 'interval', 'confidence'],
          cell.baseline.interval.confidence,
        ),
      );
    }
    cell.baseline.arms.forEach((arm, index) => {
      if (!DRAFT_BASELINE_ARMS.some((v) => v === arm.arm)) {
        out.push(unknownValueFinding([...path, 'baseline', 'arms', index, 'arm'], arm.arm));
      }
    });
  }
  return out;
}

/**
 * The reason triple against the registry. An unknown code is never a pass,
 * whatever class the row carries. `exactVersion` is the producer rule: a
 * producer names the registry version it validated against.
 */
function reasonFindings(
  cell: DraftCellEntry,
  path: DraftPath,
  exactVersion: boolean,
): DraftFinding[] {
  const reason = cell.decision.reason;
  const reasonPath: DraftPath = [...path, 'decision', 'reason'];
  const entry = lookupDraftReasonCode(reason.code);
  if (!entry) {
    return [
      draftFinding(
        'REASON_CODE_UNKNOWN',
        [...reasonPath, 'code'],
        `Unknown reason code ${JSON.stringify(reason.code)} (${reason.registry_version}); treated as not-pass. This kernel knows ${draftRegistryVersionString(DRAFT_REASON_CODE_REGISTRY)}; upgrade @intentsolutions/core to read later codes.`,
      ),
    ];
  }
  const out: DraftFinding[] = [];
  if (reason.outcome_class !== entry.outcome_class) {
    out.push(
      draftFinding(
        'OUTCOME_CLASS_MISMATCH',
        [...reasonPath, 'outcome_class'],
        `${entry.code} is ${entry.outcome_class} in the registry; the row carries ${JSON.stringify(reason.outcome_class)}.`,
      ),
    );
  }
  const version = parseDraftRegistryVersion(reason.registry_version);
  if (
    version === undefined ||
    version < entry.introduced_in ||
    (exactVersion && version !== DRAFT_REASON_CODE_REGISTRY.version)
  ) {
    out.push(
      draftFinding(
        'REGISTRY_VERSION_MISMATCH',
        [...reasonPath, 'registry_version'],
        `${JSON.stringify(reason.registry_version)} is not a registry version that defines ${entry.code} for this kernel.`,
      ),
    );
  }
  return out;
}

/** Cross-field invariants of one cell whose closed values are all known. */
function cellInvariantFindings(cell: DraftCellEntry, path: DraftPath): DraftFinding[] {
  const out: DraftFinding[] = [];
  const add = (rule: string, sub: DraftPath, message: string) =>
    out.push(draftFinding(rule, [...path, ...sub], message));
  const statistic = (emitted: number, recomputed: number, sub: DraftPath) => {
    if (!isEncodedStatistic(emitted)) {
      add('STATISTIC_ENCODING', sub, 'A statistic carries at most six decimal places.');
    } else if (!statisticAgrees(emitted, recomputed)) {
      add('STATISTIC_MISMATCH', sub, `Emitted ${emitted}; the counts give ${recomputed}.`);
    }
  };

  const counts = cell.counts;
  if (!countsArithmeticHolds(counts, true)) {
    add(
      'COUNTS_ARITHMETIC',
      ['counts'],
      'attempted = completed + harness_failures; completed = graded + ungraded; ungraded = 0; graded >= 1; passed <= graded; unknown <= graded - passed.',
    );
    return out; // nothing can be recomputed from counts that do not add up
  }

  const wilson = wilsonInterval(counts);
  statistic(cell.interval.lower, wilson.lower, ['interval', 'lower']);
  statistic(cell.interval.upper, wilson.upper, ['interval', 'upper']);
  if (
    !(
      cell.interval.lower >= 0 &&
      cell.interval.lower <= cell.interval.upper &&
      cell.interval.upper <= 1
    )
  ) {
    add('INTERVAL_BOUNDS', ['interval'], 'Bounds must satisfy 0 <= lower <= upper <= 1.');
  }

  if (cell.pass_all_k) {
    const { k, estimate, lower } = cell.pass_all_k;
    if (k < 1 || k > counts.graded) {
      add('PASS_ALL_K_UNDEFINED', ['pass_all_k', 'k'], 'pass_all_k needs 1 <= k <= graded.');
    } else {
      statistic(estimate, passAllKEstimate(counts, k), ['pass_all_k', 'estimate']);
      statistic(lower, wilson.lower ** k, ['pass_all_k', 'lower']);
    }
  }

  if (cell.baseline) {
    const { arms, difference, interval, mde, mde_reference_rate } = cell.baseline;
    const withArm = arms.find((arm) => arm.arm === 'with');
    const withoutArm = arms.find((arm) => arm.arm === 'without');
    if (
      arms.length !== 2 ||
      !withArm ||
      !withoutArm ||
      arms.some((arm) => arm.graded < 1 || arm.passed > arm.graded)
    ) {
      add(
        'BASELINE_ARMS',
        ['baseline', 'arms'],
        'A baseline has exactly one "with" arm and one "without" arm, each with graded >= 1 and passed <= graded.',
      );
    } else {
      if (
        withArm.config_id !== cell.cell.config_id ||
        withArm.config_version !== cell.cell.config_version ||
        withArm.graded !== counts.graded ||
        withArm.passed !== counts.passed
      ) {
        add(
          'WITH_ARM_MISMATCH',
          ['baseline', 'arms'],
          'The "with" arm repeats the cell: its config and its graded and passed counts must equal the cell entry.',
        );
      }
      if (
        withoutArm.config_id === withArm.config_id &&
        withoutArm.config_version === withArm.config_version
      ) {
        add(
          'BASELINE_ARM_SAME_CONFIG',
          ['baseline', 'arms'],
          'The "without" arm must use a different configuration from the "with" arm, or the difference measures nothing.',
        );
      }
      const recomputed = newcombeInterval(withArm, withoutArm);
      const power = minimumDetectableEffect(withArm, withoutArm);
      statistic(difference, recomputed.difference, ['baseline', 'difference']);
      statistic(interval.lower, recomputed.lower, ['baseline', 'interval', 'lower']);
      statistic(interval.upper, recomputed.upper, ['baseline', 'interval', 'upper']);
      statistic(mde, power.mde, ['baseline', 'mde']);
      statistic(mde_reference_rate, power.reference_rate, ['baseline', 'mde_reference_rate']);
      if (!(interval.lower >= -1 && interval.lower <= interval.upper && interval.upper <= 1)) {
        add(
          'INTERVAL_BOUNDS',
          ['baseline', 'interval'],
          'Bounds must satisfy -1 <= lower <= upper <= 1.',
        );
      }
    }
  }

  const { threshold, under_sampled, reason } = cell.decision;
  if (!(threshold > 0 && threshold < 1)) {
    add('THRESHOLD_RANGE', ['decision', 'threshold'], 'A threshold must satisfy 0 < t < 1.');
    return out;
  }
  const belowFloor = counts.graded < Math.max(5, zeroFailureFloor(threshold));
  if ((belowFloor || reason.code === 'UNDER_SAMPLED') && !under_sampled) {
    add(
      'UNDER_SAMPLED_FLAG',
      ['decision', 'under_sampled'],
      'graded is below the floor for this threshold, or the code is UNDER_SAMPLED, so under_sampled must be true.',
    );
  }
  if (under_sampled && reason.outcome_class === 'pass') {
    add(
      'UNDER_SAMPLED_FLAG',
      ['decision', 'under_sampled'],
      'Under-sampled evidence cannot carry a pass.',
    );
  }
  const meets = meetsLowerBound(counts, threshold);
  if (
    (reason.code === 'PASS_LOWER_BOUND' && !meets) ||
    (reason.code === 'FAIL_LOWER_BOUND' && meets)
  ) {
    add(
      'DECISION_DISAGREES_WITH_COUNTS',
      ['decision', 'reason', 'code'],
      `The exact lower-bound comparison on the counts ${meets ? 'meets' : 'does not meet'} the threshold, which contradicts ${reason.code}.`,
    );
  }
  return out;
}

interface Assessment {
  readonly findings: DraftFinding[];
  /** Per cell: no finding on it, so its carried outcome class can be believed. */
  readonly verifiable: boolean[];
}

/** Everything the writer and the reader check identically. */
function assess(m: DraftMeasurement, gateDecision: string, exactVersion: boolean): Assessment {
  const findings = rowValueFindings(m);
  const cellKeys = new Set<string>();
  const verifiable = m.cells.map((cell, index) => {
    const path: DraftPath = ['measurement', 'cells', index];
    const own = [...cellValueFindings(cell, path), ...reasonFindings(cell, path, exactVersion)];
    // Invariants run only when every closed value is known: an unknown interval
    // method cannot be recomputed, and the cell is already not valid.
    if (own.every((f) => f.rule !== 'UNKNOWN_VALUE'))
      own.push(...cellInvariantFindings(cell, path));
    if (cell.cell.model !== m.pins.model_id) {
      own.push(
        draftFinding(
          'MODEL_PIN_MISMATCH',
          [...path, 'cell', 'model'],
          'cell.model must equal pins.model_id. A row covers one resolved model; split other models into their own rows.',
        ),
      );
    }
    const key = JSON.stringify([cell.cell, cell.criterion_id]);
    if (cellKeys.has(key)) {
      own.push(
        draftFinding('DUPLICATE_CELL', path, 'Two entries share one criterion and one cell.'),
      );
    }
    cellKeys.add(key);
    findings.push(...own);
    return own.length === 0;
  });

  // The registry gives the class, never the row: a code this kernel does not
  // know is not a pass whatever class the row carries beside it.
  const everyCellPasses = m.cells.every(
    (cell) => lookupDraftReasonCode(cell.decision.reason.code)?.outcome_class === 'pass',
  );
  if ((m.provenance_class === 'reported') !== (m.source_artifact !== undefined)) {
    findings.push(
      draftFinding(
        'PROVENANCE_SOURCE',
        ['measurement', 'source_artifact'],
        'A reported row carries source_artifact, the digest of the bytes it ingested. An executed row does not.',
      ),
    );
  }
  if (gateDecision === 'pass' && !everyCellPasses) {
    findings.push(
      draftFinding(
        'PASS_ABOVE_NOT_PASS_CELL',
        ['gate_decision'],
        'gate_decision is pass, but at least one cell is not a pass or cannot be verified.',
      ),
    );
  }
  if (m.run_completeness.partial && gateDecision === 'pass') {
    findings.push(
      draftFinding(
        'PARTIAL_RUN_WITH_PASS',
        ['measurement', 'run_completeness', 'partial'],
        'A partial run cannot carry a pass.',
      ),
    );
  }
  const skipped = m.run_completeness.skipped_graders;
  if (new Set(skipped).size !== skipped.length) {
    findings.push(
      draftFinding(
        'DUPLICATE_SKIPPED_GRADER',
        ['measurement', 'run_completeness', 'skipped_graders'],
        'Each skipped grader is listed once.',
      ),
    );
  }
  if (m.run_completeness.skipped_graders.length > 0 && !m.run_completeness.partial) {
    findings.push(
      draftFinding(
        'PARTIAL_FLAG',
        ['measurement', 'run_completeness', 'partial'],
        'A run that skipped a grader is partial.',
      ),
    );
  }
  if ((gateDecision === 'error') !== (m.cells.length === 0)) {
    findings.push(
      draftFinding(
        'ERROR_ROW_CELLS',
        ['measurement', 'cells'],
        'An error row carries no cells, and only an error row may carry none: an undecided cell is not promotion evidence.',
      ),
    );
  }
  return { findings, verifiable };
}

/** Count and length limits of a parsed measurement, for one side. */
function countLimitFindings(
  m: DraftMeasurement,
  limits: DraftLimitsProfile,
  side: 'producer' | 'consumer',
): DraftFinding[] {
  return [
    ...draftLimitFindings(limits, 'cells_per_row', side, m.cells.length, ['measurement', 'cells']),
    ...draftLimitFindings(
      limits,
      'skipped_graders',
      side,
      m.run_completeness.skipped_graders.length,
      ['measurement', 'run_completeness', 'skipped_graders'],
    ),
    ...draftLimitFindings(limits, 'identifier_length', side, longestString(m), ['measurement']),
  ];
}

// ─── Write side ───────────────────────────────────────────────────────────

export interface DraftRowWriteContext {
  /** Required. `rekor_production` is refused while the definition is a draft. */
  readonly signing_mode: unknown;
  /** UTF-8 byte length of the in-toto Statement JSON about to be signed. */
  readonly serialized_bytes: number;
  readonly limits?: DraftLimitsProfile;
}

/**
 * Strict producer validation of a `gate-result/v1` row that carries the draft
 * `measurement` member. Every other member is validated by the unchanged v1
 * writer schema. A refusal is final for that row: the producer fixes the
 * evidence or splits it into several rows. It never truncates.
 */
export function validateDraftGateResultRowForWrite(
  input: unknown,
  context: DraftRowWriteContext,
): DraftWriteResult {
  const limits = context.limits ?? DRAFT_LIMITS_PROFILE;
  const findings = [
    ...signingModeFindings(context.signing_mode),
    ...draftLimitFindings(limits, 'row_bytes', 'producer', context.serialized_bytes, []),
    ...serializedBytesFindings(input, context.serialized_bytes),
  ];
  if (!isRecord(input) || !('measurement' in input)) {
    findings.push(
      draftFinding(
        'MALFORMED',
        [],
        'Expected a gate-result/v1 row object with a measurement member.',
      ),
    );
    return { ok: false, findings };
  }
  const { measurement, ...rest } = input;
  const row = GateResultV1Schema.safeParse(rest);
  const parsed = DraftMeasurementShapeSchema.safeParse(measurement);
  if (!row.success) findings.push(...shapeFindings(row.error, 'V1_ROW_INVALID', []));
  if (!parsed.success) findings.push(...shapeFindings(parsed.error, 'MALFORMED', ['measurement']));
  if (!row.success || !parsed.success) return { ok: false, findings };

  findings.push(
    ...unknownMembers(measurement, parsed.data, ['measurement']),
    ...assess(parsed.data, row.data.gate_decision, true).findings,
    ...criticalFindings(parsed.data, measurement as Record<string, unknown>, true),
    ...coverageFindings(
      parsed.data,
      row.data.gate_decision,
      row.data.coverage.dimensions_evaluated,
    ),
    ...runnerFindings(parsed.data, row.data.runner),
    ...countLimitFindings(parsed.data, limits, 'producer'),
  );
  return { ok: findings.length === 0, findings };
}

// ─── Read side ────────────────────────────────────────────────────────────

/** What the verifier established about a referenced case ledger. */
export type DraftResolvedCaseLedger =
  | { readonly status: 'unresolved' }
  | {
      readonly status: 'resolved';
      /** SHA-256 the verifier computed over the canonical ledger content it retrieved. */
      readonly content_sha256: string;
      /** UTF-8 byte length of that content. */
      readonly content_bytes: number;
      /** `subject[0].digest.sha256` of the ledger's own statement. */
      readonly subject_sha256: string;
      /** The retrieved ledger body. */
      readonly content: unknown;
    };

export interface DraftRowReadContext {
  /** UTF-8 byte length of the row as received. Checked before the row is read. */
  readonly serialized_bytes: number;
  /**
   * Whether the verified signer is on the first-party runner allowlist. The
   * allowlist is consumer policy. `executed` is honoured only for such a signer.
   */
  readonly signer: 'first_party_runner' | 'other';
  /**
   * The `input_hash` of the revision being decided, or `null` when the caller is
   * not deciding a revision (a renderer). A row signed for another revision is
   * not evidence for this one.
   */
  readonly expected_input_hash: string | null;
  /** Required when the row references a ledger; omitting it means unresolved. */
  readonly case_ledger?: DraftResolvedCaseLedger;
  readonly limits?: DraftLimitsProfile;
}

export interface DraftRowReadResult {
  /**
   * `not_valid` means: record the row as not covered and never count it as a
   * pass. It does not mean reject the bundle; other rows are read on their own.
   */
  readonly status: 'valid' | 'not_valid';
  /**
   * True only for a valid row whose `gate_decision` is `pass`, read against an
   * expected revision. It says the row is internally consistent. It is not a
   * promotion signal: it does not compare the row's thresholds to a policy,
   * check that the policy's required criteria have cells, require a ledger,
   * refuse `reported` provenance, or require a judge card. A release decision
   * applies those on top. A renderer (`expected_input_hash: null`) never gets
   * true, because it has not checked which revision the row is about.
   */
  readonly self_consistent_pass: boolean;
  /** `absent`: a v1 row with no statistics, which says nothing else. */
  readonly measurement: 'absent' | 'present' | 'not_read';
  readonly findings: readonly DraftFinding[];
  /** Per cell, in order: whether its carried outcome can be believed. */
  readonly cells: readonly {
    readonly verifiable: boolean;
    readonly self_consistent_pass: boolean;
  }[];
  /** The measurement with unknown members dropped. Unknown values are kept for display only. */
  readonly value?: DraftMeasurement;
}

function notRead(findings: DraftFinding[]): DraftRowReadResult {
  return {
    status: 'not_valid',
    self_consistent_pass: false,
    measurement: 'not_read',
    findings,
    cells: [],
  };
}

/** Checks of a referenced ledger against the row and against what the verifier resolved. */
function ledgerFindings(
  m: DraftMeasurement,
  inputHash: string,
  ledger: DraftResolvedCaseLedger | undefined,
  limits: DraftLimitsProfile,
): DraftFinding[] {
  const path: DraftPath = ['measurement', 'case_ledger'];
  if (!m.case_ledger) return [];
  if (ledger?.status !== 'resolved') {
    return [
      draftFinding(
        'LEDGER_UNRESOLVED',
        path,
        'The case ledger reference resolved to nothing retrievable.',
      ),
    ];
  }
  const out: DraftFinding[] = [];
  if (ledger.content_sha256 !== m.case_ledger.digest['sha256']) {
    out.push(
      draftFinding(
        'LEDGER_DIGEST_MISMATCH',
        [...path, 'digest'],
        'The retrieved ledger content does not hash to the referenced digest.',
      ),
    );
  }
  if (`sha256:${ledger.subject_sha256}` !== inputHash) {
    out.push(
      draftFinding(
        'LEDGER_SUBJECT_MISMATCH',
        path,
        'The ledger statement does not have the same subject as the row.',
      ),
    );
  }
  const read = readDraftCaseLedger(ledger.content, {
    serialized_bytes: ledger.content_bytes,
    limits,
  });
  if (!read.value || read.status === 'not_valid') {
    out.push(
      draftFinding(
        'LEDGER_INVALID',
        path,
        `The referenced ledger is not valid: ${read.findings.map((f) => f.rule).join(', ')}.`,
      ),
    );
    return out;
  }
  const content = read.value;
  m.cells.forEach((cell, index) => {
    const key = { ...cell.cell, criterion_id: cell.criterion_id };
    const sum = sumDraftLedgerCounts(content, key);
    const armsAgree = (cell.baseline?.arms ?? []).every((arm) => {
      const armSum = sumDraftLedgerCounts(content, {
        ...key,
        config_id: arm.config_id,
        config_version: arm.config_version,
      });
      return armSum.graded === arm.graded && armSum.passed === arm.passed;
    });
    if (JSON.stringify(sum) !== JSON.stringify(cell.counts) || !armsAgree) {
      out.push(
        draftFinding(
          'LEDGER_COUNTS_MISMATCH',
          ['measurement', 'cells', index, 'counts'],
          'The counts of this cell, or of a baseline arm, do not recompute from the ledger cases.',
        ),
      );
    }
  });
  return out;
}

/**
 * Forward-compatible read of a `gate-result/v1` row that may carry the draft
 * `measurement` member. It never throws on row content and never modifies its
 * input. Order: the byte ceiling, then the v1 reader schema, then the draft
 * member.
 */
export function readDraftGateResultRow(
  input: unknown,
  context: DraftRowReadContext,
): DraftRowReadResult {
  const limits = context.limits ?? DRAFT_LIMITS_PROFILE;
  const overBytes = draftLimitFindings(
    limits,
    'row_bytes',
    'consumer',
    context.serialized_bytes,
    [],
  );
  if (overBytes.length > 0) return notRead(overBytes);
  const understated = serializedBytesFindings(input, context.serialized_bytes);
  if (understated.length > 0) return notRead(understated);

  const row = GateResultV1ReaderSchema.safeParse(input);
  if (!row.success) return notRead(shapeFindings(row.error, 'V1_ROW_INVALID', []));

  const findings: DraftFinding[] = [];
  const bound = context.expected_input_hash !== null;
  if (bound && row.data.input_hash !== context.expected_input_hash) {
    findings.push(
      draftFinding(
        'SUBJECT_MISMATCH',
        ['input_hash'],
        'The row was signed for another revision. It is not evidence for the revision being decided.',
      ),
    );
  }
  const raw = (input as Record<string, unknown>)['measurement'];
  if (raw === undefined) {
    const status = findings.length === 0 ? 'valid' : 'not_valid';
    return {
      status,
      self_consistent_pass: bound && status === 'valid' && row.data.gate_decision === 'pass',
      measurement: 'absent',
      findings,
      cells: [],
    };
  }
  const parsed = DraftMeasurementShapeSchema.safeParse(raw);
  if (!parsed.success) {
    return notRead([...findings, ...shapeFindings(parsed.error, 'MALFORMED', ['measurement'])]);
  }
  const m = parsed.data;
  const assessment = assess(m, row.data.gate_decision, false);
  findings.push(
    ...assessment.findings,
    ...criticalFindings(m, raw as Record<string, unknown>, false),
    ...coverageFindings(m, row.data.gate_decision, row.data.coverage.dimensions_evaluated),
    ...runnerFindings(m, row.data.runner),
    ...countLimitFindings(m, limits, 'consumer'),
  );
  if (m.provenance_class === 'executed' && context.signer !== 'first_party_runner') {
    findings.push(
      draftFinding(
        'EXECUTED_CLAIM_UNVERIFIED',
        ['measurement', 'provenance_class'],
        'The row claims executed, but its signer is not an allowed first-party runner. It is treated as reported, and it carries no source artifact.',
      ),
    );
  }
  findings.push(...ledgerFindings(m, row.data.input_hash, context.case_ledger, limits));

  const status = findings.length === 0 ? 'valid' : 'not_valid';
  return {
    status,
    self_consistent_pass: bound && status === 'valid' && row.data.gate_decision === 'pass',
    measurement: 'present',
    findings,
    cells: assessment.verifiable.map((verifiable, index) => ({
      verifiable,
      self_consistent_pass:
        bound && status === 'valid' && m.cells[index]?.decision.reason.outcome_class === 'pass',
    })),
    value: m,
  };
}
