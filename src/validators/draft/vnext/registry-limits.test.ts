/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * The reason-code registry and the limits profile: the data files agree with
 * the code, the registry is append-only against what is committed, and the
 * limits profile says plainly that its numbers are placeholders.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DRAFT_LIMITS_PROFILE,
  DRAFT_LIMIT_NAMES,
  DRAFT_NAMESPACED_REASON_CODE_PATTERN,
  DRAFT_REASON_CODE_PATTERN,
  DRAFT_REASON_CODE_REGISTRY,
  DraftLimitsProfileShapeSchema,
  DraftReasonCodeRegistryShapeSchema,
  checkDraftLimitsRatchet,
  checkDraftReasonCodeRegistryAppendOnly,
  draftLimitFindings,
  draftRegistryVersionString,
  longestString,
  lookupDraftReasonCode,
  parseDraftRegistryVersion,
  validateDraftLimitsProfile,
  validateDraftReasonCodeRegistry,
} from './index.js';
import type { DraftLimitsProfile, DraftReasonCodeRegistry } from './index.js';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const REGISTRY_PATH = 'schemas/draft/vnext/reason-codes.json';
const LIMITS_PATH = 'schemas/draft/vnext/limits-profile.json';
const readJson = (path: string) =>
  JSON.parse(readFileSync(join(REPO_ROOT, path), 'utf-8')) as unknown;
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

/**
 * The committed copy of `path` on origin/main. `undefined` only when origin/main
 * itself is not available (a shallow clone). Once origin/main exists, a missing
 * file there is an error: a rename must not silently skip the comparison.
 */
function committedOnMain(path: string): unknown {
  try {
    execFileSync('git', ['rev-parse', '--verify', '--quiet', 'origin/main'], {
      cwd: REPO_ROOT,
      stdio: 'ignore',
    });
  } catch {
    return undefined;
  }
  return JSON.parse(
    execFileSync('git', ['show', `origin/main:${path}`], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }),
  ) as unknown;
}

/**
 * Registry version 1 as first committed: each code, its outcome class, the
 * version that introduced it and the SHA-256 of its definition text. A code is
 * never removed and never re-meant, so no line here is ever edited or deleted.
 * A later registry version only adds lines.
 */
const REGISTRY_BASELINE: readonly (readonly [
  string,
  'pass' | 'not_pass',
  number,
  string,
  string,
])[] = [
  [
    'PASS_LOWER_BOUND',
    'pass',
    1,
    '5e2b639745feae7cfd3f57a506671697d2abe21d2e8868e6de4fb6157b539df6',
    'ffe2917d5dc48c9dcd4594f3cd751f6fc06ac3a770f632f04b3cf560a614408b',
  ],
  [
    'FAIL_LOWER_BOUND',
    'not_pass',
    1,
    '4205d35318348837a753dd293e9f771502cbe29527f8c8929d0795c370a8247d',
    'ffe2917d5dc48c9dcd4594f3cd751f6fc06ac3a770f632f04b3cf560a614408b',
  ],
  [
    'UNDER_SAMPLED',
    'not_pass',
    1,
    '5f15f63d065163a4bfc6cc8ecf6c7c8ab74b0b5f9683459f6f3582bd88effe22',
    '1a68c166c3b0ad5412e8e86ee04c9da9456212f4263bb8e6409392f959bf5c05',
  ],
  [
    'JUDGE_UNVALIDATED',
    'not_pass',
    1,
    '7d52254812b16ee16678f0989dcaf7107fc92b609dad3cabb5111e531d6cac04',
    '0b7390f685d45bec1e7efd4f1d87616ea8a58351a08269fa953ac5a0023c7162',
  ],
  [
    'HELD_OUT_MISSING',
    'not_pass',
    1,
    'b10d871afe401cf103aa2ab44a03456e237e07eca2f2714dac55ab4f45ef32c0',
    '0cc0db1bcdccc3bbf974b12d3a32bd99ed43d1258e349e1341d3543b03f3556d',
  ],
  [
    'CASE_INVALID',
    'not_pass',
    1,
    '29077a4a75b3fec84cca52f874132aa693031decdf39bccf84f3250207b3ad65',
    'ea6df2832ff952397ce647b9d7017aaf97c9b4bb9cc83f81116d22acb3312156',
  ],
];

describe('reason-code registry v1', () => {
  const file = readJson(REGISTRY_PATH) as DraftReasonCodeRegistry;

  it('the data file is the registry the code carries', () => {
    expect(file).toEqual(DRAFT_REASON_CODE_REGISTRY);
    expect(validateDraftReasonCodeRegistry(file)).toEqual({ ok: true, findings: [] });
    expect(DraftReasonCodeRegistryShapeSchema.safeParse(file).success).toBe(true);
  });

  it('holds exactly the six initial codes with their outcome classes', () => {
    expect(file.codes.map((entry) => [entry.code, entry.outcome_class])).toEqual([
      ['PASS_LOWER_BOUND', 'pass'],
      ['FAIL_LOWER_BOUND', 'not_pass'],
      ['UNDER_SAMPLED', 'not_pass'],
      ['JUDGE_UNVALIDATED', 'not_pass'],
      ['HELD_OUT_MISSING', 'not_pass'],
      ['CASE_INVALID', 'not_pass'],
    ]);
    expect(file.version).toBe(1);
    expect(file.append_only).toBe(true);
    expect(file.unknown_code_rule).toBe('not_pass');
    for (const entry of file.codes) {
      expect(entry.status).toBe('active');
      expect(entry.definition.length).toBeGreaterThan(40);
      expect(entry.source).toMatch(/intent-eval-lab 1(29|30|31)/);
    }
  });

  it('exactly one code is a pass, and nothing but the registry can make a code a pass', () => {
    expect(file.codes.filter((entry) => entry.outcome_class === 'pass')).toHaveLength(1);
    expect(lookupDraftReasonCode('PASS_LOWER_BOUND')?.outcome_class).toBe('pass');
    expect(lookupDraftReasonCode('PASS_BY_FUTURE_RULE')).toBeUndefined();
    expect(lookupDraftReasonCode('x-example:PASS')).toBeUndefined();
  });

  it('FAILS if an existing code changes meaning, outcome class, origin or source (pinned baseline)', () => {
    const current = file.codes.map((entry) => [
      entry.code,
      entry.outcome_class,
      entry.introduced_in,
      sha256(entry.definition),
      sha256(entry.source),
    ]);
    for (const [index, pinned] of REGISTRY_BASELINE.entries()) {
      expect(current[index], `${pinned[0]} must stay as first committed`).toEqual([...pinned]);
    }
    expect(file.codes.length).toBeGreaterThanOrEqual(REGISTRY_BASELINE.length);
  });

  const onMain = committedOnMain(REGISTRY_PATH) as DraftReasonCodeRegistry | undefined;
  it.runIf(onMain !== undefined)('is append-only against the registry on origin/main', () => {
    expect(checkDraftReasonCodeRegistryAppendOnly(onMain!, file)).toEqual([]);
  });
  it.skipIf(onMain !== undefined)(
    'has no origin/main to compare the registry with (a shallow clone)',
    () => {
      expect(onMain).toBeUndefined();
    },
  );

  it('the append-only check itself catches a re-meant code', () => {
    const changed = structuredClone(file);
    (changed.codes[2] as { outcome_class: string }).outcome_class = 'pass';
    expect(checkDraftReasonCodeRegistryAppendOnly(file, changed).map((f) => f.rule)).toEqual([
      'REGISTRY_CODE_REDEFINED',
    ]);
  });

  it('defines the version string a row carries', () => {
    expect(draftRegistryVersionString(file)).toBe('iep-reasons/1');
    expect(parseDraftRegistryVersion('iep-reasons/1')).toBe(1);
    expect(parseDraftRegistryVersion('iep-reasons/12')).toBe(12);
    expect(parseDraftRegistryVersion('iep-reasons/0')).toBeUndefined();
    expect(parseDraftRegistryVersion('other/1')).toBeUndefined();
  });

  it('reserves the namespaced syntax without admitting any namespaced code', () => {
    expect(DRAFT_NAMESPACED_REASON_CODE_PATTERN.test('x-example:CUSTOM_CHECK')).toBe(true);
    expect(DRAFT_NAMESPACED_REASON_CODE_PATTERN.test('CUSTOM_CHECK')).toBe(false);
    expect(DRAFT_REASON_CODE_PATTERN.test('x-example:CUSTOM_CHECK')).toBe(false);
    expect(file.codes.every((entry) => DRAFT_REASON_CODE_PATTERN.test(entry.code))).toBe(true);
    expect(file.namespaced_code_syntax).toMatch(/Never present in this registry/);
    expect(file.gate_reasons_relationship).toMatch(/never parses a code out of gate_reasons/);
  });
});

describe('limits profile v1', () => {
  const file = readJson(LIMITS_PATH) as DraftLimitsProfile;

  it('the data file is the profile the code carries', () => {
    expect(file).toEqual(DRAFT_LIMITS_PROFILE);
    expect(validateDraftLimitsProfile(file)).toEqual({ ok: true, findings: [] });
    expect(DraftLimitsProfileShapeSchema.safeParse(file).success).toBe(true);
  });

  it('marks every number as provisional', () => {
    expect(file.provisional).toBe(true);
    expect(file.basis).toMatch(/^PROVISIONAL\. Every number is a placeholder/);
    expect(file.basis).toMatch(/to be set from measured staging rows/);
    expect(Object.keys(file.limits).sort()).toEqual([...DRAFT_LIMIT_NAMES].sort());
    for (const name of DRAFT_LIMIT_NAMES) {
      expect(file.limits[name].provisional, name).toBe(true);
      expect(file.limits[name].consumer, name).toBeGreaterThanOrEqual(file.limits[name].producer);
    }
  });

  it('states the both-sides rule and never truncates', () => {
    expect(file.rules).toMatchObject({
      truncation: 'never',
      over_limit_on_write: 'refuse_and_split_rows',
      over_limit_on_read: 'not_pass',
      consumer_ceilings: 'only_rise',
    });
  });

  it('the observed values are what the committed 018b fixtures measure, and nothing more', () => {
    const fixtures = readJson('000-docs/018b-AA-EVAL-vnext-two-emitter-fixtures.json') as Record<
      string,
      {
        fixture: {
          measurement: { cells: unknown[]; run_completeness: { skipped_graders: unknown[] } };
        };
        case_ledger: { cases: unknown[] };
      }
    >;
    const bytes = (value: unknown) => Buffer.byteLength(JSON.stringify(value));
    for (const emitter of ['jrig', 'plugin_eval'] as const) {
      const measurement = fixtures[emitter]?.fixture.measurement;
      const ledger = fixtures[emitter]?.case_ledger;
      expect(file.observed.fixtures[emitter], emitter).toEqual({
        cells_per_row: measurement?.cells.length,
        measurement_bytes: bytes(measurement),
        skipped_graders: measurement?.run_completeness.skipped_graders.length,
        longest_string: longestString(measurement),
        ledger_cases: ledger?.cases.length,
        ledger_bytes: bytes(ledger),
      });
    }
    expect(file.observed.source).toBe('000-docs/018b-AA-EVAL-vnext-two-emitter-fixtures.json');
    expect(file.observed.caveat).toMatch(/not staging rows and they set no limit/);
  });

  const onMain = committedOnMain(LIMITS_PATH) as DraftLimitsProfile | undefined;
  it.runIf(onMain !== undefined)('no consumer ceiling is below the one on origin/main', () => {
    expect(checkDraftLimitsRatchet(onMain!, file)).toEqual([]);
  });
  it.skipIf(onMain !== undefined)(
    'has no origin/main to compare the profile with (a shallow clone)',
    () => {
      expect(onMain).toBeUndefined();
    },
  );

  it('an over-limit message names the limit, the measured value, the profile and the fix', () => {
    const [producer] = draftLimitFindings(file, 'cells_per_row', 'producer', 300, ['cells']);
    expect(producer?.rule).toBe('OVER_LIMIT');
    expect(producer?.message).toBe(
      'cells_per_row=300 exceeds the producer limit 256 (iep-limits/1, provisional). Refuse to emit and split the evidence into several rows by task_id. Never truncate.',
    );
    const [consumer] = draftLimitFindings(file, 'cells_per_row', 'consumer', 2000, ['cells']);
    expect(consumer?.message).toBe(
      'cells_per_row=2000 exceeds the consumer limit 1024 (iep-limits/1, provisional). Treat the row as not-pass and record it as not covered.',
    );
    expect(draftLimitFindings(file, 'cells_per_row', 'producer', 256, [])).toEqual([]);
    // A profile whose numbers have been measured no longer says provisional.
    const measured = { ...file, version: 2, provisional: false };
    expect(
      draftLimitFindings(measured, 'row_bytes', 'consumer', 999999999, [])[0]?.message,
    ).toMatch(/\(iep-limits\/2\)\./);
  });
});
