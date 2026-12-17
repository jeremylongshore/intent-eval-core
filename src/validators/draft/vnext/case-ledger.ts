/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * `case-ledger/v1` draft predicate body. Record 132 Q2: the case ledger is a
 * typed statement signed on its own and bound to the same subject as the row.
 * The row references the digest of the canonical ledger content (SHA-256 over
 * its RFC 8785 canonical JSON), not the signature envelope, so re-signing never
 * breaks the link. The body names its own format, so it validates the same way
 * whichever way it is wrapped.
 *
 * The predicate is not production-signed until a real run has produced a
 * ledger. No emitter fills it yet; every member here may still change.
 *
 * The kernel does not hash, fetch or verify signatures. A verifier resolves the
 * reference, computes the content digest and passes both in. The checks here
 * are the ones that need only the data.
 */

import { z } from 'zod';
import {
  DRAFT_COUNT_KEYS,
  DRAFT_SHA256_DIGEST_PATTERN,
  DraftCountsSchema,
  DraftIdentifierSchema,
  DraftSaltedDigestSchema,
  countsArithmeticHolds,
  draftFinding,
  draftSaltReferenceFindings,
  longestString,
  shapeFindings,
  signingModeFindings,
  unknownMembers,
  unknownValueFinding,
} from './_shared.js';
import type { DraftCounts, DraftFinding, DraftPath, DraftWriteResult } from './_shared.js';
import { DRAFT_LIMITS_PROFILE, draftLimitFindings } from './limits.js';
import type { DraftLimitsProfile } from './limits.js';

/** The format id the ledger body carries. */
export const DRAFT_CASE_LEDGER_FORMAT = 'iep-case-ledger/1' as const;

/** Splits of method `iep-task/1` (intent-eval-lab 131 section 5.1). */
export const DRAFT_CASE_SPLITS = ['dev', 'held_out'] as const;

/** Validity statuses of method `iep-task/1` (intent-eval-lab 131 section 3.5). */
export const DRAFT_CASE_VALIDITY = [
  'unverified',
  'valid',
  'suspect',
  'pass_unreliable',
  'fail_unreliable',
] as const;

/** The validity evidence a case may pin (method 131 section 3). */
export const DRAFT_CASE_EVIDENCE_KINDS = ['reference_solution', 'null_run'] as const;

const LedgerTallySchema = z.object({
  config_id: DraftIdentifierSchema,
  config_version: DraftIdentifierSchema,
  model: DraftIdentifierSchema,
  grader_snapshot_digest: z.string(),
  criterion_id: DraftIdentifierSchema,
  counts: DraftCountsSchema,
});

const LedgerCaseSchema = z.object({
  /** Opaque and unique within the ledger. */
  case_id: DraftIdentifierSchema,
  task_id: DraftIdentifierSchema,
  task_version: DraftIdentifierSchema,
  split: z.string().optional(),
  /**
   * Salted digest of the case content, the same value the split manifest lists for
   * this case. A held-out claim binds by content, not only by `case_id`.
   */
  content_digest: DraftSaltedDigestSchema.optional(),
  validity: z.string().optional(),
  evidence_digests: z
    .object({
      reference_solution: DraftSaltedDigestSchema.optional(),
      null_run: DraftSaltedDigestSchema.optional(),
    })
    .optional(),
  /** Per criterion and cell, the trials this case contributed. */
  tallies: z.array(LedgerTallySchema),
});

/**
 * Shape of the ledger body. One shape serves both sides: the reader drops
 * members it does not know, and the writer refuses them (`UNKNOWN_MEMBER`).
 * Closed value sets are checked after the parse, so a reader can keep the ledger
 * and mark it not valid instead of failing to parse it.
 */
export const DraftCaseLedgerShapeSchema = z.object({
  format: z.string(),
  /** The suite the cases come from. A held-out claim needs it to match the manifest's suite. */
  suite_id: DraftIdentifierSchema.optional(),
  cases: z.array(LedgerCaseSchema),
});
export type DraftCaseLedger = z.infer<typeof DraftCaseLedgerShapeSchema>;

/** What a cell or arm needs from the ledger to have its counts recomputed. */
export interface DraftLedgerCellKey {
  readonly task_id: string;
  readonly task_version: string;
  readonly config_id: string;
  readonly config_version: string;
  readonly model: string;
  readonly grader_snapshot_digest: string;
  readonly criterion_id: string;
}

/** Closed value sets and cross-field rules of a parsed ledger. */
export function draftCaseLedgerFindings(ledger: DraftCaseLedger): DraftFinding[] {
  const findings: DraftFinding[] = [];
  if (ledger.format !== DRAFT_CASE_LEDGER_FORMAT)
    findings.push(unknownValueFinding(['format'], ledger.format));
  const caseIds = new Set<string>();
  ledger.cases.forEach((entry, index) => {
    const path: DraftPath = ['cases', index];
    if (caseIds.has(entry.case_id)) {
      findings.push(
        draftFinding(
          'LEDGER_DUPLICATE_CASE',
          [...path, 'case_id'],
          `"${entry.case_id}" appears twice.`,
        ),
      );
    }
    caseIds.add(entry.case_id);
    if (entry.split !== undefined && !DRAFT_CASE_SPLITS.some((s) => s === entry.split)) {
      findings.push(unknownValueFinding([...path, 'split'], entry.split));
    }
    if (entry.validity !== undefined && !DRAFT_CASE_VALIDITY.some((v) => v === entry.validity)) {
      findings.push(unknownValueFinding([...path, 'validity'], entry.validity));
    }
    if (entry.content_digest) {
      findings.push(
        ...draftSaltReferenceFindings(entry.content_digest, [...path, 'content_digest']),
      );
      if (!DRAFT_SHA256_DIGEST_PATTERN.test(entry.content_digest.digest)) {
        findings.push(
          unknownValueFinding([...path, 'content_digest', 'digest'], entry.content_digest.digest),
        );
      }
      if (!entry.content_digest.salted) {
        findings.push(
          draftFinding(
            'LEDGER_UNSALTED_HELD_OUT',
            [...path, 'content_digest'],
            'A case content digest must be salted, because short content can be confirmed by brute force.',
          ),
        );
      }
    }
    for (const name of DRAFT_CASE_EVIDENCE_KINDS) {
      const evidence = entry.evidence_digests?.[name];
      if (!evidence) continue;
      findings.push(...draftSaltReferenceFindings(evidence, [...path, 'evidence_digests', name]));
      if (!DRAFT_SHA256_DIGEST_PATTERN.test(evidence.digest)) {
        findings.push(
          unknownValueFinding([...path, 'evidence_digests', name, 'digest'], evidence.digest),
        );
      }
      if (entry.split === 'held_out' && !evidence.salted) {
        findings.push(
          draftFinding(
            'LEDGER_UNSALTED_HELD_OUT',
            [...path, 'evidence_digests', name],
            'A digest of held-out content must be salted, because short content can be confirmed by brute force.',
          ),
        );
      }
    }
    const tallyKeys = new Set<string>();
    entry.tallies.forEach((tally, tallyIndex) => {
      const tallyPath: DraftPath = [...path, 'tallies', tallyIndex];
      if (!DRAFT_SHA256_DIGEST_PATTERN.test(tally.grader_snapshot_digest)) {
        findings.push(
          unknownValueFinding(
            [...tallyPath, 'grader_snapshot_digest'],
            tally.grader_snapshot_digest,
          ),
        );
      }
      const key = JSON.stringify([
        tally.config_id,
        tally.config_version,
        tally.model,
        tally.grader_snapshot_digest,
        tally.criterion_id,
      ]);
      if (tallyKeys.has(key)) {
        findings.push(
          draftFinding(
            'LEDGER_DUPLICATE_TALLY',
            tallyPath,
            'Two tallies of one case share a criterion and cell.',
          ),
        );
      }
      tallyKeys.add(key);
      if (!countsArithmeticHolds(tally.counts, false)) {
        findings.push(
          draftFinding(
            'COUNTS_ARITHMETIC',
            [...tallyPath, 'counts'],
            'attempted = completed + harness_failures; completed = graded + ungraded; passed <= graded; unknown <= graded - passed.',
          ),
        );
      }
    });
  });
  return findings;
}

/** Sum the ledger's tallies for one criterion in one cell. */
export function sumDraftLedgerCounts(
  ledger: DraftCaseLedger,
  key: DraftLedgerCellKey,
): DraftCounts {
  const total: DraftCounts = {
    attempted: 0,
    completed: 0,
    harness_failures: 0,
    ungraded: 0,
    graded: 0,
    passed: 0,
    unknown: 0,
  };
  for (const entry of ledger.cases) {
    if (entry.task_id !== key.task_id || entry.task_version !== key.task_version) continue;
    for (const tally of entry.tallies) {
      if (
        tally.config_id === key.config_id &&
        tally.config_version === key.config_version &&
        tally.model === key.model &&
        tally.grader_snapshot_digest === key.grader_snapshot_digest &&
        tally.criterion_id === key.criterion_id
      ) {
        for (const name of DRAFT_COUNT_KEYS) total[name] += tally.counts[name];
      }
    }
  }
  return total;
}

export interface DraftCaseLedgerWriteContext {
  readonly signing_mode: unknown;
  /** UTF-8 byte length of the canonical ledger content. */
  readonly serialized_bytes: number;
  readonly limits?: DraftLimitsProfile;
}

/** Write side: refuse anything a strict producer must not sign. */
export function validateDraftCaseLedgerForWrite(
  input: unknown,
  context: DraftCaseLedgerWriteContext,
): DraftWriteResult {
  const limits = context.limits ?? DRAFT_LIMITS_PROFILE;
  const findings = signingModeFindings(context.signing_mode);
  const parsed = DraftCaseLedgerShapeSchema.safeParse(input);
  if (!parsed.success) {
    findings.push(...shapeFindings(parsed.error, 'MALFORMED', []));
    return { ok: false, findings };
  }
  findings.push(
    ...unknownMembers(input, parsed.data, []),
    ...draftCaseLedgerFindings(parsed.data),
    ...draftLimitFindings(limits, 'ledger_bytes', 'producer', context.serialized_bytes, []),
    ...draftLimitFindings(limits, 'ledger_cases', 'producer', parsed.data.cases.length, ['cases']),
    ...draftLimitFindings(limits, 'identifier_length', 'producer', longestString(parsed.data), []),
  );
  return { ok: findings.length === 0, findings };
}

export interface DraftCaseLedgerReadResult {
  readonly status: 'valid' | 'not_valid';
  readonly findings: readonly DraftFinding[];
  /** The ledger with unknown members dropped. Absent when the bytes were not read. */
  readonly value?: DraftCaseLedger;
}

/**
 * Read side: unknown members are dropped; an unknown value, a broken rule or an
 * over-limit ledger makes it not valid. The byte ceiling is checked first.
 */
export function readDraftCaseLedger(
  input: unknown,
  context: { readonly serialized_bytes: number; readonly limits?: DraftLimitsProfile },
): DraftCaseLedgerReadResult {
  const limits = context.limits ?? DRAFT_LIMITS_PROFILE;
  const overBytes = draftLimitFindings(
    limits,
    'ledger_bytes',
    'consumer',
    context.serialized_bytes,
    [],
  );
  if (overBytes.length > 0) return { status: 'not_valid', findings: overBytes };
  const parsed = DraftCaseLedgerShapeSchema.safeParse(input);
  if (!parsed.success) {
    return { status: 'not_valid', findings: shapeFindings(parsed.error, 'MALFORMED', []) };
  }
  const findings = [
    ...draftCaseLedgerFindings(parsed.data),
    ...draftLimitFindings(limits, 'ledger_cases', 'consumer', parsed.data.cases.length, ['cases']),
    ...draftLimitFindings(limits, 'identifier_length', 'consumer', longestString(parsed.data), []),
  ];
  return { status: findings.length === 0 ? 'valid' : 'not_valid', findings, value: parsed.data };
}
