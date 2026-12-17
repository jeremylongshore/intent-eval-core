/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * `judge-card/v1` draft predicate body: one judge, one criterion, measured
 * against human-labelled test items (method `iep-judge/1`, intent-eval-lab 130
 * section 7). Record 132 Q5: the predicate is designed now and production-signed
 * only when a real gold set labelled by at least two human annotators exists.
 * No such set exists yet, so no real instance has exercised this shape.
 *
 * Privacy rules this draft enforces or states:
 *   - annotators appear only as opaque pseudonyms. A pseudonym is derived with a
 *     salt that is new for each card, so it is never stable across cards. No
 *     name, email address or handle is a valid value;
 *   - digests of gold labels, verdicts and items are salted;
 *   - the card carries no client content: identifiers, counts, statistics and
 *     digests only;
 *   - the card records when it was measured. It carries no staleness flag,
 *     because staleness is decided by the reader at read time.
 *
 * The kernel recomputes what follows from the counts (Wilson intervals and the
 * fitness result). Krippendorff's alpha and Cohen's kappa need the labels, which
 * a verifier rebuilds from the pinned digests; they are range-checked only.
 */

import { z } from 'zod';
import {
  DRAFT_SHA256_DIGEST_PATTERN,
  DRAFT_UTC_INSTANT_PATTERN,
  DraftIdentifierSchema,
  DraftSaltedDigestSchema,
  DraftToolVersionSchema,
  draftFinding,
  readDraft,
  draftSaltReferenceFindings,
  unknownValueFinding,
  validateDraftForWrite,
} from './_shared.js';
import type {
  DraftFinding,
  DraftPath,
  DraftReadResult,
  DraftSaltedDigest,
  DraftWriteResult,
} from './_shared.js';
import {
  DRAFT_RECOMPUTE_TOLERANCE,
  isEncodedStatistic,
  meetsLowerBound,
  statisticAgrees,
  wilsonInterval,
} from './statistics.js';

export const DRAFT_JUDGE_CARD_FORMAT = 'iep-judge-card/1' as const;
export const DRAFT_JUDGE_METHOD = 'iep-judge/1' as const;
export const DRAFT_SETTLEMENT_METHODS = ['third_annotator', 'recorded_discussion'] as const;

/** Opaque annotator pseudonym. Never a name, an email address or a handle. */
export const DRAFT_ANNOTATOR_PSEUDONYM_PATTERN = /^ann-[a-f0-9]{16,64}$/;

/** Fitness limits of method 130 sections 4.3, 4.4 and 6. */
export const DRAFT_JUDGE_FITNESS = {
  alpha_min: 0.8,
  accuracy_lower_min: 0.8,
  false_pass_upper_max: 0.25,
  test_items_min: 100,
  class_items_min: 40,
  annotators_min: 2,
  runs_per_item: 3,
} as const;

const Count = z.number().int().nonnegative();
const ConfusionRow = z.object({ pass: Count, fail: Count, unknown: Count });

/** Shape of a judge card. Strip mode; closed values are checked after the parse. */
export const DraftJudgeCardShapeSchema = z.object({
  format: z.string(),
  method: z.string(),
  judge: z.object({
    /** SHA-256 over the canonical JSON of the full judge configuration (method 130 section 2). */
    identity_digest: z.string(),
    provider: DraftIdentifierSchema,
    /** Resolved model id. Never an alias. */
    model_id: DraftIdentifierSchema,
    runner: DraftToolVersionSchema,
  }),
  criterion: z.object({ criterion_id: DraftIdentifierSchema, rubric_digest: z.string() }),
  gold_set: z.object({
    test_items: z.object({ digest: DraftSaltedDigestSchema, pass: Count, fail: Count }),
    development_items: z.object({ digest: DraftSaltedDigestSchema }),
    annotators: z.array(z.string()),
    agreement: z.object({
      alpha: z.number(),
      lower: z.number(),
      upper: z.number(),
      confidence: z.number(),
    }),
    settlement: z.string(),
    /** Method 130 section 4.5: a verified reviewer identity and a pinned session. */
    provenance: z.object({
      reviewer_identity_verified: z.boolean(),
      session_digest: DraftSaltedDigestSchema,
    }),
  }),
  labels: z.object({
    gold_labels_digest: DraftSaltedDigestSchema,
    judge_verdicts_digest: DraftSaltedDigestSchema,
  }),
  runs_per_item: z.number().int(),
  /**
   * Judge runs that errored, by gold class. An errored run is not a verdict, so a
   * card that dropped it would hide whatever the judge would have said. Any errored
   * run on a gold-fail item could hide a false pass, so it makes the judge not fit.
   */
  errored_runs: z.object({ gold_pass: Count, gold_fail: Count }),
  /** Item judge labels against gold labels. */
  confusion: z.object({ gold_pass: ConfusionRow, gold_fail: ConfusionRow }),
  accuracy: z.object({ correct: Count, lower: z.number(), upper: z.number() }),
  /** `upper` is the bound method 130 writes f_U, rounded up to six decimal places. */
  false_pass: z.object({ items: Count, lower: z.number(), upper: z.number() }),
  false_fail: z.object({ items: Count, lower: z.number(), upper: z.number() }),
  unknown_items: Count,
  kappa: z.number(),
  fit: z.boolean(),
  measured_at: z.string(),
  spot_check_records: z.array(DraftSaltedDigestSchema).optional(),
});
export type DraftJudgeCard = z.infer<typeof DraftJudgeCardShapeSchema>;

function saltedDigestFindings(value: DraftSaltedDigest, path: DraftPath): DraftFinding[] {
  const out: DraftFinding[] = [...draftSaltReferenceFindings(value, path)];
  if (!DRAFT_SHA256_DIGEST_PATTERN.test(value.digest))
    out.push(unknownValueFinding([...path, 'digest'], value.digest));
  if (!value.salted) {
    out.push(
      draftFinding(
        'JUDGE_CARD_UNSALTED_DIGEST',
        path,
        'Every content digest in a judge card is salted.',
      ),
    );
  }
  return out;
}

/** Closed value sets and cross-field rules of a parsed judge card. */
export function draftJudgeCardFindings(card: DraftJudgeCard): DraftFinding[] {
  const out: DraftFinding[] = [];
  const add = (rule: string, path: DraftPath, message: string) =>
    out.push(draftFinding(rule, path, message));

  if (card.format !== DRAFT_JUDGE_CARD_FORMAT)
    out.push(unknownValueFinding(['format'], card.format));
  if (card.method !== DRAFT_JUDGE_METHOD) out.push(unknownValueFinding(['method'], card.method));
  if (!DRAFT_SETTLEMENT_METHODS.some((v) => v === card.gold_set.settlement)) {
    out.push(unknownValueFinding(['gold_set', 'settlement'], card.gold_set.settlement));
  }
  if (card.gold_set.agreement.confidence !== 0.95) {
    out.push(
      unknownValueFinding(
        ['gold_set', 'agreement', 'confidence'],
        card.gold_set.agreement.confidence,
      ),
    );
  }
  for (const [name, value] of [
    ['judge.identity_digest', card.judge.identity_digest],
    ['criterion.rubric_digest', card.criterion.rubric_digest],
  ] as const) {
    if (!DRAFT_SHA256_DIGEST_PATTERN.test(value))
      out.push(unknownValueFinding(name.split('.'), value));
  }
  out.push(
    ...saltedDigestFindings(card.gold_set.test_items.digest, ['gold_set', 'test_items', 'digest']),
    ...saltedDigestFindings(card.gold_set.development_items.digest, [
      'gold_set',
      'development_items',
      'digest',
    ]),
    ...saltedDigestFindings(card.gold_set.provenance.session_digest, [
      'gold_set',
      'provenance',
      'session_digest',
    ]),
    ...saltedDigestFindings(card.labels.gold_labels_digest, ['labels', 'gold_labels_digest']),
    ...saltedDigestFindings(card.labels.judge_verdicts_digest, ['labels', 'judge_verdicts_digest']),
    ...(card.spot_check_records ?? []).flatMap((record, index) =>
      saltedDigestFindings(record, ['spot_check_records', index]),
    ),
  );

  const annotators = card.gold_set.annotators;
  if (annotators.some((a) => !DRAFT_ANNOTATOR_PSEUDONYM_PATTERN.test(a))) {
    add(
      'JUDGE_CARD_ANNOTATOR_NOT_PSEUDONYM',
      ['gold_set', 'annotators'],
      'An annotator appears only as an opaque pseudonym (ann- followed by 16 to 64 hex characters), salted for this card.',
    );
  }
  if (
    new Set(annotators).size !== annotators.length ||
    annotators.length < DRAFT_JUDGE_FITNESS.annotators_min
  ) {
    add(
      'JUDGE_CARD_ANNOTATORS',
      ['gold_set', 'annotators'],
      'A gold set has at least two distinct annotators.',
    );
  }
  if (!card.gold_set.provenance.reviewer_identity_verified) {
    add(
      'JUDGE_CARD_PROVENANCE',
      ['gold_set', 'provenance'],
      'Gold labels need a verified reviewer identity and a pinned session.',
    );
  }
  if (!DRAFT_UTC_INSTANT_PATTERN.test(card.measured_at)) {
    add(
      'JUDGE_CARD_MEASURED_AT',
      ['measured_at'],
      'measured_at is a UTC instant, YYYY-MM-DDThh:mm:ssZ.',
    );
  }
  if (card.runs_per_item !== DRAFT_JUDGE_FITNESS.runs_per_item) {
    add('JUDGE_CARD_RUNS', ['runs_per_item'], 'A judge is run three times on every test item.');
  }
  const { alpha, lower, upper } = card.gold_set.agreement;
  if (
    !(lower >= -1 && lower <= alpha && alpha <= upper && upper <= 1) ||
    !(card.kappa >= -1 && card.kappa <= 1)
  ) {
    add(
      'JUDGE_CARD_AGREEMENT_RANGE',
      ['gold_set', 'agreement'],
      'alpha with its interval, and kappa, lie in [-1, 1], with lower <= alpha <= upper.',
    );
  }

  const { pass, fail } = card.gold_set.test_items;
  const { gold_pass: goldPass, gold_fail: goldFail } = card.confusion;
  const countsHold =
    goldPass.pass + goldPass.fail + goldPass.unknown === pass &&
    goldFail.pass + goldFail.fail + goldFail.unknown === fail &&
    pass >= 1 &&
    fail >= 1 &&
    card.accuracy.correct === goldPass.pass + goldFail.fail &&
    card.false_fail.items === pass - goldPass.pass &&
    card.false_pass.items >= goldFail.pass &&
    card.false_pass.items <= fail - goldFail.fail &&
    card.unknown_items >= goldPass.unknown + goldFail.unknown &&
    card.unknown_items <= pass + fail &&
    card.errored_runs.gold_pass <= card.runs_per_item * pass &&
    card.errored_runs.gold_fail <= card.runs_per_item * fail;
  if (!countsHold) {
    add(
      'JUDGE_CARD_COUNTS',
      ['confusion'],
      'The confusion matrix rows must sum to the class counts, the correct, false-pass, false-fail and unknown item counts must follow from it, and errored runs cannot exceed the runs made.',
    );
    return out; // no statistic can be recomputed from counts that do not add up
  }

  const statistic = (emitted: number, recomputed: number, path: DraftPath, roundedUp = false) => {
    const agrees = roundedUp
      ? emitted - recomputed >= -1e-9 && emitted - recomputed <= 2 * DRAFT_RECOMPUTE_TOLERANCE
      : statisticAgrees(emitted, recomputed);
    if (!isEncodedStatistic(emitted))
      add('STATISTIC_ENCODING', path, 'A statistic carries at most six decimal places.');
    else if (!agrees)
      add('STATISTIC_MISMATCH', path, `Emitted ${emitted}; the counts give ${recomputed}.`);
  };
  const total = pass + fail;
  const accuracy = wilsonInterval({ graded: total, passed: card.accuracy.correct });
  const falsePass = wilsonInterval({ graded: fail, passed: card.false_pass.items });
  const falseFail = wilsonInterval({ graded: pass, passed: card.false_fail.items });
  statistic(card.accuracy.lower, accuracy.lower, ['accuracy', 'lower']);
  statistic(card.accuracy.upper, accuracy.upper, ['accuracy', 'upper']);
  statistic(card.false_pass.lower, falsePass.lower, ['false_pass', 'lower']);
  statistic(card.false_pass.upper, falsePass.upper, ['false_pass', 'upper'], true);
  statistic(card.false_fail.lower, falseFail.lower, ['false_fail', 'lower']);
  statistic(card.false_fail.upper, falseFail.upper, ['false_fail', 'upper']);

  // The false-pass limit is compared on the recorded exact decimal (method 130 section 6).
  const fit =
    alpha >= DRAFT_JUDGE_FITNESS.alpha_min &&
    total >= DRAFT_JUDGE_FITNESS.test_items_min &&
    Math.min(pass, fail) >= DRAFT_JUDGE_FITNESS.class_items_min &&
    meetsLowerBound(
      { graded: total, passed: card.accuracy.correct },
      DRAFT_JUDGE_FITNESS.accuracy_lower_min,
    ) &&
    card.false_pass.upper <= DRAFT_JUDGE_FITNESS.false_pass_upper_max &&
    card.errored_runs.gold_fail === 0;
  if (card.fit !== fit) {
    add(
      'JUDGE_CARD_FITNESS',
      ['fit'],
      `The recorded counts and agreement make this judge ${fit ? 'fit' : 'not fit'}.`,
    );
  }
  return out;
}

/** Write side. `rekor_production` is always refused while the predicate is a draft. */
export function validateDraftJudgeCardForWrite(
  input: unknown,
  context: { readonly signing_mode: unknown },
): DraftWriteResult {
  return validateDraftForWrite(
    DraftJudgeCardShapeSchema,
    draftJudgeCardFindings,
    input,
    context.signing_mode,
  );
}

/** Read side: unknown members dropped, unknown values and broken rules not valid. */
export function readDraftJudgeCard(input: unknown): DraftReadResult<DraftJudgeCard> {
  return readDraft(DraftJudgeCardShapeSchema, draftJudgeCardFindings, input);
}

/** The part of a measurement cell that names the judge which graded it. */
export interface DraftJudgedCell {
  readonly criterion_id: string;
  readonly judge?: { readonly identity_digest: string; readonly rubric_digest: string };
}

/**
 * Joins a judge card to the cell it is offered for (RFC 017 § 16.1 item 11).
 * `criterion_id` alone is not a join key: a card for another judge configuration
 * or another version of the rubric would match. The card applies only when the
 * criterion, the judge configuration digest and the rubric digest all match.
 */
export function checkDraftJudgeCardJoin(
  card: DraftJudgeCard,
  cell: DraftJudgedCell,
): DraftFinding[] {
  if (cell.judge === undefined) {
    return [
      draftFinding(
        'JUDGE_CARD_JOIN_ABSENT',
        ['judge'],
        'The cell names no judge, so no judge card can be shown to be the one that graded it.',
      ),
    ];
  }
  const matches =
    card.criterion.criterion_id === cell.criterion_id &&
    card.judge.identity_digest === cell.judge.identity_digest &&
    card.criterion.rubric_digest === cell.judge.rubric_digest;
  return matches
    ? []
    : [
        draftFinding(
          'JUDGE_CARD_JOIN_MISMATCH',
          ['judge'],
          'The card is for another criterion, judge configuration or rubric than the one that graded this cell.',
        ),
      ];
}
