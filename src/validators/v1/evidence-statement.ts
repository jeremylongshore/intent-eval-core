/**
 * EvidenceStatement + EvidenceBundlePayload runtime validators (iec-E12).
 *
 * Per ISEDC Session 5 Q2 (DR-018). The kernel already ships the in-toto
 * Statement TYPE (`GateResultV1Statement`, predicates/gate-result-v1.ts) and the
 * EvidenceBundle manifest. iec-E12 adds the two pieces that were deferred:
 *
 *   1. EvidenceStatement — the in-toto Statement v1 row shape (folded from
 *      j-rig), carrying a `gate-result/v1` predicate, WITH the cross-field
 *      invariants from Blueprint B § 7.3 line 792 enforced as Zod refinements
 *      (the field surface alone shipped in v0.2.0; the invariants land here).
 *   2. EvidenceBundlePayload — the JSON-array wire format: the content the
 *      EvidenceBundle's `storage_key` resolves to (an ordered array of
 *      EvidenceStatement rows).
 *
 * Plus an `extensions` escape hatch (Record<string, unknown>) on each statement
 * for experimental, non-normative fields — kept OUT of the normative predicate
 * body so the `gate-result/v1` surface stays closed-world.
 *
 * ── Cross-field invariants (Blueprint B § 7.3 line 792 — enumerated for E12a) ──
 *
 *   I1. subject[0].name === predicate.gate_id
 *   I2. subject[0].digest.sha256 === predicate.input_hash, compared WITHOUT the
 *       `sha256:` prefix (the subject digest is bare hex; the predicate field is
 *       sha256-prefixed).
 *
 * These bind the in-toto subject (what was attested) to the predicate body (what
 * the gate evaluated) so a row cannot claim a subject it did not evaluate.
 *
 * ADDITIVE (kernel v0.3.0): no existing kernel consumer changes — these are new
 * exports. The `gate-result/v1` normative body is untouched.
 */

import { z } from 'zod';
import {
  GateResultV1ReaderSchema,
  GateResultV1Schema,
  readGateResultV1Row,
} from './gate-result-v1.js';
import type { GateResultV1ReadFinding, GateResultV1ReadResult } from './gate-result-v1.js';
import { GATE_RESULT_V1_URI } from './gate-result-v1.js';
import { InTotoSubjectSchema } from './evidence-bundle.js';

/** in-toto Statement v1 `_type` URI. */
export const IN_TOTO_STATEMENT_V1_TYPE = 'https://in-toto.io/Statement/v1' as const;

/** Length of the `sha256:` prefix every predicate `input_hash` carries. */
const SHA256_PREFIX_LEN = 'sha256:'.length;

/** Fields the statement invariants read. */
interface EvidenceStatementInvariantInput {
  subject: { name: string; digest: { sha256: string } }[];
  predicate: { gate_id: string; input_hash: string };
}

/** Invariants I1 and I2, shared by the writer and reader statement schemas. */
function checkEvidenceStatementInvariants(
  data: EvidenceStatementInvariantInput,
  ctx: z.RefinementCtx,
): void {
  const subject0 = data.subject[0];
  /* v8 ignore next -- .min(1) guarantees subject[0]; guard is for noUncheckedIndexedAccess */
  if (subject0 === undefined) return;

  // I1 — subject[0].name MUST equal predicate.gate_id
  if (subject0.name !== data.predicate.gate_id) {
    ctx.addIssue({
      code: 'custom',
      path: ['subject', 0, 'name'],
      message:
        'subject[0].name must equal predicate.gate_id (Blueprint B § 7.3 line 792 invariant I1)',
    });
  }

  // I2 — subject[0].digest.sha256 MUST equal predicate.input_hash sans sha256:
  // prefix. input_hash is always sha256-prefixed (Sha256PrefixedSchema), so a
  // plain slice is total here.
  if (subject0.digest.sha256 !== data.predicate.input_hash.slice(SHA256_PREFIX_LEN)) {
    ctx.addIssue({
      code: 'custom',
      path: ['subject', 0, 'digest', 'sha256'],
      message:
        'subject[0].digest.sha256 must equal predicate.input_hash without the sha256: prefix (Blueprint B § 7.3 line 792 invariant I2)',
    });
  }
}

/**
 * EvidenceStatement — one in-toto Statement v1 row carrying a `gate-result/v1`
 * predicate, with the § 7.3 cross-field invariants enforced.
 *
 * `.strict()` closes the object to exactly the in-toto fields plus the IS
 * `extensions` escape hatch. The `.superRefine` enforces I1 + I2.
 */
export const EvidenceStatementSchema = z
  .object({
    _type: z.literal(IN_TOTO_STATEMENT_V1_TYPE),
    subject: z.array(InTotoSubjectSchema).min(1),
    predicateType: z.literal(GATE_RESULT_V1_URI),
    predicate: GateResultV1Schema,
    /** Non-normative experimental fields. Never used for ship/no-ship decisions. */
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .superRefine(checkEvidenceStatementInvariants);

/**
 * EvidenceStatement READER schema (DR-064 rule (a), FORWARD).
 *
 * The in-toto envelope stays closed-world, but the `gate-result/v1` predicate is
 * read with {@link GateResultV1ReaderSchema}: a field added by a later minor
 * revision of the v1 body is dropped from the parsed output instead of failing
 * the row. I1 and I2 are enforced exactly as on the writer schema. Consumers
 * that verify rows someone else signed (dashboard ingest, the gate) use this.
 */
export const EvidenceStatementReaderSchema = z
  .object({
    _type: z.literal(IN_TOTO_STATEMENT_V1_TYPE),
    subject: z.array(InTotoSubjectSchema).min(1),
    predicateType: z.literal(GATE_RESULT_V1_URI),
    predicate: GateResultV1ReaderSchema,
    /** Non-normative experimental fields. Never used for ship/no-ship decisions. */
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .strict()
  .superRefine(checkEvidenceStatementInvariants);

export type EvidenceStatement = z.infer<typeof EvidenceStatementSchema>;

/**
 * EvidenceBundlePayload — the JSON-array wire format.
 *
 * The ordered array of EvidenceStatement rows that an EvidenceBundle's
 * `storage_key` content-addresses. The bundle's `row_count` is expected to equal
 * this array's length and its `subject_set` to be the dedup of these rows'
 * subjects — those bundle↔payload cross-checks are consumer-side (the two
 * objects are content-addressed separately), so this schema validates the
 * payload's own integrity: every row is a well-formed, invariant-respecting
 * EvidenceStatement.
 */
export const EvidenceBundlePayloadSchema = z.array(EvidenceStatementSchema);

export type EvidenceBundlePayload = z.infer<typeof EvidenceBundlePayloadSchema>;

/** Reader form of {@link EvidenceBundlePayloadSchema}: every row is read with {@link EvidenceStatementReaderSchema}. */
export const EvidenceBundlePayloadReaderSchema = z.array(EvidenceStatementReaderSchema);

/** Outcome of reading one statement of a payload. */
export interface EvidenceStatementReadResult {
  readonly index: number;
  /**
   * `other_predicate`: a well-formed in-toto statement of a predicate type this
   * reader does not interpret. It is kept, never a pass, and does not affect the
   * other rows. Otherwise the status of the `gate-result/v1` row.
   */
  readonly status: GateResultV1ReadResult['status'] | 'other_predicate';
  readonly predicate_type?: string;
  readonly statement?: EvidenceStatement;
  readonly findings: readonly GateResultV1ReadFinding[];
}

/** Outcome of reading a payload. `malformed` only when the payload is not an array. */
export interface EvidenceBundlePayloadReadResult {
  readonly status: 'read' | 'malformed';
  readonly rows: readonly EvidenceStatementReadResult[];
}

/** The in-toto envelope with the predicate left unread. */
const StatementEnvelopeSchema = z
  .object({
    _type: z.literal(IN_TOTO_STATEMENT_V1_TYPE),
    subject: z.array(InTotoSubjectSchema).min(1),
    predicateType: z.string(),
    predicate: z.unknown(),
    extensions: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

function malformedStatement(index: number, error: z.ZodError): EvidenceStatementReadResult {
  return {
    index,
    status: 'malformed',
    findings: error.issues.map((issue) => ({
      rule: 'MALFORMED' as const,
      path: issue.path.filter((p): p is string | number => typeof p !== 'symbol'),
      message: issue.message,
    })),
  };
}

function readStatement(input: unknown, index: number): EvidenceStatementReadResult {
  const envelope = StatementEnvelopeSchema.safeParse(input);
  if (!envelope.success) return malformedStatement(index, envelope.error);
  const predicateType = envelope.data.predicateType;
  if (predicateType !== GATE_RESULT_V1_URI) {
    return { index, status: 'other_predicate', predicate_type: predicateType, findings: [] };
  }
  const row = readGateResultV1Row(envelope.data.predicate);
  if (row.status !== 'valid') {
    return {
      index,
      status: row.status,
      predicate_type: predicateType,
      findings: row.findings.map((f) => ({ ...f, path: ['predicate', ...f.path] })),
    };
  }
  const statement = EvidenceStatementReaderSchema.safeParse(input);
  if (!statement.success) {
    return { ...malformedStatement(index, statement.error), predicate_type: predicateType };
  }
  return {
    index,
    status: 'valid',
    predicate_type: predicateType,
    statement: statement.data,
    findings: [],
  };
}

/**
 * Read a payload one statement at a time (RFC 017 § 8 rule 4; DR-064 MIXING).
 * A malformed row, a row with an unknown value, or a statement of another
 * predicate type is reported on its own and never rejects the other rows.
 * Unlike {@link EvidenceBundlePayloadReaderSchema}, this never fails the whole
 * payload because of one row.
 */
export function readEvidenceBundlePayload(input: unknown): EvidenceBundlePayloadReadResult {
  if (!Array.isArray(input)) return { status: 'malformed', rows: [] };
  return { status: 'read', rows: input.map((row: unknown, index) => readStatement(row, index)) };
}
