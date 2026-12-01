/**
 * Zod validator tests — positive + negative fixtures.
 *
 * Validates the same golden fixtures used by the ajv-based schema tests
 * (src/__tests__/schemas.test.ts) to prove:
 *   - Hand-authored Zod validators agree with JSON Schema validators on
 *     EVERY positive fixture
 *   - Zod rejects the same negative fixtures the schemas reject
 *   - Branded primitives are applied (Sha256, Uuidv7, etc. parsing)
 *   - The conditional `advisory_severity` rule fires
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  CostRecordSchema,
  DashboardRenderV1Schema,
  EvalRunSchema,
  EvalSpecSchema,
  EvidenceBundleSchema,
  FailureTaxonomySchema,
  GateResultV1Schema,
  JudgeDecisionSchema,
  MatcherMapSchema,
  RegressionPackSchema,
  RetractionV1Schema,
  RolloutGateSchema,
  RuntimeReceiptSchema,
  SessionTraceSchema,
  SkillRefinerPassV1Schema,
  SkillSnapshotSchema,
  SkillVersionSchema,
  ToolInvocationSchema,
  UsageEventSchema,
} from './index.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES_DIR = join(__dirname, '../../../tests/fixtures/v1');

function loadJson(name: string): unknown {
  return JSON.parse(readFileSync(join(FIXTURES_DIR, name), 'utf-8')) as unknown;
}

describe('Zod validators — positive fixtures parse cleanly', () => {
  it('EvalSpec', () => {
    expect(() => EvalSpecSchema.parse(loadJson('eval-spec.valid.json'))).not.toThrow();
  });
  it('EvalRun', () => {
    expect(() => EvalRunSchema.parse(loadJson('eval-run.valid.json'))).not.toThrow();
  });
  it('MatcherMap', () => {
    expect(() => MatcherMapSchema.parse(loadJson('matcher-map.valid.json'))).not.toThrow();
  });
  it('EvidenceBundle', () => {
    expect(() => EvidenceBundleSchema.parse(loadJson('evidence-bundle.valid.json'))).not.toThrow();
  });
  it('JudgeDecision', () => {
    expect(() => JudgeDecisionSchema.parse(loadJson('judge-decision.valid.json'))).not.toThrow();
  });
  it('RuntimeReceipt', () => {
    expect(() => RuntimeReceiptSchema.parse(loadJson('runtime-receipt.valid.json'))).not.toThrow();
  });
  it('RegressionPack', () => {
    expect(() => RegressionPackSchema.parse(loadJson('regression-pack.valid.json'))).not.toThrow();
  });
  it('RolloutGate', () => {
    expect(() => RolloutGateSchema.parse(loadJson('rollout-gate.valid.json'))).not.toThrow();
  });
  it('SkillSnapshot', () => {
    expect(() => SkillSnapshotSchema.parse(loadJson('skill-snapshot.valid.json'))).not.toThrow();
  });
  it('SkillVersion (full lineage record)', () => {
    expect(() => SkillVersionSchema.parse(loadJson('skill-version.valid.json'))).not.toThrow();
  });
  it('SkillVersion (root version, parent_version_id: null)', () => {
    expect(() => SkillVersionSchema.parse(loadJson('skill-version.root.valid.json'))).not.toThrow();
  });
  it('SkillVersion (revert, DR-085 D5: non-null parent + parent_content_hash)', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.revert.valid.json')),
    ).not.toThrow();
  });
  it('SkillVersion (restore, DR-085 D5: non-null parent + parent_content_hash)', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.restore.valid.json')),
    ).not.toThrow();
  });
  it('SessionTrace', () => {
    expect(() => SessionTraceSchema.parse(loadJson('session-trace.valid.json'))).not.toThrow();
  });
  it('ToolInvocation', () => {
    expect(() => ToolInvocationSchema.parse(loadJson('tool-invocation.valid.json'))).not.toThrow();
  });
  it('CostRecord', () => {
    expect(() => CostRecordSchema.parse(loadJson('cost-record.valid.json'))).not.toThrow();
  });
  it('UsageEvent (metered eval_run row + verified source + cost_record_ref seam)', () => {
    expect(() => UsageEventSchema.parse(loadJson('usage-event.valid.json'))).not.toThrow();
  });
  it('UsageEvent (api_call — the ONLY meter exempt from the verified-source binding)', () => {
    expect(() => UsageEventSchema.parse(loadJson('usage-event.api-call.valid.json'))).not.toThrow();
  });
  it('UsageEvent (a present tenant_id is an attested claim; round-trips)', () => {
    expect(() => UsageEventSchema.parse(loadJson('usage-event.tenant.valid.json'))).not.toThrow();
  });
  it('FailureTaxonomy', () => {
    expect(() =>
      FailureTaxonomySchema.parse(loadJson('failure-taxonomy.valid.json')),
    ).not.toThrow();
  });
  it('gate-result/v1 (minimal required-only)', () => {
    expect(() => GateResultV1Schema.parse(loadJson('gate-result.valid.json'))).not.toThrow();
  });
  it('gate-result/v1 (advisory + full optional fields)', () => {
    expect(() =>
      GateResultV1Schema.parse(loadJson('gate-result.advisory.valid.json')),
    ).not.toThrow();
  });
});

describe('Zod validators — negative fixtures REJECT', () => {
  it('rejects an empty RuntimeReceipt worker identity', () => {
    const receipt = RuntimeReceiptSchema.parse(loadJson('runtime-receipt.valid.json'));
    const result = RuntimeReceiptSchema.safeParse({ ...receipt, worker_identity: '' });
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([['worker_identity']]);
  });

  it('accepts zero RuntimeReceipt network egress bytes and rejects negative usage', () => {
    const receipt = RuntimeReceiptSchema.parse(loadJson('runtime-receipt.valid.json'));
    const withEgress = (bytes: number) => ({
      ...receipt,
      actual_resource_usage: { ...receipt.actual_resource_usage, network_egress_bytes: bytes },
    });
    expect(RuntimeReceiptSchema.safeParse(withEgress(0)).success).toBe(true);
    const result = RuntimeReceiptSchema.safeParse(withEgress(-1));
    expect(result.error?.issues.map((issue) => issue.path)).toEqual([
      ['actual_resource_usage', 'network_egress_bytes'],
    ]);
  });

  it('gate-result missing gate_name → REJECT', () => {
    const result = GateResultV1Schema.safeParse(
      loadJson('gate-result.invalid-missing-gate_name.json'),
    );
    expect(result.success).toBe(false);
  });

  it('gate-result with gate_decision=ship → REJECT (ship is RolloutGate, not gate-result)', () => {
    const result = GateResultV1Schema.safeParse(loadJson('gate-result.invalid-bad-decision.json'));
    expect(result.success).toBe(false);
  });

  it('gate-result with md5 hash prefix → REJECT (only sha256: accepted)', () => {
    const result = GateResultV1Schema.safeParse(
      loadJson('gate-result.invalid-bad-hash-format.json'),
    );
    expect(result.success).toBe(false);
  });

  it('eval-spec with aggregation_rule=plurality → REJECT (not in closed enum)', () => {
    const result = EvalSpecSchema.safeParse(loadJson('eval-spec.invalid-bad-aggregation.json'));
    expect(result.success).toBe(false);
  });

  it('skill-version with version_kind out of the closed enum → REJECT (DR-028 T1, widening is /v2)', () => {
    const result = SkillVersionSchema.safeParse(
      loadJson('skill-version.invalid-bad-version-kind.json'),
    );
    expect(result.success).toBe(false);
  });

  it('DR-085 D3: skill-version with a sha256:-PREFIXED source_snapshot_hash → REJECT (entity hashes are BARE, aligned to combined_sha)', () => {
    const fix = loadJson('skill-version.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({
      ...fix,
      source_snapshot_hash: 'sha256:' + '7'.repeat(64),
    });
    expect(result.success).toBe(false);
  });

  it('skill-version with an unknown extra field → REJECT (.strict())', () => {
    // `status` is now a KNOWN field (AT-DECR 011 signing state machine); use a
    // genuinely-unknown key to prove the closed-world posture still holds.
    const fix = loadJson('skill-version.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...fix, not_a_real_field: true });
    expect(result.success).toBe(false);
  });

  it('DR-085 D3: a prefixed (sha256:) content_hash → REJECT (entity hashes are BARE, aligned to combined_sha)', () => {
    const fix = loadJson('skill-version.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({
      ...fix,
      content_hash: 'sha256:' + '1'.repeat(64),
    });
    expect(result.success).toBe(false);
  });

  it('DR-085 D3: a ROOT (null parent_version_id) with non-null parent_content_hash → REJECT', () => {
    const root = loadJson('skill-version.root.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...root, parent_content_hash: '6'.repeat(64) });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('parent_content_hash');
    }
  });

  it('DR-085 D3: a NON-root (uuid parent) with parent_content_hash: null → REJECT', () => {
    const child = loadJson('skill-version.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...child, parent_content_hash: null });
    expect(result.success).toBe(false);
  });

  it('DR-085 D5: version_kind=revert with parent_version_id: null → REJECT (must point at a prior version)', () => {
    const root = loadJson('skill-version.root.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...root, version_kind: 'revert' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('parent_version_id');
    }
  });

  it('DR-085 D5: version_kind=restore with parent_version_id: null → REJECT', () => {
    const root = loadJson('skill-version.root.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...root, version_kind: 'restore' });
    expect(result.success).toBe(false);
  });

  it('DR-085 D5: tenant_id is optional-NOT-nullable on SkillVersion (explicit null → REJECT)', () => {
    const child = loadJson('skill-version.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...child, tenant_id: null });
    expect(result.success).toBe(false);
  });

  // ── AT-DECR 011 signing state machine (additive, staging-first) ──
  it('AT-DECR 011: a legacy SkillVersion with NO signing fields validates (staging-first default)', () => {
    // The additive proof: the pre-existing valid fixture (no status/signing_mode)
    // stays valid — adding the six fields broke nothing.
    expect(() => SkillVersionSchema.parse(loadJson('skill-version.valid.json'))).not.toThrow();
  });
  it('AT-DECR 011: sigstore_staging row validates (staging default)', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.signing-staging.valid.json')),
    ).not.toThrow();
  });
  it('AT-DECR 011: pending_production row (retry_after + retry_count) validates', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.signing-pending-production.valid.json')),
    ).not.toThrow();
  });
  it('AT-DECR 011: active + rekor_production + rekor_log_index row validates', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.signing-active.valid.json')),
    ).not.toThrow();
  });
  it('AT-DECR 011: signing_failed row (downgrade_reason, retry_count=5) validates', () => {
    expect(() =>
      SkillVersionSchema.parse(loadJson('skill-version.signing-failed.valid.json')),
    ).not.toThrow();
  });
  it('AT-DECR 011 § D3 (direction B): rekor_log_index without active+production → REJECT (forged provenance)', () => {
    const result = SkillVersionSchema.safeParse(
      loadJson('skill-version.invalid-rekor-index-without-active-production.json'),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('rekor_log_index');
    }
  });
  it('AT-DECR 011 § D3 (direction A): active+production WITHOUT rekor_log_index → REJECT (unverifiable claim)', () => {
    const result = SkillVersionSchema.safeParse(
      loadJson('skill-version.invalid-active-production-without-rekor-index.json'),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('rekor_log_index');
    }
  });
  it('AT-DECR 011 § D3: a rekor index on an active but sigstore_staging row → REJECT (production-mode required)', () => {
    const active = loadJson('skill-version.signing-active.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...active, signing_mode: 'sigstore_staging' });
    expect(result.success).toBe(false);
  });
  it('AT-DECR 011: status out of the closed enum → REJECT (widening is /v2)', () => {
    const staging = loadJson('skill-version.signing-staging.valid.json') as Record<string, unknown>;
    const result = SkillVersionSchema.safeParse({ ...staging, status: 'archived_forever' });
    expect(result.success).toBe(false);
  });
  it('AT-DECR 011: status is optional-NOT-nullable (explicit null → REJECT)', () => {
    const staging = loadJson('skill-version.signing-staging.valid.json') as Record<string, unknown>;
    const { status: _drop, ...rest } = staging;
    const result = SkillVersionSchema.safeParse({ ...rest, status: null });
    expect(result.success).toBe(false);
  });

  it('DR-103 D1 B1.2: a metered UsageEvent with source_verified=false → REJECT (anti-gaming, on source_verified path)', () => {
    const result = UsageEventSchema.safeParse(
      loadJson('usage-event.invalid-metered-unverified.json'),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('source_verified');
    }
  });

  it('DR-103 D1 B1.2: a metered UsageEvent with a null source → REJECT (anti-gaming, on both source paths)', () => {
    const result = UsageEventSchema.safeParse(
      loadJson('usage-event.invalid-metered-null-source.json'),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths).toContain('source_entity_type');
      expect(paths).toContain('source_entity_id');
    }
  });

  it('UsageEvent with meter out of the closed enum (dashboard_render) → REJECT (a predicate body, not a meter)', () => {
    const result = UsageEventSchema.safeParse(loadJson('usage-event.invalid-bad-meter.json'));
    expect(result.success).toBe(false);
  });

  it('DR-103 D2: UsageEvent tenant_id is optional-NOT-nullable (explicit null → REJECT, byte-identical to precedent)', () => {
    const fix = loadJson('usage-event.valid.json') as Record<string, unknown>;
    const result = UsageEventSchema.safeParse({ ...fix, tenant_id: null });
    expect(result.success).toBe(false);
  });

  it('UsageEvent with an unknown extra field → REJECT (.strict(); no rolled-total field exists by construction, C3)', () => {
    const fix = loadJson('usage-event.valid.json') as Record<string, unknown>;
    const result = UsageEventSchema.safeParse({ ...fix, rolled_total: 4003 });
    expect(result.success).toBe(false);
  });

  it('DR-103 epic Rule 1: UsageEvent quantity rejects a fractional utility weight (count, not a score)', () => {
    const fix = loadJson('usage-event.valid.json') as Record<string, unknown>;
    const result = UsageEventSchema.safeParse({ ...fix, quantity: 0.95 });
    expect(result.success).toBe(false);
  });
});

describe('Zod validators — branded primitive parsing', () => {
  it('Uuidv7 brand applied to parsed EvalSpec.id', () => {
    const parsed = EvalSpecSchema.parse(loadJson('eval-spec.valid.json'));
    // The brand is compile-time-only — at runtime it's a plain string.
    // Just confirm the value passed through unchanged.
    expect(typeof parsed.id).toBe('string');
    expect(parsed.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}/);
  });

  it('Sha256Prefixed brand applied to parsed gate-result.policy_hash', () => {
    const parsed = GateResultV1Schema.parse(loadJson('gate-result.valid.json'));
    expect(parsed.policy_hash).toMatch(/^sha256:[a-f0-9]{64}$/);
  });

  it('SubjectName brand applied to parsed gate-result.gate_id', () => {
    const parsed = GateResultV1Schema.parse(loadJson('gate-result.valid.json'));
    expect(parsed.gate_id).toMatch(/:(client|server|ci|sandbox|local):/);
  });

  it('MicroUsd brand applied to parsed CostRecord.external_api_cost_micro_usd', () => {
    const parsed = CostRecordSchema.parse(loadJson('cost-record.valid.json'));
    expect(typeof parsed.external_api_cost_micro_usd).toBe('number');
    expect(parsed.external_api_cost_micro_usd).toBeGreaterThanOrEqual(0);
  });
});

describe('Zod validators — scoring is open-world per the canonical JSON Schema [f-iec-validators-1]', () => {
  function specWithScoringExtras(): Record<string, unknown> {
    const spec = loadJson('eval-spec.valid.json') as Record<string, unknown>;
    const scoring = spec['scoring'] as Record<string, unknown>;
    return { ...spec, scoring: { ...scoring, pass_threshold: 0.8 } };
  }

  it('scoring with a tool-emitted extra key (pass_threshold) → ACCEPT (JSON Schema leaves scoring open)', () => {
    const result = EvalSpecSchema.safeParse(specWithScoringExtras());
    expect(result.success, JSON.stringify(!result.success && result.error.issues)).toBe(true);
  });

  it('unknown scoring keys are PRESERVED through parse (passthrough, not strip)', () => {
    const parsed = EvalSpecSchema.parse(specWithScoringExtras());
    expect((parsed.scoring as Record<string, unknown>)['pass_threshold']).toBe(0.8);
  });

  it('scoring still REJECTS a missing aggregation_rule (required field unchanged)', () => {
    const spec = loadJson('eval-spec.valid.json') as Record<string, unknown>;
    const result = EvalSpecSchema.safeParse({ ...spec, scoring: { extensions: {} } });
    expect(result.success).toBe(false);
  });
});

describe('Zod validators — conditional advisory_severity rule (Blueprint B § 7.4)', () => {
  const baseValid = {
    gate_id: 'audit-harness:ci:bias-count',
    gate_name: 'bias-count',
    gate_version: '0.3.0',
    gate_decision: 'advisory',
    gate_reasons: ['bias.detected'],
    coverage: { dimensions_evaluated: ['lexical'], dimensions_skipped: [] },
    policy_ref: 'sha256:' + 'a'.repeat(64) + ':tests/TESTING.md',
    policy_hash: 'sha256:' + 'a'.repeat(64),
    input_hash: 'sha256:' + 'b'.repeat(64),
    evaluated_at: '2026-05-17T00:00:00Z',
    runner: 'audit-harness@0.3.0',
    commit_sha: 'abc1234',
  };

  it('gate_decision=advisory + advisory_severity present → ACCEPT', () => {
    const result = GateResultV1Schema.safeParse({ ...baseValid, advisory_severity: 'warn' });
    expect(result.success).toBe(true);
  });

  it('gate_decision=advisory WITHOUT advisory_severity → REJECT (Blueprint B § 7.4 if/then)', () => {
    const result = GateResultV1Schema.safeParse(baseValid);
    expect(result.success).toBe(false);
    if (!result.success) {
      const errorPaths = result.error.issues.map((i) => i.path.join('.'));
      expect(errorPaths).toContain('advisory_severity');
    }
  });

  it('gate_decision=pass WITHOUT advisory_severity → ACCEPT (rule fires only on advisory)', () => {
    const result = GateResultV1Schema.safeParse({
      ...baseValid,
      gate_decision: 'pass',
      gate_reasons: [],
    });
    expect(result.success).toBe(true);
  });
});

describe('Zod validators — gate_reasons non-empty for fail/advisory/error (Blueprint B § 7.4 line 829) [f-iec-validators-3]', () => {
  const baseValid = {
    gate_id: 'audit-harness:ci:escape-scan',
    gate_name: 'escape-scan',
    gate_version: '0.3.0',
    gate_decision: 'pass',
    gate_reasons: [] as string[],
    coverage: { dimensions_evaluated: ['credential-leak'], dimensions_skipped: [] },
    policy_ref: 'sha256:' + 'a'.repeat(64) + ':tests/TESTING.md',
    policy_hash: 'sha256:' + 'a'.repeat(64),
    input_hash: 'sha256:' + 'b'.repeat(64),
    evaluated_at: '2026-05-17T00:00:00Z',
    runner: 'audit-harness@0.3.0',
    commit_sha: 'abc1234',
  };

  it('gate_decision=fail + empty gate_reasons → REJECT (path names gate_reasons)', () => {
    const result = GateResultV1Schema.safeParse({ ...baseValid, gate_decision: 'fail' });
    expect(result.success).toBe(false);
    if (!result.success) {
      const errorPaths = result.error.issues.map((i) => i.path.join('.'));
      expect(errorPaths).toContain('gate_reasons');
    }
  });

  it('gate_decision=error + empty gate_reasons → REJECT', () => {
    const result = GateResultV1Schema.safeParse({ ...baseValid, gate_decision: 'error' });
    expect(result.success).toBe(false);
  });

  it('gate_decision=advisory + advisory_severity + empty gate_reasons → REJECT', () => {
    const result = GateResultV1Schema.safeParse({
      ...baseValid,
      gate_decision: 'advisory',
      advisory_severity: 'warn',
    });
    expect(result.success).toBe(false);
  });

  it('gate_decision=fail + one reason → ACCEPT', () => {
    const result = GateResultV1Schema.safeParse({
      ...baseValid,
      gate_decision: 'fail',
      gate_reasons: ['escape.detected'],
    });
    expect(result.success).toBe(true);
  });

  it('gate_decision=pass + empty gate_reasons → ACCEPT (empty permitted ONLY for pass)', () => {
    const result = GateResultV1Schema.safeParse(baseValid);
    expect(result.success).toBe(true);
  });
});

describe('Zod validators — v0.2.0 additive: retraction/v1 (B4 binding)', () => {
  it('valid retraction parses', () => {
    expect(() => RetractionV1Schema.parse(loadJson('retraction.valid.json'))).not.toThrow();
  });

  it('out-of-set reason_class → REJECT (closed enum, GC refusal binding)', () => {
    const result = RetractionV1Schema.safeParse(
      loadJson('retraction.invalid-bad-reason-class.json'),
    );
    expect(result.success).toBe(false);
  });

  it('all six reason_class values accepted', () => {
    const base = loadJson('retraction.valid.json') as Record<string, unknown>;
    for (const cls of [
      'partner-request',
      'methodology-error',
      'data-quality',
      'consent-withdrawn',
      'legal-hold',
      'pre-publication-recall',
    ]) {
      const result = RetractionV1Schema.safeParse({ ...base, reason_class: cls });
      expect(result.success, `reason_class=${cls}`).toBe(true);
    }
  });

  it('empty retracted_subject → REJECT (at-least-one-field refine)', () => {
    const base = loadJson('retraction.valid.json') as Record<string, unknown>;
    const result = RetractionV1Schema.safeParse({ ...base, retracted_subject: {} });
    expect(result.success).toBe(false);
  });

  it('missing reason_class → REJECT (required)', () => {
    const base = loadJson('retraction.valid.json') as Record<string, unknown>;
    const { reason_class, ...withoutClass } = base;
    void reason_class;
    const result = RetractionV1Schema.safeParse(withoutClass);
    expect(result.success).toBe(false);
  });

  it('reason (free text) is optional', () => {
    const base = loadJson('retraction.valid.json') as Record<string, unknown>;
    const { reason, ...withoutReason } = base;
    void reason;
    const result = RetractionV1Schema.safeParse(withoutReason);
    expect(result.success).toBe(true);
  });
});

describe('Zod validators — v0.2.0 additive: dashboard-render/v1 (B3 binding)', () => {
  it('valid dashboard-render parses', () => {
    expect(() =>
      DashboardRenderV1Schema.parse(loadJson('dashboard-render.valid.json')),
    ).not.toThrow();
  });

  it('empty input_bundles → REJECT (min 1 input)', () => {
    const result = DashboardRenderV1Schema.safeParse(
      loadJson('dashboard-render.invalid-empty-inputs.json'),
    );
    expect(result.success).toBe(false);
  });

  it('input_bundles entry with neither bundle_id nor content_hash → REJECT', () => {
    const base = loadJson('dashboard-render.valid.json') as Record<string, unknown>;
    const result = DashboardRenderV1Schema.safeParse({ ...base, input_bundles: [{}] });
    expect(result.success).toBe(false);
  });

  it('missing rendered_artifact → REJECT (required)', () => {
    const base = loadJson('dashboard-render.valid.json') as Record<string, unknown>;
    const { rendered_artifact, ...without } = base;
    void rendered_artifact;
    const result = DashboardRenderV1Schema.safeParse(without);
    expect(result.success).toBe(false);
  });

  it('renderer not in <kebab-slug>@<semver> form → REJECT', () => {
    const base = loadJson('dashboard-render.valid.json') as Record<string, unknown>;
    const result = DashboardRenderV1Schema.safeParse({ ...base, renderer: 'not a runner id' });
    expect(result.success).toBe(false);
  });
});

describe('Zod validators — additive: skill-refiner-pass/v1 (Class-1 ADR DR-082)', () => {
  it('valid skill-refiner-pass parses (Zod ⇄ AJV parity on the golden fixture)', () => {
    expect(() =>
      SkillRefinerPassV1Schema.parse(loadJson('skill-refiner-pass.valid.json')),
    ).not.toThrow();
  });

  it('reject fixture parses (DR-085 D5: reject body has no non-regression constraint)', () => {
    expect(() =>
      SkillRefinerPassV1Schema.parse(loadJson('skill-refiner-pass.reject.valid.json')),
    ).not.toThrow();
  });

  it('DR-085 D5: accept + a regressed named dimension → REJECT (invalid fixture)', () => {
    const result = SkillRefinerPassV1Schema.safeParse(
      loadJson('skill-refiner-pass.invalid-accept-regressed.json'),
    );
    expect(result.success).toBe(false);
    if (!result.success) {
      const paths = result.error.issues.map((i) => i.path.join('.'));
      expect(paths.some((p) => p.includes('non_regressed'))).toBe(true);
    }
  });

  it('DR-085 D3: parent_version_id: null parses (root attests without forging a parent)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, parent_version_id: null }).success).toBe(
      true,
    );
  });

  it('DR-085 D4: missing result_snapshot_hash → REJECT (post-edit output is a determinant)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    const { result_snapshot_hash, ...without } = base;
    void result_snapshot_hash;
    expect(SkillRefinerPassV1Schema.safeParse(without).success).toBe(false);
  });

  it('DR-085 D5: cost_record_ref / replay_fidelity_level / signing_downgrade_reason are optional-NOT-nullable (explicit null → REJECT)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, cost_record_ref: null }).success).toBe(
      false,
    );
    expect(
      SkillRefinerPassV1Schema.safeParse({ ...base, replay_fidelity_level: null }).success,
    ).toBe(false);
    expect(
      SkillRefinerPassV1Schema.safeParse({ ...base, signing_downgrade_reason: null }).success,
    ).toBe(false);
  });

  it('test_statistic_kind != one-sided-z → REJECT (const for v1, /v2 to change)', () => {
    const result = SkillRefinerPassV1Schema.safeParse(
      loadJson('skill-refiner-pass.invalid-bad-test-kind.json'),
    );
    expect(result.success).toBe(false);
  });

  it('missing refiner_strategy_id → REJECT (mechanism-traceability, DR-028)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    const { refiner_strategy_id, ...without } = base;
    void refiner_strategy_id;
    expect(SkillRefinerPassV1Schema.safeParse(without).success).toBe(false);
  });

  it('empty reason array → REJECT (emitted on a real verdict, never silent)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, reason: [] }).success).toBe(false);
  });

  it('alpha out of (0,1) → REJECT (falsifiability anchor)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, alpha: 0 }).success).toBe(false);
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, alpha: 1 }).success).toBe(false);
  });

  it('eval_set_ref missing lineage_id → REJECT', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    const ref = base['eval_set_ref'] as Record<string, unknown>;
    const { lineage_id, ...partialRef } = ref;
    void lineage_id;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, eval_set_ref: partialRef }).success).toBe(
      false,
    );
  });

  it('unknown extra field → REJECT (.strict / additionalProperties: false)', () => {
    const base = loadJson('skill-refiner-pass.valid.json') as Record<string, unknown>;
    expect(SkillRefinerPassV1Schema.safeParse({ ...base, surprise: true }).success).toBe(false);
  });

  it('predicate URI is FLAT at evals.intentsolutions.io (DR-082 Q1, never labs)', async () => {
    const { SKILL_REFINER_PASS_V1_URI } = await import('./skill-refiner-pass-v1.js');
    expect(SKILL_REFINER_PASS_V1_URI).toBe(
      'https://evals.intentsolutions.io/skill-refiner-pass/v1',
    );
    expect(SKILL_REFINER_PASS_V1_URI).not.toContain('labs.intentsolutions.io');
    expect(SKILL_REFINER_PASS_V1_URI).not.toContain('/authoring/');
  });
});

describe('Zod validators — v0.2.0 additive: EvidenceBundle.pre_registration_hash (D2 binding)', () => {
  it('accepts a sha256-prefixed hex string', () => {
    const base = loadJson('evidence-bundle.valid.json') as Record<string, unknown>;
    const result = EvidenceBundleSchema.safeParse({
      ...base,
      pre_registration_hash: 'sha256:' + '7'.repeat(64),
    });
    expect(result.success).toBe(true);
  });

  it('accepts null (not pre-registered)', () => {
    const base = loadJson('evidence-bundle.valid.json') as Record<string, unknown>;
    const result = EvidenceBundleSchema.safeParse({ ...base, pre_registration_hash: null });
    expect(result.success).toBe(true);
  });

  it('accepts absence (v0.1 bundles stay valid — additive/optional)', () => {
    const result = EvidenceBundleSchema.safeParse(loadJson('evidence-bundle.valid.json'));
    expect(result.success).toBe(true);
  });

  it('rejects a malformed hash (must be sha256:<64-hex> or null)', () => {
    const base = loadJson('evidence-bundle.valid.json') as Record<string, unknown>;
    const result = EvidenceBundleSchema.safeParse({
      ...base,
      pre_registration_hash: 'not-a-hash',
    });
    expect(result.success).toBe(false);
  });
});

describe('Zod validators — UPPERCASE/lowercase verdict-enum distinctness', () => {
  it('JudgeDecision REJECTS lowercase pass (UPPERCASE only)', () => {
    const judge = loadJson('judge-decision.valid.json') as Record<string, unknown>;
    const result = JudgeDecisionSchema.safeParse({ ...judge, verdict: 'pass' });
    expect(result.success).toBe(false);
  });

  it('gate-result REJECTS UPPERCASE PASS (lowercase only)', () => {
    const gate = loadJson('gate-result.valid.json') as Record<string, unknown>;
    const result = GateResultV1Schema.safeParse({ ...gate, gate_decision: 'PASS' });
    expect(result.success).toBe(false);
  });

  it('RolloutGate REJECTS pass (uses ship/no_ship)', () => {
    const rollout = loadJson('rollout-gate.valid.json') as Record<string, unknown>;
    const result = RolloutGateSchema.safeParse({ ...rollout, decision: 'pass' });
    expect(result.success).toBe(false);
  });

  it('FailureTaxonomy accepts MM-7 (broader than MatcherMap.mm_class enum)', () => {
    const fix = loadJson('failure-taxonomy.valid.json') as Record<string, unknown>;
    const result = FailureTaxonomySchema.safeParse({
      ...fix,
      mm_class: 'MM-7',
      status: 'proposed',
    });
    expect(result.success).toBe(true);
  });

  it('MatcherMap REJECTS MM-7 (kernel enum lags FailureTaxonomy)', () => {
    const fix = loadJson('matcher-map.valid.json') as Record<string, unknown>;
    const result = MatcherMapSchema.safeParse({ ...fix, mm_class: 'MM-7' });
    expect(result.success).toBe(false);
  });
});
