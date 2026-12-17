/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Runs every committed conformance vector through the draft validators and
 * through the draft JSON Schemas. The vectors are synthetic: hand-built inputs,
 * one rule each, with the expected result and reason written beside them. None
 * is evidence from a real run.
 */

import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Module from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv';
import { describe, expect, it } from 'vitest';
import {
  DRAFT_CELL_MEMBERS,
  DRAFT_MEASUREMENT_MEMBERS,
  DRAFT_NOTICE,
  checkDraftCaseLedgerAgainstSplit,
  checkDraftJudgeCardJoin,
  checkDraftLimitsRatchet,
  checkDraftReasonCodeRegistryAppendOnly,
  readDraftCaseLedger,
  readDraftGateResultRow,
  readDraftJudgeCard,
  readDraftSplitBurn,
  readDraftSplitManifest,
  validateDraftCaseLedgerForWrite,
  validateDraftGateResultRowForWrite,
  validateDraftJudgeCardForWrite,
  validateDraftLimitsProfile,
  validateDraftReasonCodeRegistry,
  validateDraftSplitBurnForWrite,
  validateDraftSplitManifestForWrite,
} from './index.js';
import type {
  DraftCaseLedger,
  DraftFinding,
  DraftJudgeCard,
  DraftJudgedCell,
  DraftLimitsProfile,
  DraftReasonCodeRegistry,
  DraftResolvedHeldOutSplit,
  DraftRowReadContext,
  DraftRowWriteContext,
} from './index.js';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const DRAFT_SCHEMA_DIR = join(REPO_ROOT, 'schemas/draft/vnext');

function readRepoJson(path: string): unknown {
  return JSON.parse(readFileSync(join(REPO_ROOT, path), 'utf-8'));
}

function sha256Hex(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

/**
 * RFC 8785 canonical JSON for the values the vectors use: objects, arrays,
 * strings, booleans and integers. That subset needs only sorted keys and no
 * whitespace, so it is written out here instead of taking a dependency.
 */
function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(record[key])}`)
      .join(',')}}`;
  }
  return JSON.stringify(value);
}

interface Vector {
  id: string;
  title: string;
  covers?: string[];
  operation: string;
  context?: Record<string, unknown>;
  input?: unknown;
  previous?: unknown;
  next?: unknown;
  expect: {
    result: string;
    rules: string[];
    json_schema: 'accepts' | 'rejects' | 'not_applicable';
    self_consistent_pass?: boolean;
    measurement?: string;
  };
}
interface VectorFile {
  $comment: string;
  synthetic: boolean;
  notice: string;
  subject: string;
  vectors: Vector[];
}

const CONFORMANCE_DIR = join(DRAFT_SCHEMA_DIR, 'conformance');
const FILES = readdirSync(CONFORMANCE_DIR)
  .filter((name) => name.endsWith('.vectors.json'))
  .sort();
const LOADED = FILES.map((name) => ({
  name,
  file: readRepoJson(`schemas/draft/vnext/conformance/${name}`) as VectorFile,
}));
const ALL = LOADED.flatMap(({ name, file }) => file.vectors.map((vector) => ({ name, vector })));

// Same CommonJS interop as the other schema tests: ajv's 2020 build exposes the
// class as `default` under NodeNext resolution.
const Ajv2020 = (
  Ajv2020Module as unknown as {
    default: new (opts: object) => { compile(schema: object): ValidateFunction };
  }
).default;
const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true });
function schema(name: string): ValidateFunction {
  return ajv.compile(readRepoJson(`schemas/draft/vnext/${name}.schema.json`) as object);
}
const SCHEMAS: Record<string, ValidateFunction> = {
  measurement: schema('measurement'),
  'case-ledger': schema('case-ledger'),
  'judge-card': schema('judge-card'),
  'split-manifest': schema('split-manifest'),
  'split-burn': schema('split-burn'),
  'reason-codes': schema('reason-codes'),
  'limits-profile': schema('limits-profile'),
};
/** Which producer schema a vector's document is checked against. */
const SCHEMA_FOR: Record<string, string> = {
  write_row: 'measurement',
  read_row: 'measurement',
  write_case_ledger: 'case-ledger',
  read_case_ledger: 'case-ledger',
  write_judge_card: 'judge-card',
  read_judge_card: 'judge-card',
  write_split_manifest: 'split-manifest',
  read_split_manifest: 'split-manifest',
  write_split_burn: 'split-burn',
  read_split_burn: 'split-burn',
  validate_registry: 'reason-codes',
  validate_limits_profile: 'limits-profile',
};

interface Outcome {
  result: string;
  findings: readonly DraftFinding[];
  self_consistent_pass?: boolean;
  measurement?: string;
}
const write = (r: { ok: boolean; findings: readonly DraftFinding[] }): Outcome => ({
  result: r.ok ? 'accepted' : 'refused',
  findings: r.findings,
});
const read = (r: { status: string; findings: readonly DraftFinding[] }): Outcome => ({
  result: r.status,
  findings: r.findings,
});
const check = (findings: DraftFinding[], bad: string, good: string): Outcome => ({
  result: findings.length > 0 ? bad : good,
  findings,
});

function run(v: Vector): Outcome {
  const signing = { signing_mode: v.context?.['signing_mode'] };
  switch (v.operation) {
    case 'write_row':
      return write(
        validateDraftGateResultRowForWrite(v.input, v.context as unknown as DraftRowWriteContext),
      );
    case 'read_row': {
      const r = readDraftGateResultRow(v.input, v.context as unknown as DraftRowReadContext);
      return {
        ...read(r),
        self_consistent_pass: r.self_consistent_pass,
        measurement: r.measurement,
      };
    }
    case 'write_case_ledger':
      return write(
        validateDraftCaseLedgerForWrite(v.input, {
          ...signing,
          serialized_bytes: v.context?.['serialized_bytes'] as number,
        }),
      );
    case 'read_case_ledger':
      return read(
        readDraftCaseLedger(v.input, {
          serialized_bytes: v.context?.['serialized_bytes'] as number,
        }),
      );
    case 'write_judge_card':
      return write(validateDraftJudgeCardForWrite(v.input, signing));
    case 'read_judge_card':
      return read(readDraftJudgeCard(v.input));
    case 'write_split_manifest':
      return write(validateDraftSplitManifestForWrite(v.input, signing));
    case 'read_split_manifest':
      return read(readDraftSplitManifest(v.input));
    case 'write_split_burn':
      return write(validateDraftSplitBurnForWrite(v.input, signing));
    case 'read_split_burn':
      return read(readDraftSplitBurn(v.input));
    case 'check_ledger_against_split':
      return check(
        checkDraftCaseLedgerAgainstSplit(
          v.input as DraftCaseLedger,
          v.context?.['held_out'] as DraftResolvedHeldOutSplit,
        ),
        'not_valid',
        'valid',
      );
    case 'check_judge_card_join':
      return check(
        checkDraftJudgeCardJoin(v.previous as DraftJudgeCard, v.next as DraftJudgedCell),
        'not_valid',
        'valid',
      );
    case 'validate_registry':
      return write(validateDraftReasonCodeRegistry(v.input));
    case 'check_registry_append_only':
      return check(
        checkDraftReasonCodeRegistryAppendOnly(
          v.previous as DraftReasonCodeRegistry,
          v.next as DraftReasonCodeRegistry,
        ),
        'refused',
        'accepted',
      );
    case 'validate_limits_profile':
      return write(validateDraftLimitsProfile(v.input));
    case 'check_limits_ratchet':
      return check(
        checkDraftLimitsRatchet(v.previous as DraftLimitsProfile, v.next as DraftLimitsProfile),
        'refused',
        'accepted',
      );
    default:
      throw new Error(`Unknown vector operation ${v.operation}`);
  }
}

describe('draft vNext conformance vectors', () => {
  it('finds the committed vector files', () => {
    expect(FILES).toEqual([
      'case-ledger.vectors.json',
      'judge-card.vectors.json',
      'limits.vectors.json',
      'measurement-read.vectors.json',
      'measurement-write.vectors.json',
      'reason-codes.vectors.json',
      'split.vectors.json',
    ]);
  });

  it.each(LOADED)('$name says it is synthetic and a draft', ({ file }) => {
    expect(file.$comment).toBe(DRAFT_NOTICE);
    expect(file.synthetic).toBe(true);
    expect(file.notice).toMatch(/Synthetic conformance vectors/);
    expect(file.notice).toMatch(/None is evidence from a real run/);
    expect(file.vectors.length).toBeGreaterThan(0);
  });

  it('gives every vector a unique id, a result and a reason', () => {
    const ids = ALL.map(({ vector }) => vector.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const { vector } of ALL) {
      const positive = vector.expect.result === 'accepted' || vector.expect.result === 'valid';
      expect(['accepted', 'refused', 'valid', 'not_valid'], `${vector.id} result`).toContain(
        vector.expect.result,
      );
      // A negative vector names at least one rule; a positive vector names none,
      // except a restrictive document that applies despite values it does not
      // know (a split burn): its findings are reported and do not stop it.
      if (vector.operation === 'read_split_burn' && positive) continue;
      expect(vector.expect.rules.length > 0, `${vector.id} rules`).toBe(!positive);
    }
  });

  it.each(ALL)('$vector.id $vector.title', ({ vector }) => {
    const outcome = run(vector);
    const rules = [...new Set(outcome.findings.map((f) => f.rule))].sort();
    expect({ result: outcome.result, rules }).toEqual({
      result: vector.expect.result,
      rules: vector.expect.rules,
    });
    if (vector.operation === 'read_row') {
      expect(outcome.self_consistent_pass).toBe(vector.expect.self_consistent_pass);
      expect(outcome.measurement).toBe(vector.expect.measurement);
    }
    // Nothing that is not valid ever counts as a pass.
    if (outcome.result !== 'valid') expect(outcome.self_consistent_pass ?? false).toBe(false);
    // Every finding says what, where and why.
    for (const finding of outcome.findings) {
      expect(finding.message.length).toBeGreaterThan(10);
      expect(Array.isArray(finding.path)).toBe(true);
    }
  });

  it.each(ALL)('$vector.id producer JSON Schema expectation holds', ({ vector }) => {
    const target = SCHEMA_FOR[vector.operation];
    const document =
      target === 'measurement'
        ? (vector.input as Record<string, unknown> | undefined)?.['measurement']
        : vector.input;
    const validate = target === undefined ? undefined : SCHEMAS[target];
    const actual =
      validate === undefined || typeof document !== 'object' || document === null
        ? 'not_applicable'
        : validate(document)
          ? 'accepts'
          : 'rejects';
    expect(actual).toBe(vector.expect.json_schema);
  });

  it('a positive write vector is always accepted by the producer JSON Schema', () => {
    for (const { vector } of ALL) {
      if (vector.operation.startsWith('write_') && vector.expect.result === 'accepted') {
        expect(vector.expect.json_schema, vector.id).toBe('accepts');
      }
    }
  });

  it('shows that the JSON Schema alone cannot enforce the cross-field invariants', () => {
    const silent = ALL.filter(
      ({ vector }) =>
        vector.operation === 'write_row' &&
        vector.expect.result === 'refused' &&
        vector.expect.json_schema === 'accepts',
    ).flatMap(({ vector }) => vector.expect.rules);
    // Each of these is refused by the write-side validator on a document the
    // producer JSON Schema accepts.
    for (const rule of [
      'STATISTIC_MISMATCH',
      'PASS_ABOVE_NOT_PASS_CELL',
      'PARTIAL_RUN_WITH_PASS',
      'PROVENANCE_SOURCE',
      'COUNTS_ARITHMETIC',
      'INTERVAL_BOUNDS',
      'PASS_ALL_K_UNDEFINED',
      'WITH_ARM_MISMATCH',
      'MODEL_PIN_MISMATCH',
      'ERROR_ROW_CELLS',
      'DECISION_DISAGREES_WITH_COUNTS',
      'UNDER_SAMPLED_FLAG',
      'OVER_LIMIT',
      'PRODUCTION_SIGNING_RESERVED',
    ]) {
      expect(silent, rule).toContain(rule);
    }
  });

  it('covers every negative control of record 132 exit criterion E5', () => {
    const covered = new Map<string, string[]>();
    for (const { vector } of ALL) {
      const negative = vector.expect.result === 'refused' || vector.expect.result === 'not_valid';
      for (const item of vector.covers ?? []) {
        expect(negative, `${vector.id} claims to cover a negative control`).toBe(true);
        covered.set(item, [...(covered.get(item) ?? []), vector.id]);
      }
    }
    expect([...covered.keys()].sort()).toEqual([
      'E5: a dev-split result presented as held-out',
      'E5: a ledger digest that resolves to nothing',
      'E5: a partial run with a pass',
      'E5: a pass above a not-pass cell',
      'E5: a row replayed from another revision',
      'E5: an over-limit row',
      'E5: an unknown reason code',
      'E5: counts that disagree with the statistics',
      'E5: reported presented as executed',
    ]);
    // Each control that a reader can meet is exercised on the read side too.
    const readSide = ALL.filter(({ vector }) => vector.operation === 'read_row').flatMap(
      ({ vector }) => vector.covers ?? [],
    );
    expect(new Set(readSide).size).toBe(8);
  });

  it('carries real digests where a vector says a ledger resolves', () => {
    let checked = 0;
    for (const { vector } of ALL) {
      const ledger = vector.context?.['case_ledger'] as
        | { status: string; content_sha256: string; content: unknown }
        | undefined;
      if (vector.operation !== 'read_row' || ledger?.status !== 'resolved') continue;
      if (vector.expect.rules.includes('LEDGER_DIGEST_MISMATCH')) continue;
      if (typeof ledger.content !== 'object') continue;
      expect(sha256Hex(canonicalJson(ledger.content)), vector.id).toBe(ledger.content_sha256);
      checked += 1;
    }
    expect(checked).toBeGreaterThanOrEqual(5);
  });

  it('refuses inherited Object.prototype names as unknown members, at the top and in a cell', () => {
    const vectors = readRepoJson(
      'schemas/draft/vnext/conformance/measurement-write.vectors.json',
    ) as {
      vectors: { id: string; input: unknown }[];
    };
    const base = vectors.vectors.find((v) => v.id === 'MW-P01')?.input;
    if (base === undefined) throw new Error('MW-P01 missing');
    const text = JSON.stringify(base);
    for (const key of [
      'constructor',
      'toString',
      'valueOf',
      'hasOwnProperty',
      'isPrototypeOf',
      '__proto__',
    ]) {
      const top = JSON.parse(
        text.replace('"methods":', `"${key}":{"smuggled":true},"methods":`),
      ) as unknown;
      const cell = JSON.parse(
        text.replace('"criterion_id":', `"${key}":"x","criterion_id":`),
      ) as unknown;
      for (const [where, row] of [
        ['top', top],
        ['cell', cell],
      ] as const) {
        const result = validateDraftGateResultRowForWrite(row, {
          signing_mode: 'sigstore_staging',
          serialized_bytes: 1500,
        });
        expect(result.ok, `${key} at ${where}`).toBe(false);
        expect(
          result.findings.some((f: DraftFinding) => f.rule === 'UNKNOWN_MEMBER'),
          `${key} at ${where}`,
        ).toBe(true);
      }
    }
  });

  it('lists the same must-understand names in the JSON Schema as the validator knows', () => {
    const measurementSchema = readRepoJson('schemas/draft/vnext/measurement.schema.json') as {
      properties: { critical: { items: { enum: string[] } } };
    };
    const known = [
      ...DRAFT_MEASUREMENT_MEMBERS,
      ...DRAFT_CELL_MEMBERS.map((member) => `cells.${member}`),
    ].sort();
    expect([...measurementSchema.properties.critical.items.enum].sort()).toEqual(known);
  });

  it('reads an undefined row as zero bytes and refuses it as not a row', () => {
    const result = readDraftGateResultRow(undefined, {
      serialized_bytes: 0,
      signer: 'first_party_runner',
      expected_input_hash: null,
    });
    expect(result.status).toBe('not_valid');
    expect(result.measurement).toBe('not_read');
    expect(result.findings.map((f) => f.rule)).toContain('V1_ROW_INVALID');
  });

  it('uses no real model id, name or address in any vector', () => {
    for (const { name } of LOADED) {
      const text = JSON.stringify(readRepoJson(`schemas/draft/vnext/conformance/${name}`));
      expect(text, name).not.toMatch(/claude-|gpt-|gemini-/i);
      // The only address is the reserved example domain, in one negative vector.
      const addresses = text.match(/[A-Za-z0-9._-]+@[A-Za-z0-9-]+\.[a-z]{2,}/g) ?? [];
      expect(
        addresses.every((address) => address.endsWith('@example.com')),
        name,
      ).toBe(true);
    }
  });
});
