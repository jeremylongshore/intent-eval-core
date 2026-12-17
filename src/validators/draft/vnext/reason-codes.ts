/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Decision reason-code registry (`iep-reasons`), version 1, and its validators.
 * Record 132 Q3: codes live in a versioned, append-only registry in Core. A code
 * is never removed and never given a new meaning or outcome class; it can only
 * be deprecated. A reader that meets a code it does not know treats that cell as
 * not-pass, whatever class the row carries.
 *
 * The data file is `schemas/draft/vnext/reason-codes.json`; a test holds the
 * constant below equal to it.
 */

import { z } from 'zod';
import { DRAFT_NOTICE, draftFinding, shapeFindings } from './_shared.js';
import type { DraftFinding, DraftWriteResult } from './_shared.js';

export const DRAFT_REASON_REGISTRY_ID = 'iep-reasons' as const;

/** Core code syntax: UPPER_SNAKE. */
export const DRAFT_REASON_CODE_PATTERN = /^[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/**
 * Vendor or experimental syntax: `x-<namespace>:<CODE>`. Reserved in the syntax
 * only. It is never in the registry, so a producer validated here cannot emit
 * it and every reader treats it as an unknown code, which is not-pass.
 */
export const DRAFT_NAMESPACED_REASON_CODE_PATTERN =
  /^x-[a-z0-9]+(-[a-z0-9]+)*:[A-Z][A-Z0-9]*(_[A-Z0-9]+)*$/;

/** Outcome classes. A class a reader does not know is not-pass. */
export const DraftOutcomeClassSchema = z.enum(['pass', 'not_pass']);
export type DraftOutcomeClass = z.infer<typeof DraftOutcomeClassSchema>;

export const DraftReasonCodeEntrySchema = z.strictObject({
  code: z.string().regex(DRAFT_REASON_CODE_PATTERN),
  outcome_class: DraftOutcomeClassSchema,
  /** Registry version that introduced the code. */
  introduced_in: z.number().int().min(1),
  status: z.enum(['active', 'deprecated']),
  /** The meaning. The registry entry gives it; it is never read from the name. */
  definition: z.string().min(1),
  /** The lab method clause or decision record the code implements. */
  source: z.string().min(1),
});
export type DraftReasonCodeEntry = z.infer<typeof DraftReasonCodeEntrySchema>;

export const DraftReasonCodeRegistryShapeSchema = z.strictObject({
  $comment: z.literal(DRAFT_NOTICE),
  registry: z.literal(DRAFT_REASON_REGISTRY_ID),
  version: z.number().int().min(1),
  append_only: z.literal(true),
  unknown_code_rule: z.literal('not_pass'),
  namespaced_code_syntax: z.string().min(1),
  gate_reasons_relationship: z.string().min(1),
  codes: z.array(DraftReasonCodeEntrySchema).min(1),
});
export type DraftReasonCodeRegistry = z.infer<typeof DraftReasonCodeRegistryShapeSchema>;

/** Registry version 1. Six codes, each backed by a method clause. */
export const DRAFT_REASON_CODE_REGISTRY: DraftReasonCodeRegistry = {
  $comment: DRAFT_NOTICE,
  registry: DRAFT_REASON_REGISTRY_ID,
  version: 1,
  append_only: true,
  unknown_code_rule: 'not_pass',
  namespaced_code_syntax:
    'x-<namespace>:<CODE>. Reserved in the syntax for vendor and experimental codes. Never present in this registry, never valid on a first-party production signature, and read as an unknown code (not-pass) by every consumer.',
  gate_reasons_relationship:
    'gate_reasons on gate-result/v1 stays free text and unchanged. Registry codes are carried only in measurement.cells[].decision.reason. A producer may repeat a code in gate_reasons for display. A consumer never parses a code out of gate_reasons and never decides from it.',
  codes: [
    {
      code: 'PASS_LOWER_BOUND',
      outcome_class: 'pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'The criterion met its pass-rate threshold in this cell: the Wilson lower bound is at least the threshold, by the exact comparison on the counts.',
      source: 'intent-eval-lab 129 (iep-stats/1) section 5',
    },
    {
      code: 'FAIL_LOWER_BOUND',
      outcome_class: 'not_pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'The criterion did not meet its pass-rate threshold in this cell: the Wilson lower bound is below the threshold, by the exact comparison on the counts.',
      source: 'intent-eval-lab 129 (iep-stats/1) section 5',
    },
    {
      code: 'UNDER_SAMPLED',
      outcome_class: 'not_pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'The evidence for this criterion in this cell is too thin to decide. A property of the evidence, not of the skill.',
      source: 'intent-eval-lab 129 (iep-stats/1) section 6',
    },
    {
      code: 'JUDGE_UNVALIDATED',
      outcome_class: 'not_pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'A model judge graded this criterion and no fit, fresh, matching judge card supports it.',
      source: 'intent-eval-lab 130 (iep-judge/1) section 9.1',
    },
    {
      code: 'HELD_OUT_MISSING',
      outcome_class: 'not_pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'The ship claim does not rest on valid held-out evidence, the held-out manifest does not match the one the policy names, or a required optimizer row is missing.',
      source: 'intent-eval-lab 131 (iep-task/1) section 5.3',
    },
    {
      code: 'CASE_INVALID',
      outcome_class: 'not_pass',
      introduced_in: 1,
      status: 'active',
      definition:
        'An achievement criterion the policy gates on has no valid held-out case behind it.',
      source: 'intent-eval-lab 131 (iep-task/1) section 3.5',
    },
  ],
};

/** `iep-reasons/<n>`: the form a row carries in `decision.reason.registry_version`. */
export function draftRegistryVersionString(registry: DraftReasonCodeRegistry): string {
  return `${registry.registry}/${registry.version}`;
}

/** Parse `iep-reasons/<n>`. Any other registry family is unknown. */
export function parseDraftRegistryVersion(value: string): number | undefined {
  const match = /^iep-reasons\/([1-9][0-9]*)$/.exec(value);
  return match ? Number(match[1]) : undefined;
}

export function lookupDraftReasonCode(
  code: string,
  registry: DraftReasonCodeRegistry = DRAFT_REASON_CODE_REGISTRY,
): DraftReasonCodeEntry | undefined {
  return registry.codes.find((entry) => entry.code === code);
}

/** Validate a registry document: shape, unique codes, no code from the future. */
export function validateDraftReasonCodeRegistry(input: unknown): DraftWriteResult {
  const parsed = DraftReasonCodeRegistryShapeSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, findings: shapeFindings(parsed.error, 'MALFORMED', []) };
  }
  const findings: DraftFinding[] = [];
  const seen = new Set<string>();
  parsed.data.codes.forEach((entry, index) => {
    if (seen.has(entry.code)) {
      findings.push(
        draftFinding(
          'REGISTRY_DUPLICATE_CODE',
          ['codes', index, 'code'],
          `"${entry.code}" appears twice.`,
        ),
      );
    }
    seen.add(entry.code);
    if (entry.introduced_in > parsed.data.version) {
      findings.push(
        draftFinding(
          'REGISTRY_CODE_FROM_FUTURE',
          ['codes', index, 'introduced_in'],
          `"${entry.code}" claims version ${entry.introduced_in}, after registry version ${parsed.data.version}.`,
        ),
      );
    }
  });
  return { ok: findings.length === 0, findings };
}

/**
 * The append-only rule between two registry versions. `previous` is the
 * committed registry; `next` is the proposed one. A code may be added or
 * deprecated, under a raised version. Nothing else may change, `source`
 * included.
 */
export function checkDraftReasonCodeRegistryAppendOnly(
  previous: DraftReasonCodeRegistry,
  next: DraftReasonCodeRegistry,
): DraftFinding[] {
  const findings: DraftFinding[] = [];
  if (next.version < previous.version) {
    findings.push(
      draftFinding(
        'REGISTRY_VERSION_DECREASED',
        ['version'],
        'A registry version never goes down.',
      ),
    );
  }
  for (const before of previous.codes) {
    const after = lookupDraftReasonCode(before.code, next);
    if (!after) {
      findings.push(
        draftFinding(
          'REGISTRY_CODE_REMOVED',
          ['codes'],
          `"${before.code}" was removed. Deprecate it instead.`,
        ),
      );
    } else if (
      after.outcome_class !== before.outcome_class ||
      after.definition !== before.definition ||
      after.introduced_in !== before.introduced_in ||
      after.source !== before.source ||
      (before.status === 'deprecated' && after.status !== 'deprecated')
    ) {
      findings.push(
        draftFinding(
          'REGISTRY_CODE_REDEFINED',
          ['codes'],
          `"${before.code}" changed its meaning, outcome class, origin or deprecation. Add a new code instead.`,
        ),
      );
    }
  }
  const changed =
    next.codes.length !== previous.codes.length ||
    next.codes.some(
      (after) => lookupDraftReasonCode(after.code, previous)?.status !== after.status,
    );
  if (changed && next.version === previous.version) {
    findings.push(
      draftFinding(
        'REGISTRY_VERSION_NOT_RAISED',
        ['version'],
        'A registry that adds or deprecates a code needs a new version, so a row can name the version it was validated against.',
      ),
    );
  }
  for (const after of next.codes) {
    if (!lookupDraftReasonCode(after.code, previous) && after.introduced_in <= previous.version) {
      findings.push(
        draftFinding(
          'REGISTRY_CODE_BACKDATED',
          ['codes'],
          `"${after.code}" is new but claims version ${after.introduced_in}. A new code needs a new registry version.`,
        ),
      );
    }
  }
  return findings;
}
