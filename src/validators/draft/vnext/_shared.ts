/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Shared building blocks for the evidence contract vNext draft (Core RFC 017,
 * revision 2026-12-16; intent-eval-lab record 132). Everything under
 * `src/validators/draft/vnext/` is a working draft: no name, shape or predicate
 * identifier here is final, and the first production signature of any of them is
 * reserved to the owner. The package exposes this code only through the
 * `./draft/vnext` subpath; it is never re-exported from the package root or from
 * `validators/v1`.
 */

import { z } from 'zod';

/** The marker every draft artifact carries (JSON `$comment`, doc comments). */
export const DRAFT_NOTICE = 'DRAFT. Not frozen. Not valid for production signing.' as const;

/** Machine-readable form of the marker, carried by the draft catalog. */
export const DRAFT_STATUS = {
  status: 'draft',
  frozen: false,
  production_signing: 'refused',
} as const;

/**
 * Intended final predicate identifiers. Record 132 Q6: draft rows are signed to
 * the staging log under the final identifiers and no draft identifier is
 * created. Naming an identifier here mints nothing. Every validator in this
 * namespace refuses `rekor_production`, so none of these can be production
 * signed through the kernel while the draft stands.
 *
 * `SPLIT_BURN_V1` is proposed by this draft. Record 132 asks for split burning
 * to be its own signed event but does not name its identifier.
 */
export const DRAFT_PREDICATE_TYPES = {
  CASE_LEDGER_V1: 'https://evals.intentsolutions.io/case-ledger/v1',
  JUDGE_CARD_V1: 'https://evals.intentsolutions.io/judge-card/v1',
  SPLIT_MANIFEST_V1: 'https://evals.intentsolutions.io/split-manifest/v1',
  SPLIT_BURN_V1: 'https://evals.intentsolutions.io/split-burn/v1',
} as const;

/** One reason a draft validator refused a write or marked a read not valid. */
export interface DraftFinding {
  /** Stable rule identifier. Conformance vectors assert on this. */
  readonly rule: string;
  readonly path: readonly (string | number)[];
  readonly message: string;
}

export type DraftPath = readonly (string | number)[];

/** Result of a write-side (producer) validation. A refusal never truncates. */
export interface DraftWriteResult {
  readonly ok: boolean;
  readonly findings: readonly DraftFinding[];
}

export function draftFinding(rule: string, path: DraftPath, message: string): DraftFinding {
  return { rule, path, message };
}

/**
 * Signing modes, the same vocabulary as the kernel's `SigningMode`. The draft
 * models signing mode as a required validator option, not a body member: the
 * mode describes the signing act, and a draft-only body member would have to be
 * removed at the freeze, which is itself a shape change.
 */
export const DraftSigningModeSchema = z.enum([
  'sigstore_staging',
  'unsigned_experimental',
  'rekor_production',
]);
export type DraftSigningMode = z.infer<typeof DraftSigningModeSchema>;

/**
 * Every draft write validator calls this first. `rekor_production` is refused
 * while the definitions are drafts, and so is any mode the kernel does not know.
 */
export function signingModeFindings(mode: unknown): DraftFinding[] {
  if (mode === 'sigstore_staging' || mode === 'unsigned_experimental') return [];
  if (mode === 'rekor_production') {
    return [
      draftFinding(
        'PRODUCTION_SIGNING_RESERVED',
        [],
        'This definition is a draft. Production signing is reserved to the owner (intent-eval-lab record 132, sections 2 and 12).',
      ),
    ];
  }
  return [
    draftFinding('SIGNING_MODE_UNKNOWN', [], `Unknown signing mode ${JSON.stringify(mode)}.`),
  ];
}

// ─── Primitives ───────────────────────────────────────────────────────────

/**
 * Character set of every free-text identifier (task, config, criterion, case,
 * model). Length is not fixed here: it lives in the limits profile.
 */
export const DRAFT_IDENTIFIER_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$/;
export const DraftIdentifierSchema = z.string().regex(DRAFT_IDENTIFIER_PATTERN);

/** `name@version` of a harness or tool. */
export const DRAFT_TOOL_VERSION_PATTERN =
  /^[A-Za-z0-9][A-Za-z0-9._+-]*@[A-Za-z0-9][A-Za-z0-9._+-]*$/;
export const DraftToolVersionSchema = z.string().regex(DRAFT_TOOL_VERSION_PATTERN);

/** Prefixed digest, the form `gate-result/v1` already uses. */
export const DRAFT_SHA256_DIGEST_PATTERN = /^sha256:[a-f0-9]{64}$/;

const SHA256_HEX_PATTERN = /^[a-f0-9]{64}$/;

/**
 * in-toto DigestSet. The shape is open so a reader can keep a document that
 * names an algorithm it does not know; `isSha256DigestSet` is the closed rule.
 */
export const DraftDigestSetSchema = z.record(z.string(), z.string());

/** True when a digest set is exactly `{ sha256: <64 lowercase hex> }`. */
export function isSha256DigestSet(digest: Readonly<Record<string, string>>): boolean {
  const keys = Object.keys(digest);
  return keys.length === 1 && SHA256_HEX_PATTERN.test(digest['sha256'] ?? '');
}

/**
 * A digest of content that may not be public. Record 132 Q2: such a digest is
 * salted, because short content can be confirmed by brute force.
 */
export const DraftSaltedDigestSchema = z.object({
  digest: z.string(),
  salted: z.boolean(),
  /**
   * Names the secret salt, which is never published, so a verifier who holds the
   * salts knows which one recomputes the digest. Required when `salted` is true.
   */
  salt_id: DraftIdentifierSchema.optional(),
});
export type DraftSaltedDigest = z.infer<typeof DraftSaltedDigestSchema>;

/** A salted digest names its salt, and an unsalted one names none. */
export function draftSaltReferenceFindings(
  value: DraftSaltedDigest,
  path: DraftPath,
): DraftFinding[] {
  if (value.salted === (value.salt_id !== undefined)) return [];
  return [
    draftFinding(
      'SALT_REFERENCE',
      [...path, 'salt_id'],
      value.salted
        ? 'A salted digest names its salt in salt_id, or no verifier can recompute it.'
        : 'An unsalted digest names no salt.',
    ),
  ];
}

/**
 * Typed reference to another signed artifact: the predicate type it must carry
 * and the digest of its canonical content. Follows the in-toto resource
 * descriptor form (a DigestSet, never a bare string).
 */
export const DraftAttestationReferenceSchema = z.object({
  predicate_type: z.string(),
  digest: DraftDigestSetSchema,
});
export type DraftAttestationReference = z.infer<typeof DraftAttestationReferenceSchema>;

/** Closed rules of a typed reference: the expected predicate type and a sha256 digest. */
export function attestationReferenceFindings(
  reference: DraftAttestationReference,
  predicateType: string,
  path: DraftPath,
): DraftFinding[] {
  const out: DraftFinding[] = [];
  if (reference.predicate_type !== predicateType) {
    out.push(unknownValueFinding([...path, 'predicate_type'], reference.predicate_type));
  }
  if (!isSha256DigestSet(reference.digest)) {
    out.push(unknownValueFinding([...path, 'digest'], reference.digest));
  }
  return out;
}

/** Counts of trials for one criterion in one cell. Counts are the source of truth. */
export const DraftCountsSchema = z.object({
  attempted: z.number().int().nonnegative(),
  completed: z.number().int().nonnegative(),
  harness_failures: z.number().int().nonnegative(),
  ungraded: z.number().int().nonnegative(),
  graded: z.number().int().nonnegative(),
  passed: z.number().int().nonnegative(),
  unknown: z.number().int().nonnegative(),
});
export type DraftCounts = z.infer<typeof DraftCountsSchema>;

export const DRAFT_COUNT_KEYS = [
  'attempted',
  'completed',
  'harness_failures',
  'ungraded',
  'graded',
  'passed',
  'unknown',
] as const;

/**
 * The count arithmetic. `decided` adds the two rules that hold for a cell that
 * carries a decision: nothing is left ungraded and at least one trial was graded.
 */
export function countsArithmeticHolds(counts: DraftCounts, decided: boolean): boolean {
  return (
    counts.attempted === counts.completed + counts.harness_failures &&
    counts.completed === counts.graded + counts.ungraded &&
    counts.passed <= counts.graded &&
    counts.unknown <= counts.graded - counts.passed &&
    (!decided || (counts.ungraded === 0 && counts.graded >= 1))
  );
}

// ─── Generic helpers ──────────────────────────────────────────────────────

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Turn a Zod error into findings under one rule, with a path prefix. */
export function shapeFindings(error: z.ZodError, rule: string, prefix: DraftPath): DraftFinding[] {
  return error.issues.map((issue) =>
    draftFinding(rule, [...prefix, ...(issue.path as (string | number)[])], issue.message),
  );
}

/**
 * Members present in `input` that a strip-mode parse dropped from `parsed`.
 * A producer may not emit them; a reader ignores them.
 */
export function unknownMembers(input: unknown, parsed: unknown, path: DraftPath): DraftFinding[] {
  if (Array.isArray(input) && Array.isArray(parsed)) {
    return input.flatMap((item, index) => unknownMembers(item, parsed[index], [...path, index]));
  }
  if (!isRecord(input) || !isRecord(parsed)) return [];
  return Object.keys(input).flatMap((key) =>
    Object.hasOwn(parsed, key)
      ? unknownMembers(input[key], parsed[key], [...path, key])
      : [
          draftFinding(
            'UNKNOWN_MEMBER',
            [...path, key],
            `Member "${key}" is not defined by this draft revision. A producer must not emit it.`,
          ),
        ],
  );
}

/** Length of the longest string anywhere in a parsed value. */
export function longestString(value: unknown): number {
  if (typeof value === 'string') return value.length;
  if (Array.isArray(value))
    return value.reduce((max: number, v) => Math.max(max, longestString(v)), 0);
  if (isRecord(value)) return longestString(Object.values(value));
  return 0;
}

/** A value outside a closed set. It never counts as valid, on either side. */
export function unknownValueFinding(path: DraftPath, raw: unknown): DraftFinding {
  return draftFinding(
    'UNKNOWN_VALUE',
    path,
    `Value ${JSON.stringify(raw)} is not known to this draft revision. A producer must not emit it; a reader treats it as not valid.`,
  );
}

/** Result of a forward-compatible read of a draft document. */
export interface DraftReadResult<T> {
  /** `not_valid`: never counted as valid evidence. It is not an instruction to reject a bundle. */
  readonly status: 'valid' | 'not_valid';
  readonly findings: readonly DraftFinding[];
  /** The document with unknown members dropped. Absent when it could not be parsed. */
  readonly value?: T;
}

/**
 * Shared read path. Draft shapes are written in strip mode, so a parse drops
 * members this revision does not know. Closed value sets and cross-field rules
 * are checked by `rules` after the parse, so an unknown value yields a kept
 * document marked not valid, never a parse failure and never a pass.
 */
export function readDraft<T>(
  shape: z.ZodType<T>,
  rules: (value: T) => DraftFinding[],
  input: unknown,
): DraftReadResult<T> {
  const parsed = shape.safeParse(input);
  if (!parsed.success) {
    return { status: 'not_valid', findings: shapeFindings(parsed.error, 'MALFORMED', []) };
  }
  const findings = rules(parsed.data);
  return { status: findings.length === 0 ? 'valid' : 'not_valid', findings, value: parsed.data };
}

/**
 * Shared write path: refuse production signing, then everything the reader
 * refuses, then every member this revision does not define.
 */
export function validateDraftForWrite<T>(
  shape: z.ZodType<T>,
  rules: (value: T) => DraftFinding[],
  input: unknown,
  signingMode: unknown,
): DraftWriteResult {
  const read = readDraft(shape, rules, input);
  const findings = [
    ...signingModeFindings(signingMode),
    ...read.findings,
    ...(read.value === undefined ? [] : unknownMembers(input, read.value, [])),
  ];
  return { ok: findings.length === 0, findings };
}

/** ISO 8601 UTC instant, to the second. */
export const DRAFT_UTC_INSTANT_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
