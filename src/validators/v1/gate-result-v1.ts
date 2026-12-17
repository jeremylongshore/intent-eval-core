/**
 * gate-result/v1 NORMATIVE predicate body runtime validator (Blueprint B § 7.4).
 *
 * This is the only Zod schema in v1 that corresponds to a NORMATIVE predicate
 * URI — gate_decision values, advisory_severity values, hash-prefix format,
 * and the if/then advisory rule are all spec-bound. Adding/loosening any field
 * requires Class-1 ISEDC convening.
 */

import { z } from 'zod';
import {
  CommitShaSchema,
  CoverageSchema,
  KebabSlugSchema,
  Rfc3339Schema,
  RunnerIdentifierSchema,
  SemVerSchema,
  Sha256PrefixedSchema,
  SubjectNameSchema,
  Uuidv7Schema,
} from './_primitives.js';

/** Predicate decision enum (Blueprint B § 7.4 line 800). */
export const GateDecisionSchema = z.enum(['pass', 'fail', 'advisory', 'error']);

/** Advisory severity (Blueprint B § 7.4 line 820). */
export const AdvisorySeveritySchema = z.enum(['info', 'warn', 'error']);

/** Replay fidelity (Blueprint B § 7.4 line 823, iel-E11). */
export const ReplayFidelityLevelSchema = z.enum(['RF-0', 'RF-1', 'RF-2', 'RF-3', 'RF-4']);

/** Subject side (Blueprint B § 7.3 line 779). */
export const SubjectSideSchema = z.enum(['client', 'server', 'ci', 'sandbox', 'local']);

/** Per-dimension coverage status (deferral-D, bd_000-projects-9xyk). */
export const CoverageDimensionStatusSchema = z.enum(['evaluated', 'skipped']);

/**
 * Richer per-dimension coverage element (deferral-D lockup,
 * bd_000-projects-9xyk). Additive companion to the required `coverage` string
 * arrays — see the cross-field consistency check in the body superRefine.
 */
export const CoverageDimensionDetailSchema = z
  .object({
    id: z.string(),
    status: CoverageDimensionStatusSchema,
    skip_reason: z.string().optional(),
    threshold: z.number().optional(),
    observed: z.number().optional(),
  })
  .strict();

/**
 * Field shape shared by the writer schema and the reader schema, so the two can
 * never disagree about a known field.
 */
const gateResultV1Shape = {
  gate_id: SubjectNameSchema,
  gate_name: KebabSlugSchema,
  gate_version: SemVerSchema,
  gate_decision: GateDecisionSchema,
  gate_reasons: z.array(z.string()),
  coverage: CoverageSchema,
  policy_ref: z.string().regex(/^sha256:[a-f0-9]{64}:.+$/, 'Must be sha256:<hex>:<path>'),
  policy_hash: Sha256PrefixedSchema,
  input_hash: Sha256PrefixedSchema,
  evaluated_at: Rfc3339Schema,
  runner: RunnerIdentifierSchema,
  commit_sha: CommitShaSchema,
  metadata: z.record(z.string(), z.unknown()).optional(),
  failure_mode: z.string().optional(),
  advisory_severity: AdvisorySeveritySchema.optional(),
  cost_record_ref: Uuidv7Schema.optional(),
  replay_fidelity_level: ReplayFidelityLevelSchema.optional(),
  coverage_detail: z.array(CoverageDimensionDetailSchema).optional(),
};

/** Fields the cross-field invariants read. */
interface GateResultV1InvariantInput {
  gate_decision: z.infer<typeof GateDecisionSchema>;
  gate_reasons: string[];
  advisory_severity?: z.infer<typeof AdvisorySeveritySchema> | undefined;
  coverage: { dimensions_evaluated: string[]; dimensions_skipped: string[] };
  coverage_detail?:
    | { id: string; status: z.infer<typeof CoverageDimensionStatusSchema> }[]
    | undefined;
}

/**
 * Cross-field invariants of the predicate body. Applied identically by the
 * writer schema and the reader schema.
 */
function checkGateResultV1Invariants(data: GateResultV1InvariantInput, ctx: z.RefinementCtx): void {
  if (data.gate_decision === 'advisory' && data.advisory_severity === undefined) {
    ctx.addIssue({
      code: 'custom',
      message:
        'gate_decision="advisory" requires advisory_severity per Blueprint B § 7.4 conditional rule',
      path: ['advisory_severity'],
    });
  }
  // NORMATIVE (Blueprint B § 7.4 line 829): empty gate_reasons is permitted
  // ONLY for unconditional pass — fail/advisory/error MUST carry at least one
  // reason. Mirrors the allOf/if/then block in gate-result.schema.json.
  // [f-iec-validators-3]
  if (
    (data.gate_decision === 'fail' ||
      data.gate_decision === 'advisory' ||
      data.gate_decision === 'error') &&
    data.gate_reasons.length === 0
  ) {
    ctx.addIssue({
      code: 'custom',
      message:
        'gate_reasons MUST be non-empty when gate_decision is "fail", "advisory", or "error" per Blueprint B § 7.4 line 829 (empty permitted ONLY for pass)',
      path: ['gate_reasons'],
    });
  }
  // Cross-field invariant (deferral-D, bd_000-projects-9xyk): every
  // coverage_detail entry's id MUST appear in the matching `coverage` array —
  // `evaluated` → dimensions_evaluated, `skipped` → dimensions_skipped. The
  // richer detail describes the SAME dimensions the required arrays declare;
  // a detail naming a dimension not in coverage is a contradiction.
  if (data.coverage_detail !== undefined) {
    const evaluated = new Set(data.coverage.dimensions_evaluated);
    const skipped = new Set(data.coverage.dimensions_skipped);
    data.coverage_detail.forEach((detail, i) => {
      const pool = detail.status === 'evaluated' ? evaluated : skipped;
      if (!pool.has(detail.id)) {
        ctx.addIssue({
          code: 'custom',
          message: `coverage_detail[${i}].id "${detail.id}" (status=${detail.status}) is not in coverage.dimensions_${detail.status === 'evaluated' ? 'evaluated' : 'skipped'} (deferral-D cross-field invariant)`,
          path: ['coverage_detail', i, 'id'],
        });
      }
    });
  }
}

/**
 * The full gate-result/v1 predicate body: the WRITER schema.
 *
 * Producers validate with this before signing. It is `.strict()`
 * (closed-world), so a producer can never emit a field the kernel version it
 * builds against does not define, plus a `.superRefine()` for the cross-field
 * rules from the JSON Schema's allOf/if/then blocks.
 *
 * Consumers that read rows someone else signed use
 * {@link GateResultV1ReaderSchema} instead.
 */
export const GateResultV1Schema = z
  .object(gateResultV1Shape)
  .strict()
  .superRefine(checkGateResultV1Invariants);

/**
 * The gate-result/v1 predicate body: the READER schema (DR-064 rule (a),
 * FORWARD).
 *
 * A consumer built against this kernel version MUST NOT reject a row because it
 * carries a field added by a later minor revision of the v1 body. This schema
 * validates every field it knows exactly as {@link GateResultV1Schema} does,
 * including the cross-field invariants, and drops unknown keys at every object
 * level from its parsed output. The input value is not modified, so signature
 * checks over the original bytes are unaffected.
 *
 * Dropping, rather than passing through, means a consumer can never act on a
 * field it does not understand.
 */
export const GateResultV1ReaderSchema = z
  .object({
    ...gateResultV1Shape,
    coverage: z.object(CoverageSchema.shape),
    coverage_detail: z.array(z.object(CoverageDimensionDetailSchema.shape)).optional(),
  })
  .superRefine(checkGateResultV1Invariants);

export type GateResultV1 = z.infer<typeof GateResultV1Schema>;

/** Canonical predicate URI per ISEDC CISO binding (evals.intentsolutions.io). */
export const GATE_RESULT_V1_URI = 'https://evals.intentsolutions.io/gate-result/v1' as const;

/** A value or shape problem the per-row reader found. */
export interface GateResultV1ReadFinding {
  /** `UNKNOWN_VALUE`: a closed member holds a value this kernel does not know. `MALFORMED`: anything else. */
  readonly rule: 'UNKNOWN_VALUE' | 'MALFORMED';
  readonly path: readonly (string | number)[];
  readonly message: string;
}

/**
 * Outcome of reading one `gate-result/v1` row (RFC 017 § 8 rules 2 to 4).
 *
 * - `valid`: every member this kernel knows is well formed; `row` holds them.
 * - `not_valid`: the row is kept, but a closed member holds a value this kernel
 *   does not know. It is never a pass and never counts toward a promotion.
 *   `row` is absent, because a typed row would claim a value set it does not have.
 * - `malformed`: the row does not parse, or breaks a cross-field invariant.
 */
export interface GateResultV1ReadResult {
  readonly status: 'valid' | 'not_valid' | 'malformed';
  readonly row?: GateResultV1;
  readonly findings: readonly GateResultV1ReadFinding[];
}

/** Every v1 member with a closed value set, read as an open string so an unknown value is kept. */
const GateResultV1OpenValuesSchema = z.object({
  ...gateResultV1Shape,
  gate_decision: z.string(),
  advisory_severity: z.string().optional(),
  replay_fidelity_level: z.string().optional(),
  coverage: z.object(CoverageSchema.shape),
  coverage_detail: z
    .array(z.object({ ...CoverageDimensionDetailSchema.shape, status: z.string() }))
    .optional(),
});

function malformed(error: z.ZodError): GateResultV1ReadResult {
  return {
    status: 'malformed',
    findings: error.issues.map((issue) => ({
      rule: 'MALFORMED' as const,
      path: issue.path.filter((p): p is string | number => typeof p !== 'symbol'),
      message: issue.message,
    })),
  };
}

/**
 * Read one `gate-result/v1` predicate body the way RFC 017 § 8 says a reader
 * must: unknown members are dropped, an unknown value in a closed member keeps
 * the row and marks it `not_valid`, and nothing throws. Use this, not
 * {@link GateResultV1ReaderSchema}, when a row with a value from a later
 * revision must be reported rather than treated as a parse failure.
 */
export function readGateResultV1Row(input: unknown): GateResultV1ReadResult {
  const open = GateResultV1OpenValuesSchema.safeParse(input);
  if (!open.success) return malformed(open.error);
  const unknown: GateResultV1ReadFinding[] = [];
  const check = (
    known: readonly string[],
    value: string | undefined,
    path: readonly (string | number)[],
  ) => {
    if (value !== undefined && !known.includes(value)) {
      unknown.push({
        rule: 'UNKNOWN_VALUE',
        path,
        message: `"${value}" is not a value this reader knows. The row is kept and is not valid.`,
      });
    }
  };
  check(GateDecisionSchema.options, open.data.gate_decision, ['gate_decision']);
  check(AdvisorySeveritySchema.options, open.data.advisory_severity, ['advisory_severity']);
  check(ReplayFidelityLevelSchema.options, open.data.replay_fidelity_level, [
    'replay_fidelity_level',
  ]);
  open.data.coverage_detail?.forEach((detail, i) => {
    check(CoverageDimensionStatusSchema.options, detail.status, ['coverage_detail', i, 'status']);
  });
  if (unknown.length > 0) return { status: 'not_valid', findings: unknown };
  const row = GateResultV1ReaderSchema.safeParse(input);
  if (!row.success) return malformed(row.error);
  return { status: 'valid', row: row.data, findings: [] };
}
