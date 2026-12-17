/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * `split-manifest/v1` draft predicate body and the split-burn event (method
 * `iep-task/1`, intent-eval-lab 131 section 5). Record 132 Q5: the predicate is
 * designed now and production-signed only when a real split has been created
 * and burned. No real split exists yet.
 *
 * A manifest is immutable: it lists the case identifiers of one split and their
 * content digests, and its content digest identifies the split. Burning a split
 * is therefore its own signed event that references the manifest; it is never a
 * status inside the manifest. The identifier proposed for the burn event,
 * `split-burn/v1`, is this draft's proposal and has not been ruled on.
 *
 * A held-out manifest is not published. A public repository may carry its
 * digest, never the manifest.
 */

import { z } from 'zod';
import {
  DRAFT_PREDICATE_TYPES,
  DRAFT_SHA256_DIGEST_PATTERN,
  DRAFT_UTC_INSTANT_PATTERN,
  DraftAttestationReferenceSchema,
  DraftIdentifierSchema,
  DraftSaltedDigestSchema,
  attestationReferenceFindings,
  draftFinding,
  readDraft,
  draftSaltReferenceFindings,
  unknownValueFinding,
  validateDraftForWrite,
} from './_shared.js';
import type { DraftFinding, DraftReadResult, DraftWriteResult } from './_shared.js';
import type { DraftCaseLedger } from './case-ledger.js';

export const DRAFT_SPLIT_MANIFEST_FORMAT = 'iep-split-manifest/1' as const;
export const DRAFT_SPLIT_BURN_FORMAT = 'iep-split-burn/1' as const;
export const DRAFT_TASK_METHOD = 'iep-task/1' as const;
export const DRAFT_SPLITS = ['dev', 'held_out'] as const;
/** `threshold`: a case is held out when its hash is below T. `per_criterion`: the small-suite rule. */
export const DRAFT_SPLIT_ASSIGNMENTS = ['threshold', 'per_criterion'] as const;
/** How exposure was found (method 131 section 5.2). */
export const DRAFT_SPLIT_BURN_CAUSES = [
  'optimizer_row_match',
  'skill_text_match',
  'publication',
  'recorded_access',
] as const;

/** `T = floor(f * 2^64)` in exact integer arithmetic, as a decimal string. */
export function draftSplitThreshold(numerator: number, denominator: number): string {
  return ((BigInt(numerator) << 64n) / BigInt(denominator)).toString();
}

/** Shape of a split manifest. Strip mode; closed values are checked after the parse. */
export const DraftSplitManifestShapeSchema = z.object({
  format: z.string(),
  method: z.string(),
  suite_id: DraftIdentifierSchema,
  split: z.string(),
  /** Chosen and recorded before any result exists. */
  salt: DraftIdentifierSchema,
  held_out_fraction: z.object({
    numerator: z.number().int().min(1),
    denominator: z.number().int().min(2),
  }),
  /** Decimal string: an unsigned 64-bit integer does not fit a JSON number. */
  threshold: z.string(),
  assignment: z.string(),
  cases: z.array(
    z.object({ case_id: DraftIdentifierSchema, content_digest: DraftSaltedDigestSchema }),
  ),
});
export type DraftSplitManifest = z.infer<typeof DraftSplitManifestShapeSchema>;

/** Shape of a split-burn event. It references the manifest; it does not change it. */
export const DraftSplitBurnShapeSchema = z.object({
  format: z.string(),
  manifest: DraftAttestationReferenceSchema,
  burned_at: z.string(),
  cause: z.string(),
});
export type DraftSplitBurn = z.infer<typeof DraftSplitBurnShapeSchema>;

/** Closed value sets and cross-field rules of a parsed split manifest. */
export function draftSplitManifestFindings(manifest: DraftSplitManifest): DraftFinding[] {
  const out: DraftFinding[] = [];
  if (manifest.format !== DRAFT_SPLIT_MANIFEST_FORMAT)
    out.push(unknownValueFinding(['format'], manifest.format));
  if (manifest.method !== DRAFT_TASK_METHOD)
    out.push(unknownValueFinding(['method'], manifest.method));
  if (!DRAFT_SPLITS.some((v) => v === manifest.split))
    out.push(unknownValueFinding(['split'], manifest.split));
  if (!DRAFT_SPLIT_ASSIGNMENTS.some((v) => v === manifest.assignment)) {
    out.push(unknownValueFinding(['assignment'], manifest.assignment));
  }
  const { numerator, denominator } = manifest.held_out_fraction;
  if (
    numerator >= denominator ||
    manifest.threshold !== draftSplitThreshold(numerator, denominator)
  ) {
    out.push(
      draftFinding(
        'SPLIT_THRESHOLD',
        ['threshold'],
        'The held-out fraction must satisfy 0 < f < 1, and threshold must equal floor(f * 2^64) as a decimal string.',
      ),
    );
  }
  if (numerator < denominator && greatestCommonDivisor(numerator, denominator) !== 1) {
    out.push(
      draftFinding(
        'SPLIT_FRACTION_NOT_REDUCED',
        ['held_out_fraction'],
        'Write the held-out fraction in lowest terms, so one split has one manifest digest.',
      ),
    );
  }
  if (manifest.cases.length === 0) {
    out.push(draftFinding('SPLIT_EMPTY', ['cases'], 'A split manifest lists at least one case.'));
  }
  const seen = new Set<string>();
  manifest.cases.forEach((entry, index) => {
    if (seen.has(entry.case_id)) {
      out.push(
        draftFinding(
          'SPLIT_DUPLICATE_CASE',
          ['cases', index, 'case_id'],
          `"${entry.case_id}" appears twice.`,
        ),
      );
    }
    seen.add(entry.case_id);
    out.push(
      ...draftSaltReferenceFindings(entry.content_digest, ['cases', index, 'content_digest']),
    );
    if (!DRAFT_SHA256_DIGEST_PATTERN.test(entry.content_digest.digest)) {
      out.push(
        unknownValueFinding(
          ['cases', index, 'content_digest', 'digest'],
          entry.content_digest.digest,
        ),
      );
    }
    if (manifest.split === 'held_out' && !entry.content_digest.salted) {
      out.push(
        draftFinding(
          'SPLIT_UNSALTED_HELD_OUT',
          ['cases', index, 'content_digest'],
          'A digest of held-out content must be salted, because short content can be confirmed by brute force.',
        ),
      );
    }
  });
  return out;
}

function greatestCommonDivisor(a: number, b: number): number {
  return b === 0 ? a : greatestCommonDivisor(b, a % b);
}

/** Closed value sets and rules of a parsed split-burn event. */
export function draftSplitBurnFindings(burn: DraftSplitBurn): DraftFinding[] {
  const out = attestationReferenceFindings(burn.manifest, DRAFT_PREDICATE_TYPES.SPLIT_MANIFEST_V1, [
    'manifest',
  ]);
  if (burn.format !== DRAFT_SPLIT_BURN_FORMAT)
    out.push(unknownValueFinding(['format'], burn.format));
  if (!DRAFT_SPLIT_BURN_CAUSES.some((v) => v === burn.cause))
    out.push(unknownValueFinding(['cause'], burn.cause));
  if (!DRAFT_UTC_INSTANT_PATTERN.test(burn.burned_at)) {
    out.push(
      draftFinding(
        'SPLIT_BURNED_AT',
        ['burned_at'],
        'burned_at is a UTC instant, YYYY-MM-DDThh:mm:ssZ.',
      ),
    );
  }
  return out;
}

export function validateDraftSplitManifestForWrite(
  input: unknown,
  context: { readonly signing_mode: unknown },
): DraftWriteResult {
  return validateDraftForWrite(
    DraftSplitManifestShapeSchema,
    draftSplitManifestFindings,
    input,
    context.signing_mode,
  );
}

export function readDraftSplitManifest(input: unknown): DraftReadResult<DraftSplitManifest> {
  return readDraft(DraftSplitManifestShapeSchema, draftSplitManifestFindings, input);
}

export function validateDraftSplitBurnForWrite(
  input: unknown,
  context: { readonly signing_mode: unknown },
): DraftWriteResult {
  return validateDraftForWrite(
    DraftSplitBurnShapeSchema,
    draftSplitBurnFindings,
    input,
    context.signing_mode,
  );
}

/**
 * A burn restricts: it turns a held-out split into development data. So it
 * fails closed by being applied (RFC 017 § 8 rule 8). Once it parses and its
 * manifest reference is well formed, it is `valid` and takes effect even when
 * its `cause`, `format` or `burned_at` is one this revision does not know; those
 * findings are still returned for display. A producer is still refused them by
 * `validateDraftSplitBurnForWrite`.
 */
export function readDraftSplitBurn(input: unknown): DraftReadResult<DraftSplitBurn> {
  const read = readDraft(DraftSplitBurnShapeSchema, draftSplitBurnFindings, input);
  if (read.value === undefined) return read;
  const blocking = read.findings.filter((finding) => finding.path[0] === 'manifest');
  return { ...read, status: blocking.length === 0 ? 'valid' : 'not_valid' };
}

/** What a verifier resolved about the held-out split a ledger's cases claim. */
export interface DraftResolvedHeldOutSplit {
  /** The held-out manifest the policy names, already read as valid. */
  readonly manifest: DraftSplitManifest;
  /** SHA-256 the verifier computed over the canonical manifest content. */
  readonly content_sha256: string;
  /** Every verified burn event the verifier knows. */
  readonly burns: readonly DraftSplitBurn[];
}

/**
 * A development result must not be presented as held-out. Every ledger case
 * that claims `held_out` must be listed in the held-out manifest, that manifest
 * must itself be a held-out manifest, and it must not be burned. A burned split
 * is development data.
 */
export function checkDraftCaseLedgerAgainstSplit(
  ledger: DraftCaseLedger,
  heldOut: DraftResolvedHeldOutSplit,
): DraftFinding[] {
  const out: DraftFinding[] = [];
  const listed = new Map(
    heldOut.manifest.cases.map((entry) => [entry.case_id, entry.content_digest.digest]),
  );
  const burned = heldOut.burns.some(
    (burn) => burn.manifest.digest['sha256'] === heldOut.content_sha256,
  );
  ledger.cases.forEach((entry, index) => {
    if (entry.split !== 'held_out') return;
    if (heldOut.manifest.split !== 'held_out' || !listed.has(entry.case_id)) {
      out.push(
        draftFinding(
          'SPLIT_MISMATCH',
          ['cases', index, 'split'],
          `Case "${entry.case_id}" claims held_out but is not in the held-out manifest. A development result is not held-out evidence.`,
        ),
      );
    } else if (ledger.suite_id !== heldOut.manifest.suite_id) {
      out.push(
        draftFinding(
          'SPLIT_SUITE_MISMATCH',
          ['suite_id'],
          `The ledger names suite "${String(ledger.suite_id)}", but the held-out manifest is for suite "${heldOut.manifest.suite_id}".`,
        ),
      );
    } else if (entry.content_digest?.digest !== listed.get(entry.case_id)) {
      out.push(
        draftFinding(
          'SPLIT_CONTENT_MISMATCH',
          ['cases', index, 'content_digest'],
          `Case "${entry.case_id}" does not carry the content digest the held-out manifest lists for it. A case id alone does not show the same content was run.`,
        ),
      );
    } else if (burned) {
      out.push(
        draftFinding(
          'SPLIT_BURNED',
          ['cases', index, 'split'],
          'The held-out split this case belongs to is burned. A burned split is development data.',
        ),
      );
    }
  });
  return out;
}
