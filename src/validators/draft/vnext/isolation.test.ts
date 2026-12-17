/**
 * DRAFT. Not frozen. Not valid for production signing.
 *
 * Guards on the draft namespace:
 *   1. the canonical `gate-result/v1` schema bytes are pinned, so the draft work
 *      cannot change them;
 *   2. no draft symbol is reachable from a non-draft entry point;
 *   3. every draft artifact carries the draft marker and no identifier that
 *      could be read as final;
 *   4. production signing is refused by every draft write validator.
 */

import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import * as root from '../../../index.js';
import * as otel from '../../../otel/v1/index.js';
import * as authoring from '../../v1/authoring/index.js';
import * as authoringV2 from '../../v1/authoring/v2/index.js';
import * as v1 from '../../v1/index.js';
import * as draft from './index.js';

const REPO_ROOT = join(dirname(fileURLToPath(import.meta.url)), '../../../..');
const read = (path: string) => readFileSync(join(REPO_ROOT, path), 'utf-8');
const sha256 = (text: string) => createHash('sha256').update(text).digest('hex');

function walk(dir: string): string[] {
  return readdirSync(join(REPO_ROOT, dir), { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`;
    return entry.isDirectory() ? walk(path) : [path];
  });
}

function gitShow(ref: string, path: string): string | undefined {
  try {
    return execFileSync('git', ['show', `${ref}:${path}`], {
      cwd: REPO_ROOT,
      encoding: 'utf-8',
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return undefined;
  }
}

/**
 * SHA-256 of the canonical schema files as they stand on `main` at the commit
 * this draft work branched from (075d616). These are the bytes every signed
 * `gate-result/v1` row was written against. A change here is a change to a
 * frozen contract and needs the owner's authorization, not a test update.
 */
const CANONICAL_SCHEMA_PINS: Record<string, string> = {
  'schemas/v1/gate-result.schema.json':
    '3c1360b5f76cca3ab4ccf3f6408c91ede1010801613785964b0e1bef3b2794ef',
  'schemas/v1/_common.schema.json':
    '9f631af4c713f731fef9b748cff643339e3ae9daac93974e3f8ec96d1d235d3b',
};

describe('canonical gate-result/v1 schema bytes are unchanged', () => {
  it.each(Object.entries(CANONICAL_SCHEMA_PINS))('%s matches its pinned sha256', (path, pin) => {
    expect(sha256(read(path))).toBe(pin);
  });

  const onMain = gitShow('origin/main', 'schemas/v1/gate-result.schema.json');
  it.runIf(onMain !== undefined).each(Object.keys(CANONICAL_SCHEMA_PINS))(
    '%s is byte-identical to origin/main',
    (path) => {
      expect(read(path)).toBe(gitShow('origin/main', path));
    },
  );
  it.skipIf(onMain !== undefined)('skips the origin/main comparison in a shallow clone', () => {
    expect(onMain).toBeUndefined();
  });

  it('the canonical schema does not define the draft measurement member', () => {
    const schema = JSON.parse(read('schemas/v1/gate-result.schema.json')) as {
      properties: Record<string, unknown>;
    };
    expect(Object.keys(schema.properties)).not.toContain('measurement');
  });
});

describe('no draft symbol is reachable from a non-draft entry point', () => {
  const draftNames = Object.keys(draft);
  const draftValues = new Set<unknown>(
    Object.values(draft).filter(
      (value) => typeof value === 'object' || typeof value === 'function',
    ),
  );
  const ENTRY_POINTS: Record<string, Record<string, unknown>> = {
    '.': root,
    './validators/v1': v1,
    './validators/v1/authoring': authoring,
    './validators/v1/authoring/v2': authoringV2,
    './otel/v1': otel,
  };

  it('the draft barrel exports something to guard', () => {
    expect(draftNames.length).toBeGreaterThan(40);
    expect(draftNames).toContain('validateDraftGateResultRowForWrite');
    expect(draftNames).toContain('readDraftGateResultRow');
  });

  it.each(Object.entries(ENTRY_POINTS))('%s re-exports no draft symbol', (_name, entry) => {
    const names = Object.keys(entry);
    expect(names.filter((name) => draftNames.includes(name))).toEqual([]);
    expect(names.filter((name) => /draft/i.test(name))).toEqual([]);
    expect(Object.values(entry).filter((value) => draftValues.has(value))).toEqual([]);
  });

  it('every draft export is named as a draft', () => {
    const unmarked = draftNames.filter((name) => !/draft/i.test(name));
    // Pure helpers with no contract meaning of their own.
    expect(unmarked.sort()).toEqual(
      [
        'attestationReferenceFindings',
        'countsArithmeticHolds',
        'isEncodedStatistic',
        'isRecord',
        'isSha256DigestSet',
        'longestString',
        'meetsLowerBound',
        'minimumDetectableEffect',
        'newcombeInterval',
        'passAllKEstimate',
        'shapeFindings',
        'signingModeFindings',
        'statisticAgrees',
        'unknownMembers',
        'unknownValueFinding',
        'wilsonInterval',
        'zeroFailureFloor',
      ].sort(),
    );
  });

  it('no source file outside the draft namespace imports from it', () => {
    const offenders = walk('src')
      .filter((path) => path.endsWith('.ts') && !path.startsWith('src/validators/draft/'))
      .filter((path) => /from\s+['"][^'"]*\/draft\//.test(read(path)));
    expect(offenders).toEqual([]);
  });

  it('the draft namespace imports only itself, zod and the v1 gate-result validator', () => {
    const imports = walk('src/validators/draft')
      .filter((path) => path.endsWith('.ts') && !path.endsWith('.test.ts'))
      .flatMap((path) => [...read(path).matchAll(/from\s+'([^']+)'/g)].map((match) => match[1]));
    const outside = [...new Set(imports)].filter((spec) => !spec?.startsWith('./')).sort();
    expect(outside).toEqual(['../../v1/gate-result-v1.js', 'zod']);
  });

  it('package.json exposes draft files only under an explicit draft subpath', () => {
    const pkg = JSON.parse(read('package.json')) as { exports: Record<string, unknown> };
    const draftKeys: string[] = [];
    for (const [key, target] of Object.entries(pkg.exports)) {
      const reachesDraft = JSON.stringify(target).includes('/draft/');
      const isDraftKey = key.startsWith('./draft/') || key.startsWith('./schemas/draft/');
      expect(reachesDraft, `export "${key}"`).toBe(isDraftKey);
      if (isDraftKey) draftKeys.push(key);
      // A wildcard on a non-draft path must not be able to resolve into the draft tree.
      if (!isDraftKey && key.includes('*')) {
        expect(JSON.stringify(target)).toMatch(/\/v[0-9]+\//);
      }
    }
    expect(draftKeys.sort()).toEqual(['./draft/vnext', './schemas/draft/vnext/*.json']);
  });

  it('the v1 schema catalog lists no draft schema', () => {
    expect(read('schemas/v1/index.json')).not.toMatch(
      /draft\/vnext|case-ledger|judge-card|split-manifest/,
    );
  });
});

describe('every draft artifact is marked as a draft', () => {
  const schemaFiles = walk('schemas/draft/vnext').filter((path) => path.endsWith('.json'));
  const sourceFiles = walk('src/validators/draft/vnext').filter((path) => path.endsWith('.ts'));

  it('finds the draft artifacts', () => {
    expect(schemaFiles.map((path) => relative('schemas/draft/vnext', path)).sort()).toEqual([
      'case-ledger.schema.json',
      'conformance/case-ledger.vectors.json',
      'conformance/judge-card.vectors.json',
      'conformance/limits.vectors.json',
      'conformance/measurement-read.vectors.json',
      'conformance/measurement-write.vectors.json',
      'conformance/reason-codes.vectors.json',
      'conformance/split.vectors.json',
      'index.json',
      'judge-card.schema.json',
      'limits-profile.json',
      'limits-profile.schema.json',
      'measurement.schema.json',
      'reason-codes.json',
      'reason-codes.schema.json',
      'split-burn.schema.json',
      'split-manifest.schema.json',
    ]);
  });

  it.each(schemaFiles)('%s carries the draft marker', (path) => {
    const document = JSON.parse(read(path)) as Record<string, unknown>;
    expect(document['$comment']).toBe(draft.DRAFT_NOTICE);
  });

  it.each(schemaFiles.filter((path) => path.endsWith('.schema.json')))(
    '%s has a draft urn identifier and a DRAFT title',
    (path) => {
      const document = JSON.parse(read(path)) as { $id: string; title: string };
      expect(document.$id).toMatch(/^urn:intent-eval-core:draft:vnext:[a-z-]+:rev[0-9]+$/);
      expect(document.title).toMatch(/^DRAFT /);
    },
  );

  it('no draft schema mints an identifier under a web host', () => {
    for (const path of schemaFiles) {
      expect(read(path), path).not.toMatch(/"\$id":\s*"https?:/);
    }
  });

  it.each(sourceFiles)('%s opens with the draft marker', (path) => {
    expect(read(path).slice(0, 80)).toContain(draft.DRAFT_NOTICE);
  });

  it('the README files say what the directory is', () => {
    for (const path of [
      'schemas/draft/vnext/README.md',
      'schemas/draft/vnext/conformance/README.md',
    ]) {
      expect(read(path)).toContain(draft.DRAFT_NOTICE);
    }
  });

  it('the catalog marks every entry as a draft that cannot be production signed', () => {
    const catalog = JSON.parse(read('schemas/draft/vnext/index.json')) as {
      status: unknown;
      signing_mode: string;
      schemas: Record<string, { path: string; status: string; intended_predicate_type?: string }>;
    };
    expect(catalog.status).toEqual(draft.DRAFT_STATUS);
    expect(catalog.signing_mode).toBe('sigstore_staging');
    const listed = Object.values(catalog.schemas)
      .map((entry) => entry.path)
      .sort();
    expect(listed).toEqual(
      schemaFiles
        .map((path) => relative('schemas/draft/vnext', path))
        .filter((path) => path !== 'index.json')
        .sort(),
    );
    for (const entry of Object.values(catalog.schemas)) expect(entry.status).toBe('draft');
    const intended = Object.values(catalog.schemas)
      .map((entry) => entry.intended_predicate_type)
      .filter((value) => value !== undefined)
      .sort();
    expect(intended).toEqual(Object.values(draft.DRAFT_PREDICATE_TYPES).sort());
  });
});

describe('production signing is refused for every draft definition', () => {
  const production = { signing_mode: 'rekor_production' };
  const refusals = [
    draft.validateDraftGateResultRowForWrite({}, { ...production, serialized_bytes: 2 }),
    draft.validateDraftCaseLedgerForWrite({}, { ...production, serialized_bytes: 2 }),
    draft.validateDraftJudgeCardForWrite({}, production),
    draft.validateDraftSplitManifestForWrite({}, production),
    draft.validateDraftSplitBurnForWrite({}, production),
  ];

  it.each(refusals)(
    'write validator %# refuses rekor_production before anything else',
    (result) => {
      expect(result.ok).toBe(false);
      expect(result.findings[0]?.rule).toBe('PRODUCTION_SIGNING_RESERVED');
    },
  );

  it('accepts only the two non-production modes the kernel knows', () => {
    expect(draft.DraftSigningModeSchema.options).toEqual([
      'sigstore_staging',
      'unsigned_experimental',
      'rekor_production',
    ]);
    expect(draft.signingModeFindings('sigstore_staging')).toEqual([]);
    expect(draft.signingModeFindings('unsigned_experimental')).toEqual([]);
    expect(draft.signingModeFindings(undefined)[0]?.rule).toBe('SIGNING_MODE_UNKNOWN');
  });

  it('names the intended final identifiers without a draft suffix', () => {
    for (const uri of Object.values(draft.DRAFT_PREDICATE_TYPES)) {
      expect(uri).toMatch(/^https:\/\/evals\.intentsolutions\.io\/[a-z-]+\/v1$/);
      expect(uri).not.toMatch(/draft|staging|labs\./);
    }
  });
});
