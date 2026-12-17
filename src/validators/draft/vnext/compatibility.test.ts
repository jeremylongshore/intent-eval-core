/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Compatibility of the draft with evidence that already exists.
 *
 *   1. Every `gate-result/v1` row committed in this repository validates under
 *      the v1 writer schema, the v1 reader schema and the canonical JSON Schema
 *      exactly as recorded below. The draft work changes none of the three.
 *   2. A v1 row that carries the draft `measurement` member is accepted by the
 *      v1 READER schema with the unknown member dropped, and rejected by the v1
 *      WRITER schema.
 *   3. What the v1 reader schemas do today with a value they do not know. This
 *      part characterizes released behaviour. It changes nothing; the gaps it
 *      records are reported in Core RFC 017 section 12.
 */

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Module from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';
import { describe, expect, it } from 'vitest';
import {
  EvidenceBundlePayloadReaderSchema,
  EvidenceStatementReaderSchema,
  EvidenceStatementSchema,
  IN_TOTO_STATEMENT_V1_TYPE,
} from '../../v1/evidence-statement.js';
import {
  GATE_RESULT_V1_URI,
  GateResultV1ReaderSchema,
  GateResultV1Schema,
} from '../../v1/gate-result-v1.js';
import { DRAFT_PREDICATE_TYPES, readDraftGateResultRow } from './index.js';

type Json = Record<string, unknown>;
type Validate = (data: unknown) => boolean;
interface AjvInstance {
  addSchema(schema: object): void;
  compile(schema: object): Validate;
}

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const readJson = (path: string) => JSON.parse(readFileSync(join(REPO_ROOT, path), 'utf-8')) as Json;

const Ajv2020 = (Ajv2020Module as unknown as { default: new (opts: object) => AjvInstance })
  .default;
const addFormats = (addFormatsModule as unknown as { default: (ajv: AjvInstance) => void }).default;
const ajv = new Ajv2020({ strict: true, strictRequired: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(readJson('schemas/v1/_common.schema.json'));
const canonicalSchema = ajv.compile(readJson('schemas/v1/gate-result.schema.json'));

const canonicalVector = readJson('scripts/canonical-payload.fixture.json')['row'] as {
  gateResult: Json;
  gateResults: Json[];
};

/** Every `gate-result/v1` row committed in this repository, with its recorded outcome. */
const COMMITTED_ROWS: { name: string; row: Json; accepted: boolean }[] = [
  {
    name: 'tests/fixtures/v1/gate-result.valid.json',
    row: readJson('tests/fixtures/v1/gate-result.valid.json'),
    accepted: true,
  },
  {
    name: 'tests/fixtures/v1/gate-result.advisory.valid.json',
    row: readJson('tests/fixtures/v1/gate-result.advisory.valid.json'),
    accepted: true,
  },
  {
    name: 'tests/fixtures/v1/gate-result.invalid-missing-gate_name.json',
    row: readJson('tests/fixtures/v1/gate-result.invalid-missing-gate_name.json'),
    accepted: false,
  },
  {
    name: 'tests/fixtures/v1/gate-result.invalid-bad-decision.json',
    row: readJson('tests/fixtures/v1/gate-result.invalid-bad-decision.json'),
    accepted: false,
  },
  {
    name: 'tests/fixtures/v1/gate-result.invalid-bad-hash-format.json',
    row: readJson('tests/fixtures/v1/gate-result.invalid-bad-hash-format.json'),
    accepted: false,
  },
  {
    name: 'scripts/canonical-payload.fixture.json row.gateResult',
    row: canonicalVector.gateResult,
    accepted: true,
  },
  ...canonicalVector.gateResults.map((row, index) => ({
    name: `scripts/canonical-payload.fixture.json row.gateResults[${index}]`,
    row,
    accepted: true,
  })),
];

/** A synthetic draft `measurement` member: one cell, 18 of 20, threshold 0.6. */
const MEASUREMENT: Json = (
  readJson('schemas/draft/vnext/conformance/measurement-write.vectors.json')['vectors'] as {
    id: string;
    input: Json;
  }[]
).find((vector) => vector.id === 'MW-P01')?.input['measurement'] as Json;

function statement(predicate: Json): Json {
  const digest = (predicate['input_hash'] as string).replace('sha256:', '');
  return {
    _type: IN_TOTO_STATEMENT_V1_TYPE,
    subject: [{ name: predicate['gate_id'], digest: { sha256: digest } }],
    predicateType: GATE_RESULT_V1_URI,
    predicate,
  };
}

describe('existing gate-result/v1 rows validate exactly as before', () => {
  it('covers every committed row', () => {
    expect(COMMITTED_ROWS.length).toBe(6 + canonicalVector.gateResults.length);
    expect(COMMITTED_ROWS.filter((entry) => entry.accepted).length).toBeGreaterThanOrEqual(3);
  });

  it.each(COMMITTED_ROWS)('$name: writer, reader and canonical schema agree', (entry) => {
    expect(GateResultV1Schema.safeParse(entry.row).success).toBe(entry.accepted);
    expect(GateResultV1ReaderSchema.safeParse(entry.row).success).toBe(entry.accepted);
    expect(canonicalSchema(entry.row)).toBe(entry.accepted);
  });

  it.each(COMMITTED_ROWS.filter((entry) => entry.accepted))(
    '$name: both schemas return the row unchanged, and no row carries the draft member',
    (entry) => {
      expect(GateResultV1Schema.parse(entry.row)).toEqual(entry.row);
      expect(GateResultV1ReaderSchema.parse(entry.row)).toEqual(entry.row);
      expect(Object.keys(entry.row)).not.toContain('measurement');
    },
  );

  it.each(COMMITTED_ROWS)('$name: the draft reader agrees with the v1 reader', (entry) => {
    const result = readDraftGateResultRow(entry.row, {
      serialized_bytes: Buffer.byteLength(JSON.stringify(entry.row)),
      signer: 'other',
      expected_input_hash:
        typeof entry.row['input_hash'] === 'string' ? entry.row['input_hash'] : null,
    });
    expect(result.status).toBe(entry.accepted ? 'valid' : 'not_valid');
    expect(result.measurement).toBe(entry.accepted ? 'absent' : 'not_read');
    expect(result.self_consistent_pass).toBe(
      entry.accepted && entry.row['gate_decision'] === 'pass',
    );
  });
});

describe('a v1 row that carries the draft measurement member', () => {
  const accepted = COMMITTED_ROWS.filter((entry) => entry.accepted);

  it('the draft member used here is a valid one', () => {
    expect(MEASUREMENT).toBeDefined();
    expect(Object.keys(MEASUREMENT).sort()).toEqual([
      'cells',
      'methods',
      'pins',
      'provenance_class',
      'run_completeness',
    ]);
  });

  it.each(accepted)('$name: the v1 READER accepts it and drops the unknown member', (entry) => {
    const result = GateResultV1ReaderSchema.safeParse({ ...entry.row, measurement: MEASUREMENT });
    expect(result.success).toBe(true);
    expect(result.data).toEqual(entry.row);
    expect(Object.keys(result.data ?? {})).not.toContain('measurement');
  });

  it.each(accepted)('$name: the v1 WRITER rejects it as an unrecognized key', (entry) => {
    const result = GateResultV1Schema.safeParse({ ...entry.row, measurement: MEASUREMENT });
    expect(result.success).toBe(false);
    expect(result.error?.issues).toHaveLength(1);
    expect(result.error?.issues[0]).toMatchObject({
      code: 'unrecognized_keys',
      keys: ['measurement'],
    });
  });

  it.each(accepted)('$name: the canonical JSON Schema rejects it (closed object)', (entry) => {
    expect(canonicalSchema({ ...entry.row, measurement: MEASUREMENT })).toBe(false);
  });

  it('the statement reader and the payload reader accept it and drop the member', () => {
    const first = accepted[0];
    if (first === undefined) throw new Error('no accepted row');
    const row = first.row;
    const carrying = statement({ ...row, measurement: MEASUREMENT });
    expect(EvidenceStatementSchema.safeParse(carrying).success).toBe(false);
    const read = EvidenceStatementReaderSchema.safeParse(carrying);
    expect(read.success).toBe(true);
    expect(read.data?.predicate).toEqual(row);
    // A payload may mix rows with and without the member.
    const payload = EvidenceBundlePayloadReaderSchema.safeParse([statement(row), carrying]);
    expect(payload.success).toBe(true);
    expect(payload.data?.map((item) => item.predicate)).toEqual([row, row]);
  });
});

describe('what the v1 reader schemas do today with a value they do not know (characterization)', () => {
  const firstCommitted = COMMITTED_ROWS[0];
  if (firstCommitted === undefined) throw new Error('no committed row');
  const row = firstCommitted.row;

  it('an unknown value in a known closed member fails the row: never a pass, never ignored', () => {
    for (const [member, value] of [
      ['gate_decision', 'waived'],
      ['advisory_severity', 'critical'],
      ['replay_fidelity_level', 'RF-9'],
    ] as const) {
      const result = GateResultV1ReaderSchema.safeParse({ ...row, [member]: value });
      expect(result.success, member).toBe(false);
      expect(result.error?.issues[0]?.path, member).toEqual([member]);
    }
  });

  it('GAP: one such row fails the whole payload, so the other rows are lost with it', () => {
    const good = statement(row);
    const unknown = statement({ ...row, gate_decision: 'waived' });
    expect(EvidenceBundlePayloadReaderSchema.safeParse([good]).success).toBe(true);
    expect(EvidenceBundlePayloadReaderSchema.safeParse([good, unknown]).success).toBe(false);
  });

  it('GAP: a statement of any other predicate type fails the statement reader', () => {
    const ledger = { ...statement(row), predicateType: DRAFT_PREDICATE_TYPES.CASE_LEDGER_V1 };
    expect(EvidenceStatementReaderSchema.safeParse(ledger).success).toBe(false);
    expect(EvidenceBundlePayloadReaderSchema.safeParse([statement(row), ledger]).success).toBe(
      false,
    );
  });

  it('GAP: the v1 reader cannot see inside measurement, so it honours a pass above a not-pass cell', () => {
    const vectors = readJson('schemas/draft/vnext/conformance/measurement-read.vectors.json')[
      'vectors'
    ] as { id: string; input: Json; context: Json }[];
    const above = vectors.find((vector) => vector.id === 'MR-N09');
    const unknownCode = vectors.find((vector) => vector.id === 'MR-N05');
    for (const vector of [above, unknownCode]) {
      const v1 = GateResultV1ReaderSchema.safeParse(vector?.input);
      // The released reader drops the member whole and keeps gate_decision: pass.
      expect(v1.success).toBe(true);
      expect(v1.data?.gate_decision).toBe('pass');
      // The draft reader, given the same row, does not count it as a pass.
      const draft = readDraftGateResultRow(vector?.input, {
        serialized_bytes: 2000,
        signer: 'first_party_runner',
        expected_input_hash: null,
      });
      expect(draft.status).toBe('not_valid');
      expect(draft.self_consistent_pass).toBe(false);
    }
  });
});
