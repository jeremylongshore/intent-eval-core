/**
 * Reader-schema tests for gate-result/v1 (DR-064 rule (a), FORWARD; issue #142).
 *
 * The writer schema stays closed-world so producers cannot emit fields their
 * kernel version does not define. The reader schema must accept a row carrying
 * a field added by a later minor revision, drop that field from its parsed
 * output, and otherwise enforce every known field and cross-field invariant
 * exactly as the writer does.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, it, expect } from 'vitest';
import { GateResultV1ReaderSchema, GateResultV1Schema } from './gate-result-v1.js';
import {
  EvidenceBundlePayloadReaderSchema,
  EvidenceStatementReaderSchema,
  EvidenceStatementSchema,
  IN_TOTO_STATEMENT_V1_TYPE,
} from './evidence-statement.js';
import { GATE_RESULT_V1_URI } from './gate-result-v1.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '../../../tests/fixtures/v1');

function loadJson(name: string): Record<string, unknown> {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, name), 'utf-8')) as Record<string, unknown>;
}

const HEX = 'b'.repeat(64);

function validPredicate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    gate_id: 'iec:ci:coverage',
    gate_name: 'coverage',
    gate_version: '1.0.0',
    gate_decision: 'pass',
    gate_reasons: [],
    coverage: { dimensions_evaluated: ['lines'], dimensions_skipped: ['branches'] },
    policy_ref: `sha256:${'a'.repeat(64)}:tests/TESTING.md`,
    policy_hash: `sha256:${'a'.repeat(64)}`,
    input_hash: `sha256:${HEX}`,
    evaluated_at: '2026-06-07T00:00:00.000Z',
    runner: 'audit-harness@1.0.0',
    commit_sha: 'a'.repeat(40),
    ...overrides,
  };
}

function statement(predicate: Record<string, unknown>): Record<string, unknown> {
  return {
    _type: IN_TOTO_STATEMENT_V1_TYPE,
    subject: [{ name: 'iec:ci:coverage', digest: { sha256: HEX } }],
    predicateType: GATE_RESULT_V1_URI,
    predicate,
  };
}

/** A field a later minor revision might add (illustrative only; reserves no name). */
const FUTURE_FIELD = { future_minor_field: { trials: 5, lower: 0.7 } };

describe('gate-result/v1 reader: forward compatibility', () => {
  it('the writer rejects a row with an unknown top-level field', () => {
    const r = GateResultV1Schema.safeParse(validPredicate(FUTURE_FIELD));
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.code).toBe('unrecognized_keys');
  });

  it('the reader accepts the same row and drops the unknown field', () => {
    const r = GateResultV1ReaderSchema.safeParse(validPredicate(FUTURE_FIELD));
    expect(r.success).toBe(true);
    expect(r.data).not.toHaveProperty('future_minor_field');
    expect(r.data).toEqual(GateResultV1Schema.parse(validPredicate()));
  });

  it('the reader drops unknown fields inside coverage and coverage_detail entries', () => {
    const row = validPredicate({
      coverage: {
        dimensions_evaluated: ['lines'],
        dimensions_skipped: ['branches'],
        dimensions_deferred: ['mutation'],
      },
      coverage_detail: [{ id: 'lines', status: 'evaluated', observed: 0.9, confidence: 0.95 }],
    });
    const r = GateResultV1ReaderSchema.safeParse(row);
    expect(r.success).toBe(true);
    expect(r.data?.coverage).toEqual({
      dimensions_evaluated: ['lines'],
      dimensions_skipped: ['branches'],
    });
    expect(r.data?.coverage_detail).toEqual([{ id: 'lines', status: 'evaluated', observed: 0.9 }]);
  });

  it('the reader does not modify its input', () => {
    const row = validPredicate(FUTURE_FIELD);
    const before = structuredClone(row);
    GateResultV1ReaderSchema.parse(row);
    expect(row).toEqual(before);
  });

  it.each(['gate-result.valid.json', 'gate-result.advisory.valid.json'])(
    'the reader and writer agree on the valid fixture %s',
    (name) => {
      const row = loadJson(name);
      expect(GateResultV1ReaderSchema.parse(row)).toEqual(GateResultV1Schema.parse(row));
    },
  );
});

describe('gate-result/v1 reader: known fields stay fully enforced', () => {
  it.each([
    'gate-result.invalid-bad-decision.json',
    'gate-result.invalid-bad-hash-format.json',
    'gate-result.invalid-missing-gate_name.json',
  ])('rejects the invalid fixture %s', (name) => {
    expect(GateResultV1ReaderSchema.safeParse(loadJson(name)).success).toBe(false);
  });

  it('rejects advisory without advisory_severity, even with an unknown field present', () => {
    const r = GateResultV1ReaderSchema.safeParse(
      validPredicate({ ...FUTURE_FIELD, gate_decision: 'advisory', gate_reasons: ['x'] }),
    );
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('advisory_severity');
  });

  it.each(['fail', 'advisory', 'error'])('rejects %s with empty gate_reasons', (decision) => {
    const r = GateResultV1ReaderSchema.safeParse(
      validPredicate({ gate_decision: decision, advisory_severity: 'warn' }),
    );
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('gate_reasons');
  });

  it('rejects a coverage_detail entry naming a dimension not in coverage', () => {
    const r = GateResultV1ReaderSchema.safeParse(
      validPredicate({ coverage_detail: [{ id: 'nope', status: 'evaluated' }] }),
    );
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('coverage_detail.0.id');
  });

  it('rejects a known optional field with the wrong type', () => {
    const r = GateResultV1ReaderSchema.safeParse(validPredicate({ replay_fidelity_level: 'RF-9' }));
    expect(r.success).toBe(false);
  });
});

describe('EvidenceStatement reader', () => {
  it('accepts a statement whose predicate carries an unknown field; the writer rejects it', () => {
    const row = statement(validPredicate(FUTURE_FIELD));
    expect(EvidenceStatementSchema.safeParse(row).success).toBe(false);
    const r = EvidenceStatementReaderSchema.safeParse(row);
    expect(r.success).toBe(true);
    expect(r.data?.predicate).not.toHaveProperty('future_minor_field');
  });

  it('still rejects an unknown key on the in-toto envelope', () => {
    const row = { ...statement(validPredicate()), surprise: true };
    expect(EvidenceStatementReaderSchema.safeParse(row).success).toBe(false);
  });

  it('still enforces I1 (subject name equals gate_id)', () => {
    const row = statement(validPredicate({ gate_id: 'iec:ci:other' }));
    const r = EvidenceStatementReaderSchema.safeParse(row);
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('subject.0.name');
  });

  it('still enforces I2 (subject digest equals input_hash)', () => {
    const row = statement(validPredicate({ input_hash: `sha256:${'c'.repeat(64)}` }));
    const r = EvidenceStatementReaderSchema.safeParse(row);
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => i.path.join('.'))).toContain('subject.0.digest.sha256');
  });

  it('reads a mixed payload of rows with and without later fields (DR-064 rule (c))', () => {
    const payload = [statement(validPredicate()), statement(validPredicate(FUTURE_FIELD))];
    const r = EvidenceBundlePayloadReaderSchema.safeParse(payload);
    expect(r.success).toBe(true);
    expect(r.data?.[0]).toEqual(r.data?.[1]);
  });
});
