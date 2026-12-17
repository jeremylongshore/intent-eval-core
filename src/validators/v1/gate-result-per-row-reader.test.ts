/**
 * Per-row reader tests (RFC 017 § 8 rules 2 to 4, deploy step 2).
 *
 * readGateResultV1Row keeps a row whose closed member holds an unknown value
 * and marks it not valid; readEvidenceBundlePayload reads each statement on its
 * own, so one bad row or a statement of another predicate type never rejects
 * the payload.
 */

import { describe, it, expect } from 'vitest';
import {
  GATE_RESULT_V1_URI,
  GateResultV1ReaderSchema,
  readGateResultV1Row,
} from './gate-result-v1.js';
import {
  EvidenceBundlePayloadReaderSchema,
  IN_TOTO_STATEMENT_V1_TYPE,
  readEvidenceBundlePayload,
} from './evidence-statement.js';

const HEX = 'b'.repeat(64);

function predicate(overrides: Record<string, unknown> = {}): Record<string, unknown> {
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

function statement(
  body: unknown,
  predicateType: string = GATE_RESULT_V1_URI,
): Record<string, unknown> {
  return {
    _type: IN_TOTO_STATEMENT_V1_TYPE,
    subject: [{ name: 'iec:ci:coverage', digest: { sha256: HEX } }],
    predicateType,
    predicate: body,
  };
}

describe('readGateResultV1Row', () => {
  it('reads a well-formed row as valid, exactly as the reader schema parses it', () => {
    const row = predicate({ future_member: { x: 1 } });
    const r = readGateResultV1Row(row);
    expect(r.status).toBe('valid');
    expect(r.findings).toEqual([]);
    expect(r.row).toEqual(GateResultV1ReaderSchema.parse(row));
    expect(r.row).not.toHaveProperty('future_member');
  });

  it.each([
    ['gate_decision', { gate_decision: 'pass_with_conditions' }, ['gate_decision']],
    [
      'advisory_severity',
      { gate_decision: 'advisory', gate_reasons: ['x'], advisory_severity: 'critical' },
      ['advisory_severity'],
    ],
    ['replay_fidelity_level', { replay_fidelity_level: 'RF-9' }, ['replay_fidelity_level']],
    [
      'coverage_detail status',
      { coverage_detail: [{ id: 'lines', status: 'sampled' }] },
      ['coverage_detail', 0, 'status'],
    ],
  ])('keeps a row with an unknown %s and marks it not valid', (_name, overrides, path) => {
    const r = readGateResultV1Row(predicate(overrides));
    expect(r.status).toBe('not_valid');
    expect(r.row).toBeUndefined();
    expect(r.findings).toEqual([expect.objectContaining({ rule: 'UNKNOWN_VALUE', path })]);
    // The released reader schema treats the same row as a parse failure.
    expect(GateResultV1ReaderSchema.safeParse(predicate(overrides)).success).toBe(false);
  });

  it('reports every unknown value, not only the first', () => {
    const r = readGateResultV1Row(
      predicate({ gate_decision: 'later', replay_fidelity_level: 'RF-9' }),
    );
    expect(r.findings.map((f) => f.path[0])).toEqual(['gate_decision', 'replay_fidelity_level']);
  });

  it('marks a row with a missing required member malformed', () => {
    const { runner: _omit, ...row } = predicate();
    const r = readGateResultV1Row(row);
    expect(r.status).toBe('malformed');
    expect(r.findings[0]).toEqual(expect.objectContaining({ rule: 'MALFORMED', path: ['runner'] }));
  });

  it('marks a row that breaks a cross-field invariant malformed', () => {
    const r = readGateResultV1Row(predicate({ gate_decision: 'fail', gate_reasons: [] }));
    expect(r.status).toBe('malformed');
    expect(r.findings[0]?.path).toEqual(['gate_reasons']);
  });

  it('marks a non-object malformed without throwing', () => {
    expect(readGateResultV1Row(null).status).toBe('malformed');
    expect(readGateResultV1Row('row').status).toBe('malformed');
  });
});

describe('readEvidenceBundlePayload', () => {
  const valid = statement(predicate());
  const unknownValue = statement(predicate({ gate_decision: 'pass_with_conditions' }));
  const otherPredicate = statement(
    { anything: true },
    'https://evals.intentsolutions.io/case-ledger/v1',
  );
  const badEnvelope = { ...statement(predicate()), surprise: true };
  const brokenInvariant = statement(predicate({ gate_id: 'iec:ci:other' }));

  it('reads each statement on its own and never rejects the payload for one row', () => {
    const payload = [valid, unknownValue, otherPredicate, badEnvelope, brokenInvariant];
    // The released payload reader schema fails the whole payload.
    expect(EvidenceBundlePayloadReaderSchema.safeParse(payload).success).toBe(false);
    const r = readEvidenceBundlePayload(payload);
    expect(r.status).toBe('read');
    expect(r.rows.map((row) => [row.index, row.status])).toEqual([
      [0, 'valid'],
      [1, 'not_valid'],
      [2, 'other_predicate'],
      [3, 'malformed'],
      [4, 'malformed'],
    ]);
  });

  it('returns the parsed statement only for a valid row', () => {
    const [row] = readEvidenceBundlePayload([valid]).rows;
    expect(row?.statement?.predicate.gate_id).toBe('iec:ci:coverage');
    expect(readEvidenceBundlePayload([unknownValue]).rows[0]?.statement).toBeUndefined();
  });

  it('prefixes row findings with the predicate path', () => {
    const [row] = readEvidenceBundlePayload([unknownValue]).rows;
    expect(row?.findings[0]).toEqual(
      expect.objectContaining({ rule: 'UNKNOWN_VALUE', path: ['predicate', 'gate_decision'] }),
    );
  });

  it('names the predicate type of a statement it does not interpret', () => {
    const [row] = readEvidenceBundlePayload([otherPredicate]).rows;
    expect(row?.predicate_type).toBe('https://evals.intentsolutions.io/case-ledger/v1');
    expect(row?.findings).toEqual([]);
  });

  it('reports invariant I1 on a gate-result row as malformed with its path', () => {
    const [row] = readEvidenceBundlePayload([brokenInvariant]).rows;
    expect(row?.findings.map((f) => f.path.join('.'))).toContain('subject.0.name');
    expect(row?.predicate_type).toBe(GATE_RESULT_V1_URI);
  });

  it('marks a payload that is not an array malformed', () => {
    expect(readEvidenceBundlePayload({ rows: [] })).toEqual({ status: 'malformed', rows: [] });
  });

  it('reads an empty payload as read with no rows', () => {
    expect(readEvidenceBundlePayload([])).toEqual({ status: 'read', rows: [] });
  });
});
