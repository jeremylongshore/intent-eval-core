# Changelog

All notable changes to `@intentsolutions/core` are documented here.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [0.14.0] - 2026-12-17

Additive. Adds per-row readers for signed evidence and ships the Evidence contract vNext draft
namespace. Nothing existing changes: the writer and reader schemas, the JSON Schemas, the predicate
URIs and every existing export behave as in 0.13.0. The `draft/vnext` subpaths are outside semantic
versioning and may change or disappear in any release; production signing under them is refused.

### Added

- `readGateResultV1Row` and `readEvidenceBundlePayload` (validators v1): per-row readers that follow
  RFC 017 § 8 rules 2 to 4. A row whose closed member (`gate_decision`, `advisory_severity`,
  `replay_fidelity_level`, `coverage_detail[].status`) holds a value this kernel does not know is
  kept and reported `not_valid`, never a pass, instead of failing to parse. A payload is read one
  statement at a time: a malformed row, a row with an unknown value, or a statement of another
  predicate type is reported on its own and never rejects the other rows. The existing reader
  schemas are unchanged. This is deploy step 2 of RFC 017 § 11.1 and closes gaps 1 to 3 of § 12.

### Added (draft, not frozen)

- **Evidence contract vNext, revision 2, as a draft namespace** (`lineage: dr-132@2026-12-16`;
  RFC `000-docs/017`). Draft JSON Schemas under `schemas/draft/vnext/` for the proposed
  `measurement` member of `gate-result/v1`, `case-ledger/v1`, `judge-card/v1`,
  `split-manifest/v1` and a split-burn event; the `iep-reasons` reason-code registry and the
  `iep-limits` profile (every number a placeholder); synthetic conformance vectors; and draft
  validators exported at `@intentsolutions/core/draft/vnext`. Every draft schema `$id` is a
  `urn:intent-eval-core:draft:vnext:` name, every draft write validator refuses production signing
  mode, and nothing here is a contract. `gate-result/v1` and every released schema, writer and
  reader are unchanged. The draft subpaths are outside semantic versioning: any release may
  change or remove them.
- Draft revision 2, after the 2026-12-17 adversarial review (`lineage: dr-132@2026-12-16`): a
  must-understand list (`measurement.critical`) that a reader cannot drop; split burns apply even
  with a cause or format the reader does not know; the reader's `counts_as_pass` is renamed
  `self_consistent_pass` and is never true without an expected revision; a passing row must carry a
  cell for every dimension it claims (`COVERAGE_WITHOUT_CELL`). Draft only, outside semantic
  versioning.
- Draft registry and limits rules, after the same review (`lineage: dr-132@2026-12-16`): the
  append-only check compares `source` and requires a raised version for any added or deprecated
  code; the limits ratchet refuses a producer limit above the previous consumer ceiling; RFC 017
  § 8 rule 2 now says a later registry version is not by itself unknown.
- Draft salt reference, after the same review (`lineage: dr-132@2026-12-16`): a salted digest
  names its salt in `salt_id` (required when `salted` is true, absent when false;
  `SALT_REFERENCE`), and RFC 017 § 4.4 fixes which members use a DigestSet and which a prefixed
  digest string.
- Draft split binding by content, after the same review (`lineage: dr-132@2026-12-16`): a case
  ledger may carry `suite_id` and a salted `content_digest` per case, and the held-out check
  refuses a claim from another suite (`SPLIT_SUITE_MISMATCH`) or whose content digest differs from
  the manifest's (`SPLIT_CONTENT_MISMATCH`).
- Draft judge-card join and errored runs, after the same review (`lineage: dr-132@2026-12-16`): a
  cell may name the judge that graded it (`judge`: `identity_digest`, `rubric_digest`), and
  `checkDraftJudgeCardJoin` applies a card only when criterion, judge and rubric all match; a judge
  card records `errored_runs` per gold class, and any errored run on a gold-fail item makes the
  judge not fit. RFC 017 now states that a cell decides the pass rate only.
- Draft row and split rules, after the same review (`lineage: dr-132@2026-12-16`): `runner` must
  equal `pins.harness`; a declared `serialized_bytes` shorter than the row is refused before the
  row is read; duplicate skipped graders, a `without` arm with the `with` arm's configuration and a
  held-out fraction not in lowest terms are refused.
- Writer strictness: the draft unknown-member check now uses own properties, so members named
  after `Object.prototype` methods (`constructor`, `toString` and the like) are refused.

## [0.13.0] - 2026-12-16

Additive. Adds reader schemas for consumers of signed evidence. Nothing is removed or changed:
the writer schemas, the JSON Schemas, the predicate URIs and every existing export behave as in
0.12.1. Consumers that validate evidence they did not produce should move to the reader forms
now, before any producer emits a later field.

### Added

- `GateResultV1ReaderSchema`, `EvidenceStatementReaderSchema` and `EvidenceBundlePayloadReaderSchema`
  (`validators/v1`): reader forms for consumers of rows someone else signed. They enforce every
  known field and cross-field invariant exactly as the writer schemas do, but drop unknown keys
  instead of rejecting the row, as DR-064 rule (a) (FORWARD) requires. The writer schemas
  (`GateResultV1Schema`, `EvidenceStatementSchema`) are unchanged and stay closed-world. Consumers
  must move to the reader forms before any producer emits a field added after their pinned Core
  version (#142).

## [0.12.1] - 2026-12-01

### Fixed

- Correct trajectory assertion descriptions in the JSON Schema and generated bindings. The kernel checks that each pattern is a nonempty string. Executors must compile the ECMAScript syntax before evaluation (lineage: intent-eval-core@v0.12.0).

- Build declarations before local type-aware lint so a fresh checkout can run the full check. Exercise independent codegen CLI behaviors in fresh fixtures. Cover the published RuntimeReceipt validator’s worker identity and network egress bounds.

### Security

- Refresh transitive development dependencies for fast-uri, cross-spawn and minimatch. Pin the affected minimatch tooling range to 11.0.10 to address GHSA-cf2h-pxjq-68xw and GHSA-c859-jr93-m5j4.

## [0.12.0] - 2026-11-28

### Added

- Five typed trajectory assertion classes share structural validation across bindings. The executor compiles regex patterns before spend (lineage: j-rig-trajectory@b75364db5f21b874ca1f7fa12ce76c01e3c9a7b4).

### Changed

- The internal v2 MCP authoring profile scopes process fields to stdio transports. See the [authoring changelog](schemas/authoring/v2/CHANGELOG.md) for migration details.

### Security

- Require Zod 4.6.7 or later in the 4.x line to address GHSA-mrhx-c7xc-m3w5 in constrained collection validation.

## [0.11.1] - 2026-10-19

### Changed

- Publish the ratified public positioning: “The spec authority kernel for
  agent-native artifacts.” Scope canonical authority to Intent Solutions
  marketplace acceptance and retain the existing authoring lifecycle labels
  (`bd_000-projects-3kye.8`).
- Display the official Intent Solutions Select partner badge and document the
  current 16-entity, four-predicate Python export surface. Reconcile the document
  index, package-version wording and observed advisory review workflow.
- Include this changelog in the npm package.
- Route release-failure alerts to the Buzz `sys-deploys` channel.

### Added

- Record the YAML substitution policy baseline and its measured differences
  against marketplace labels. This measurement does not change schema policy
  or promote authoring contracts (`bd_000-projects-h9r9`).

### Security

- Upgrade the pinned Python model generator to 0.86.0, refuse off-pin execution,
  and disable remote schema fetching. Preserve the published Python defaults
  through explicit scoped overrides; the existing nullable-field omission gap
  is tracked separately in `bd_000-projects-wcze.11` (`bd_000-projects-wcze.10`).

- Refresh development dependencies, upgrade Vitest and its coverage provider,
  and select a supported Vite peer. Apply tested, lockfile-bound pnpm patches
  for the unpatched `braces` nesting and `sprintf-js` formatting advisories.
  Registry audits still report those two versions; see CONTRIBUTING.md for
  the mitigations and limits. The runtime Zod pin, schema bytes, public API,
  and four 100% coverage thresholds are unchanged (`bd_000-projects-wcze.9`).

### Fixed

- Preserve Pydantic reference documentation and existing modules when generation
  fails. Stage and validate output before replacing changed Python modules, prune
  obsolete modules only after success, and keep `--check` read-only
  (`bd_000-projects-0k3s`).

- Refresh seven stale runtime Zod reference files and enforce
  `codegen:validators:check` in local and hosted CI. The check detects changed,
  missing and obsolete generated files without modifying the checkout;
  regeneration applies repository formatting (`bd_000-projects-6hm8`).

- Bind the private dashboard producer's complete canonical statement payload in
  signed bundle metadata and reject payload/projection mutations before assembly.
  Twelve CI contracts cover the kernel 0.11.0 self-reference; public contracts,
  API exports and release signing controls are unchanged (`bd_000-projects-0s2a`).

## [0.11.0] - 2026-10-04

### Added

- **`authoring/v2` upstream fold, 2026-10** (`lineage: 9k5h.19@authoring-v2-upstream-fold-2026-10`; #103).
  The v2 `hook-config` upstream base accepts the three hook events Claude Code added
  (`DirectoryAdded`, `PreModelSwitch`, `PostModelSwitch`; 30 → 33). The v2
  `agent-definition` upstream base gains upstream's only structural name rule (no `:`)
  and the optional `experimental` (object) and `omitClaudeMd` (boolean) fields. The
  composed v2 name contract is unchanged (the IS kebab rule stays in the is-overlay).
  `authoring/v1` is untouched: it stays byte-frozen at 0.4.1 and keeps rejecting the new
  events by design. Details: `schemas/authoring/v2/CHANGELOG.md`.

### Changed

- **`skill-refiner-pass/v1` validation is stricter** (#82). `SkillRefinerPassV1StatementSchema`
  now enforces the DR-085 D4 subject binding (`subject[0].digest.sha256` must equal
  `result_snapshot_hash` without its `sha256:` prefix), and a body with duplicate
  `named_dimension_deltas[].id` values is rejected. A producer that emitted either shape
  validated under 0.10.0 and is refused under 0.11.0; check emitters before bumping.

### Documentation

- Record the cross-repo `EvalSpec` identity decision: the kernel remains
  canonical, while J-Rig's skill-shaped profile is `SkillEvalSpec` and must be
  adapted with source-profile lineage before shared evidence or rollout use.
- Correct the published-version references in the README and CLAUDE guidance
  to `@intentsolutions/core@0.10.0`.

## [0.10.0] - 2026-07-09

### Added

- **`SkillVersion` signing state machine — the DR-028 T1 / DR-085 D1 DEFERRED work, landed ADDITIVELY** (`lineage: dr-028@t1`; AT-DECR `000-docs/011-AT-DECR-skillversion-signing-state-machine-2026-07-09.md`; acting-CTO authorization 2026-07-09 in lieu of a full ISEDC session; bd aon3.4). The P0-RATIFY-2 + Kleppmann F-MK-2 signing lifecycle the entity originally shipped WITHOUT (see the 0.8.0 SkillVersion SCOPE note) is now folded in as **six OPTIONAL fields** on `schemas/v1/skill-version.schema.json` + the hand-authored TS interface `src/entities/SkillVersion.ts` + the Zod validator `src/validators/v1/skill-version.ts` + `_generated/skill-version.ts` + the Python Pydantic mirror (`python/.../_generated/skill_version_schema.py` + `models.py`) + golden fixtures + AJV/Zod/Pydantic parity tests. **No breaking changes — every field is OPTIONAL, NONE joins the `required` set, `additionalProperties` stays `false`, and every previously-signed SkillVersion row stays valid** (absent `status` ≡ the staging-first `sigstore_staging` default). The one-way door remains the `@intentsolutions/core` publish; this is a strictly additive minor. No new schema file (schema-file count stays 22).
  - **The six fields**: `status` (CLOSED enum `sigstore_staging` | `pending_production` | `active` | `signing_failed` — the signing lifecycle; the bead's `pending_production` is resolved as a status VALUE, not a redundant boolean flag), `signing_mode` (the canonical `SigningMode` enum reused from `EvidenceBundle` — `sigstore_staging` | `rekor_production` | `unsigned_experimental`; the bead's `'production'` wording maps to the kernel value `rekor_production`), `rekor_log_index` (integer ≥ 0 or null), `retry_after` (`Rfc3339`), `retry_count` (integer ≥ 0), and `signing_downgrade_reason` (string).
  - **STAGING-FIRST — activates nothing.** Local SkillVersion creation NEVER blocks on Rekor (P0-RATIFY-2 / Kleppmann F-MK-2 CISO hard-line): a row is created at `signing_mode='sigstore_staging'` and succeeds regardless of Rekor reachability. Adding these fields does NOT turn on production signing — that stays AND-gated on the DR-082 Q3 triggers in the **audit-harness reconciler runtime**. The append-only Rekor OUTBOX + bounded-retry reconciler (AC-2) that DRIVES these transitions is a SEPARATE follow-on that lives in audit-harness (a runtime — FORBIDDEN in this kernel); the kernel owns only the SHAPE + the legal transition map + the cross-field invariant.
  - **Cross-field invariant, MACHINE-ENFORCED at ALL THREE layers, BOTH directions** (AT-DECR 011 § D3): `rekor_log_index` is non-null IFF (`signing_mode='rekor_production'` AND `status='active'`). A rekor index on a non-active/non-production row is forged provenance → REFUSED (JSON-Schema `allOf`/`if-then` direction B, Zod `.superRefine`, Pydantic `model_validator`); an active+production row WITHOUT a rekor index is an unverifiable production claim → REFUSED (direction A). Both directions carry positive AND negative fixtures.
  - **State machine** (`skillVersionSigningTransitions` in `src/entities/SkillVersion.ts`, plus the pinned `SKILL_VERSION_MAX_SIGNING_RETRIES = 5` CISO bounded-retry const): `sigstore_staging → {pending_production, active}`; `pending_production → {active, signing_failed}`; `active` + `signing_failed` terminal. A failed-but-has-budget retry is an in-place `retry_count`/`retry_after` bump, NOT a status transition — the map is self-loop-free, passing the kernel's `validateTransitionMap` structural-soundness gate (mirrors the `retryTransitions` precedent).
  - **Optional-not-nullable parity** (the `models.py`-wrapper idiom, never editing `_generated/`): `status`/`signing_mode`/`retry_after`/`retry_count`/`signing_downgrade_reason` are OPTIONAL but NOT NULLABLE (Zod `.optional()` not `.nullable()`; no `null` branch in the schema) — an explicit `null` is REFUSED. Only `rekor_log_index` is optional AND nullable (`oneOf[integer,null]`). The Pydantic wrapper re-declares the five optional-not-nullable fields with a None-excluding annotation so Python accepts/rejects exactly what AJV + Zod do.

## [0.9.0] - 2026-06-26

### Added

- **`HumanReview` — a net-new canonical entity, added by ISEDC DR-103 D1** (`lineage: dr-103@d1`; bd `bd_000-projects-ig4h.2`; epic intent-eval-lab#206). The kernel's open-ended HUMAN-trust signal on an `EvalRun` — the human counterpart to `JudgeDecision` (whose MACHINE verdict is the `eval-verdict/v1` predicate, NOT the implied `judge-decision/v1`). Langfuse-style "scores" fold into THREE ORTHOGONAL nullable channels (DR-103 C3 B6.3 — never crushed into one scalar): `score_text` (open-ended NON-COMPARABLE TEXT, intentionally not an enum/number; consumers MUST NOT parse it into a scalar), `thumbs` (boolean), `annotation` (free text). Append-only ledger; single terminal state `recorded`; a revision is a NEW row citing `supersedes_id`, never a mutation. **ONE-WAY DOOR: signed consumers now depend on the expanded canonical set** (per DR-103 D1 — the first production-Rekor signature is the freeze; removal after is a major kernel break). **No breaking changes — net-new entity; the one-way-door is the `@intentsolutions/core` publish.** The footprint mirrors the `SkillSnapshot`/`SkillVersion` entities: `schemas/v1/human-review.schema.json` (`$id: https://github.com/jeremylongshore/intent-eval-core/schemas/v1/human-review.schema.json`, `additionalProperties: false`), the hand-authored TS interface `src/entities/HumanReview.ts` (+ the `recorded`-terminal `humanReviewTransitions` state machine), the hand-authored Zod validator `src/validators/v1/human-review.ts` + `_generated/human-review.ts` codegen reference, `schemas/v1/index.json` registration (`kind: entity`), the Python Pydantic mirror (`python/.../_generated/human_review_schema.py` + `models.py`/`__init__.py` re-export under the canonical name `HumanReview`), and golden fixtures + AJV/Zod/Pydantic parity tests (in THIS diff the schema-file count bumps 20 → 21 and the entity count 14 → 15; see the entity-count note under **Changed** for the `UsageEvent` parallel-PR ordering).
  - **ANTI-GAMING is MACHINE-ENFORCED at all three layers** (DR-103 D1 B1.2 — `.superRefine` / JSON-Schema `if-then` / Pydantic `model_validator`, NOT prose): (1) a review MUST pin to a VERIFIED source — `session_trace_id` non-null OR `judge_decision_id` non-null (a thumb pinned to nothing is forgery-cost-zero and is refused); (2) a SERVICE-ACCOUNT-authored row is refused — `reviewer_is_service_account` is typed `const false`/`z.literal(false)`/`Literal[False]`, so the `human_reviews` ledger is structurally a HUMAN-only signal; (3) at least one of the three signal channels MUST be present.
  - **Parallel additive `HumanReviewStatement` predicate `human-review/v1`** (`src/predicates/human-review-v1.ts` + `src/validators/v1/human-review-v1.ts`, hand-authored TS+Zod, NO separate predicate JSON schema — mirrors `EvidenceStatement`). It binds ONLY `subject[0].digest.sha256 === input_hash` (no `gate_id` invariant — a human review has no gate). It does NOT ride the `GateResultV1`-pinned `EvidenceStatement` (`.strict()` + `z.literal(GATE_RESULT_V1_URI)`) — a human-trust row masquerading as a gate-result statement is lineage-laundering and is refused. `HUMAN_REVIEW_V1_URI` registered in `PREDICATE_URIS`, host `evals.intentsolutions.io` ONLY, never `labs.*` (DR-103 D3 B3.1 CISO binding).
  - **`human-review/v1` is PERMANENTLY `sigstore_staging` BY DESIGN** (DR-103 D3 B3.2). A human's open-ended TEXT assessment is NON-REPRODUCIBLE — it can NEVER meet `rekor_production`'s reproduce-the-hash bar. The permanence is bound in the const `HUMAN_REVIEW_V1_SIGNING_MODE`, typed as the LITERAL `'sigstore_staging'` (NOT the open `SigningMode` union), so a future agent that tries to flip it to `'rekor_production'` is a COMPILE ERROR, not a silent change. The predicate's REAL trust criterion is verified reviewer identity + a pinned session (`HUMAN_REVIEW_V1_TRUST_CRITERION`), surfaced so an OSS adopter does not read "staging == abandoned." No production-Rekor signing is wired.
  - **`tenant_id` is OPTIONAL-NOT-NULLABLE, BYTE-IDENTICAL to the precedent** (DR-103 D2 / DR-085 D5 / deferral-G; `bd_000-projects-k0fj`): `readonly tenant_id?: Uuidv7`, omitted from `required`, Zod `.optional()` not `.nullable()`, Pydantic optional-not-nullable override — exactly as `EvalSpec`/`EvalRun`/`SkillSnapshot`/`SkillVersion` carry it. The reservation is a TESTED invariant in `deferral-specs.test.ts`. An absent tenant is a first-class single-tenant/global state, never pooled into a cross-tenant aggregate.

- **`UsageEvent` — a net-new canonical entity, added by DR-103 D1** (`lineage: dr-103@d1`; bd `bd_000-projects-ig4h.1`; epic intent-eval-lab#206). An **append-only product-metering LEDGER** row — the product-meter counterpart to `CostRecord`. **DISTINCT from `CostRecord`** (DR-103 D1): `CostRecord` (§ 2.12) attributes PROVIDER SPEND (money in micro-USD + tokens); `UsageEvent` meters PRODUCT-METER COUNTS in BUSINESS UNITS (`meter` + `quantity` + `unit`). The nullable `cost_record_ref` back-reference is the SEAM proving they are SEPARATE tables — a metering row MAY cite the CostRecord that priced the same action, but the two are independently authored and never merged. **No breaking changes — net-new entity; the one-way door is the @core publish: signed consumers now depend on the expanded canonical set (DR-103 D1 B1.5).** Single terminal state `recorded`; the row is immutable and corrections are NEW rows, never mutation (append-only). The footprint mirrors the `CostRecord`/`SkillVersion` entities: `schemas/v1/usage-event.schema.json` (`$id: https://github.com/jeremylongshore/intent-eval-core/schemas/v1/usage-event.schema.json`, `additionalProperties: false`), the hand-authored TS interface `src/entities/UsageEvent.ts` (+ `UsageMeter`/`UsageUnit`/`UsageSourceEntityType`/`UsageEventState` + the `usageEventTransitions` map + the `METERED_REQUIRES_VERIFIED_SOURCE` const), the hand-authored Zod validator `src/validators/v1/usage-event.ts` (+ `_generated/usage-event.ts` codegen reference), `index.json` registration (`kind: entity`), the Python Pydantic mirror (`python/.../_generated/usage_event_schema.py` + `models.py`/`__init__.py` re-export under the canonical name `UsageEvent`), and golden fixtures + AJV/Zod/Pydantic parity tests (the schema-file count bumps 20 → 21, the entity count 14 → 15).
  - **ANTI-GAMING is machine-enforced, NOT prose** (DR-103 D1 B1.2): every metered (non-`api_call`) row MUST bind to a VERIFIED gated source — non-null `source_entity_type` + `source_entity_id` AND `source_verified === true` (the marker the runtime sets ONLY after the source session clears its quality gate) — so an arbitrary hand-supplied `quantity` with no verified provenance is REFUSED. Enforced at ALL THREE layers: the JSON-Schema `allOf`/`if-then`, the Zod `.superRefine` in `src/validators/v1/usage-event.ts`, and the Pydantic `model_validator` in `python/.../models.py`. `api_call` is the lone exempt meter (the leaf action has no gated parent session). The spec's original "ZERO hand-validators needed" claim is DELETED.
  - **C3 — no heterogeneous rollup** (DR-103 C3 B6.1, STRUCTURAL): the `meter` enum is HETEROGENEOUS and the `unit` is mixed across meters; a consumer MUST NOT `SUM`/aggregate `quantity` across distinct `(meter, unit)` pairs into one scalar. The defense is structural ABSENCE — there is NO rolled-total field on the row by construction — backed by a consuming-surface test (`src/entities/usage-event.test.ts`) that asserts no cross-dimension scalar is representable. `quantity` is a COUNTED action, never an assigned utility/weight/score (DR-103 epic Rule 1).
  - **`meter` enum CLOSED + freezes at first production signature** (DR-103 D1 B1.4): the closed pricing enum (`api_call`/`eval_run`/`skill_invocation`/`judge_decision`/`gate_evaluation`/`report_render`) and the entity NAME both FREEZE at the first production-Rekor signature (there is NONE in this PR; widening after is a /v2 trigger). `dashboard_render` is intentionally ABSENT (a predicate body, not a lifecycle metering entity). CMO dissent preserved (`usage_events` is a billing name); the rename-before-production-sign debt is bound in DR-103.
  - **`tenant_id` is optional-NOT-nullable, byte-identical to the precedent** (DR-103 D2 / deferral-G, `bd_000-projects-k0fj`): omitted from `required`, an explicit `null` rejected — matching `EvalSpec`/`EvalRun`/`SkillSnapshot`/`SkillVersion`. The reservation is a TESTED invariant in `deferral-specs.test.ts`. An absent tenant is a first-class single-tenant/global state, never pooled into a cross-tenant aggregate (DR-103 D2 B2.2).
  - **NO production-Rekor signing is wired** — a UsageEvent rides INSIDE the `extensions` field of an EvidenceStatement; it does NOT become a gate-result/v1 statement (those are pinned to `GateResultV1`). Predicate URIs stay at `evals.intentsolutions.io` only, never `labs.*`.

### Changed

- **Canonical entity count advanced 14 → 16 by the two DR-103 D1 entities `UsageEvent` + `HumanReview`** (`lineage: dr-103@d1`, DR-103 D1 B1.5 amendment-coherence binding) — `src/entities/index.ts` header, `schemas/v1/index.json`, `src/__tests__/schemas.test.ts` count assertions (schema files 20 → 22; entity schemas 14 → 16), `python/tests/test_parity.py` exported-model count (18 → 20), and the repo `CLAUDE.md` entity-count prose, all corrected together so no canonical record contradicts the count. **Merge-order note (DR-103 D1 B1.5):** DR-103 D1 ratified TWO net-new entities — `UsageEvent` (PR [#73](https://github.com/jeremylongshore/intent-eval-core/pull/73)) and `HumanReview` (PR [#74](https://github.com/jeremylongshore/intent-eval-core/pull/74)), both branched off the same `main` at 14 entities. Each PR independently takes the count 14 → 15 in isolation; the canonical set settles at **16** once BOTH land (PR #73 merged first; this reconciliation lands #74 on top). Per DR-103 D1 B1.5 ("the council does NOT ratify a specific integer; whatever the verified live count is, every canonical record asserts the SAME corrected number in the landing PR"), no fixed ordinal is hard-claimed for either entity — the second merge (#74) resolves the shared `index.json` registration + the `schemas.test.ts` file/entity-count assertions to **22 files / 16 entities**.

- **Version-ordering invariant `V ≤ C ≤ K` formalized in the kernel test corpus** (`schemas/authoring/version-ordering-invariant.v1.json` + `src/validators/v1/authoring/cross-schema/version-ordering-invariant.ts` + `src/__tests__/version-ordering-invariant.test.ts`; bd `bd_000-projects-3bcr`; lineage: dr-044@d-sak-1) — part of the continuous-spec-compliance machinery (the kernel as single source of truth, intent-eval-lab doc 045-RR-LAND). V = VENDOR = the upstream-base layer version; C = CONSUMER = the is-overlay layer version; K = KERNEL = the published composition version (= `schemas/authoring/<family>/index.json#version`). The invariant asserts the kernel never lags the consumer and the consumer never lags the vendor (`V ≤ C ≤ K`), which holds by construction: the overlay is monotonic-additive over the base (DR-044 D7 ⇒ V ≤ C) and the composition publishes the overlay (⇒ C ≤ K). A pure SemVer-2.0.0-precedence comparator + the `versionOrderingViolations` predicate are unit-tested against the 4 corpus cases (valid ordering / C>K / V>C / V=C=K equality), and every live authoring family declared in the catalog is asserted to satisfy the invariant AND to agree with its live `index.json#version` (no drift). **Strictly additive — no schema bytes changed** (the catalog is a data sibling of `cross-schema-invariants.v1.json`, not a watched contract file; authoring/v1 stays byte-frozen at v0.4.1).
- **Per-chamber kernel isolation gate** (`scripts/check-chamber-isolation.ts`; bd `bd_000-projects-3kye.4`; lineage: dr-049@d-sak-1) — machine-enforces DR-049 D-SAK-1 (CTO ask b+c + CSO binding): the runtime (`schemas/v1`) and authoring (`schemas/authoring`) chambers keep INDEPENDENT `$schemaVersion` lanes and a separate signing trust root. Asserts (a) no chamber `index.json` carries a shared `schemaVersion` field, (b) no authoring `index.json` carries a predicate-signing field (`signing_mode` — runtime MAY; authoring is a deterministic lint, never a signed attestation), and (c) no authoring schema `$id`/`$ref`/`$comment` resolves to a runtime predicate / signing trust root. Wired as `pnpm run check:chamber-isolation` into `pnpm run check` + CI, complementing the predicate-namespace host gate. Strictly additive — no schema bytes changed (authoring/v1 stays byte-frozen at v0.4.1).

## [0.8.0] - 2026-06-19

### Added

- **`SkillVersion` — the 14th canonical entity, added by DR-028 T1 DISCRIMINATOR** (`lineage: dr-028@t1`; bd `bd_000-projects-brij` + boundary-doc children `brij.1`/`brij.2`). The kernel's refinement-lineage record for a skill — the entity the Skill Refiner appends to as it accepts edits. **SEPARATE from `SkillSnapshot`** (DR-028 T1, ISEDC Session 7): `SkillSnapshot` (§ 2.9) content-addressed-pins a skill's source state; `SkillVersion` captures the refinement LINEAGE. **No breaking changes — net-new entity; the one-way-door is the @core publish.** The footprint mirrors the `SkillSnapshot` entity exactly: `schemas/v1/skill-version.schema.json` (`$id: https://github.com/jeremylongshore/intent-eval-core/schemas/v1/skill-version.schema.json`, `additionalProperties: false`), the hand-authored TS interface `src/entities/SkillVersion.ts` + `SkillVersionKind`, the hand-authored Zod validator `src/validators/v1/skill-version.ts` + `_generated/skill-version.ts` codegen reference, `index.json` registration (`kind: entity`), the Python Pydantic mirror (`python/.../_generated/skill_version_schema.py` + `models.py`/`__init__.py` re-export under the canonical name `SkillVersion`), and golden fixtures + AJV/Zod parity tests (the schema-file count bumps 19 → 20, the entity count 13 → 14).
  - **Field set = the DR-028 T1 ratified shape** (lines 86–93 + P0-RATIFY-5 line 270): `id` (`Uuidv7`, the `skill_version_id` the predicate references), `skill_id` (`KebabSlug`, mirrors SkillSnapshot), `version_kind` (CLOSED enum `edit|revert|restore` — the **load-bearing signable discriminator** per DR-028 T1 line 90), `parent_version_id` (`Uuidv7`, **nullable** for a root version — references the prior SkillVersion in the lineage, NOT an FK to SkillSnapshot, DR-028 T1 line 91), `source_snapshot_hash` (`Sha256Prefixed`), `refiner_strategy_id` (CISO signed-manifest mechanism-traceability binding, P0-RATIFY-5), `created_at` (`Rfc3339`), `created_by` (`ActorIdentity`), and the reserved-additive `tenant_id?` (deferral-G, mirroring SkillSnapshot).
  - **`source_snapshot_hash` is a REFERENCE, NOT a foreign key** (DR-028 T1 line 92) — a READ-ONLY content hash of the SkillSnapshot at the moment of refinement. There is **no enforced relational integrity**; the SkillSnapshot it names need not exist in any table the kernel knows about. The CTO's "orthogonal-no-FK" fallback is folded into the discriminator path exactly here. Typed `Sha256Prefixed` identically to the `skill-refiner-pass/v1` predicate body's `source_snapshot_hash`, and `id`/`parent_version_id` typed `Uuidv7` identically to the predicate's `skill_version_id`/`parent_version_id` — so the already-shipped predicate's references align with this entity (a test asserts the valid fixtures share IDs).
  - **NO state machine + status/signing fields are DEFERRED** per the DR-028 T1 binding minority constraint (lines 105/108): "Phase C ships entity + discriminator + `parent_version_id` only ... state-machine formalism deferred ... authored as a SECOND DR in v0.4.0 — not now." So `SkillVersion` ships WITHOUT a lifecycle `TransitionMap` and WITHOUT the P0-RATIFY-2 fields (`status`, `signing_mode`, `rekor_log_index`, `pending_production`, `retry_after`, `signing_downgrade_reason`) + the `rekor_log_index iff signing_mode='production' AND status='active'` cross-field invariant. Adding them later is additive; pre-committing them into a signed shape now would be the irreversible mistake (one-way-door discipline). The minimal lineage-record shape is the safe shape to publish first.
- **`skill-refiner-pass/v1` in-toto predicate body — minted staging-first by Class-1 ADR DR-082** (`lineage: dr-082@2026-06-17`; bd `bd_000-projects-0r8m.3`). The signed attestation the Skill Refiner emits when a real SkillVersion clears the `@j-rig/refiner-core` acceptance gate (significant Pareto-dominance on the behavioral dimension + non-regression on every named dimension, one-sided z-test at the stated α). **ADDITIVE** — net-new predicate URI per § 7.2 backward-compat; no breaking changes, no v1 contract changed. The footprint mirrors the v0.2.0 additive staging-predicates (retraction/v1 + dashboard-render/v1): `schemas/v1/skill-refiner-pass.schema.json` (`$id: https://evals.intentsolutions.io/skill-refiner-pass/v1.schema.json`, `additionalProperties: false`), `src/predicates/skill-refiner-pass-v1.ts` (body TS type + `SKILL_REFINER_PASS_V1_URI` + in-toto Statement wrapping), the Zod validator `src/validators/v1/skill-refiner-pass-v1.ts`, `index.json` registration with `signing_mode: sigstore_staging`, the Python Pydantic mirror (`python/.../_generated/skill_refiner_pass_schema.py` + `models.py` re-export), and golden fixtures + AJV/Zod/tsd parity tests.
  - **Signed body = the DR-082 Q2 determinant set** (the fields a verifier needs to independently re-derive the accept decision; strip any one and the PASS is unfalsifiable): `verdict` (closed `accept|reject`), `reason[]` (non-empty), `refiner_strategy_id` (DR-028 mechanism-traceability binding), the SkillVersion provenance triple `skill_version_id` + `parent_version_id` + `source_snapshot_hash`, `eval_set_ref` (`hash` + `version` + `lineage_id`), `edit_proposal_hash`, the gate determinants `behavioral_delta` + `named_dimension_deltas[]` + `alpha` + `test_statistic_kind` (const `one-sided-z`). OPTIONAL: `cost_record_ref`, `replay_fidelity_level`, `signing_downgrade_reason`. Provenance bulk (transcripts, diff prose, dashboard metadata) stays OUT of the signed body, referenced by hash via the EvidenceBundle side-channel.
  - **FLAT URI, no `/authoring/` segment** (DR-082 Q1) — chamber isolation lives in the separate signing trust root + `$schemaVersion` lane + file tree, never the URL string. Passes `check:predicate-namespace`.
  - **in-toto wire discipline mirrors gate-result/v1 exactly** (DR-082 Q4) — the in-toto `subject[].digest.sha256` binds to `result_snapshot_hash` (post-edit output, bare `sha256`, per DR-085 D4 — see ### Changed; Statement-layer enforcement is a tracked follow-up, issue #60); each row independently verifiable; no top-level bundle signature; no bespoke envelope.
  - **SkillVersion-by-id-not-entity** — the provenance triple references the SkillVersion (DR-028 14th entity) by the kernel's EXISTING `Uuidv7` + `Sha256Prefixed` primitives; it does NOT define a SkillVersion kernel entity (DR-028 one-way-door).
  - **Staging-only (`signing_mode: sigstore_staging`)** — runs in `sigstore_staging` until ALL FOUR DR-082 Q3 production triggers hold, AND-gated (SPEC.md normative section lands · DNSSEC/CAA green on `evals.intentsolutions.io` · the authoring chamber's SEPARATE signing trust root provisioned-and-live per DR-081 · ≥1 REAL SkillVersion clears the behavioral gate on a frozen signed eval-set). No production-Rekor signing is wired.
- Evidence Bundle predicate compatibility policy (forward/backward/mixing/deprecation rules) MUST land before first prod-Rekor anchor — bd `bd_000-projects-uprg` (P0).

### Changed

- **DR-085 pre-release corrective decisions (D3/D4/D5) — one-way-door fixes applied before v0.8.0** ([ISEDC corrective council, 7-0](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/085-AT-DECR-isedc-kernel-onewaydoor-correction-2026-06-17.md)). These correct the still-`[Unreleased]` `SkillVersion` + `skill-refiner-pass/v1` shapes above; **where they conflict, this block governs** — notably it supersedes the `Sha256Prefixed` hash typing and the original `source_snapshot_hash`/subject-digest semantics described above.
  - **D3 — lineage integrity + parent nullability.** `SkillVersion` gains a self `content_hash` and a `parent_content_hash` (tamper-evident lineage anchor; `null` iff root). The hash alphabet for `content_hash`/`parent_content_hash`/`source_snapshot_hash` is now **bare `sha256`**, aligned byte-for-byte to `SkillSnapshot.combined_sha` (the earlier `Sha256Prefixed` typing left the entity↔snapshot join unresolvable). The `skill-refiner-pass/v1` `parent_version_id` is now **nullable**, so a root `SkillVersion` emits a valid pass without forging a parent.
  - **D4 — semantic disambiguation + label.** Added `result_snapshot_hash` (the POST-EDIT output snapshot) to the predicate; `source_snapshot_hash` now means the PRE-EDIT input consistently on both entity and predicate (it previously meant opposite things on each side). The staging `signing_mode` label is **`sigstore_staging`** (`ln` retired).
  - **D5 — three-layer enforcement of signed cross-field invariants.** `verdict==='accept' ⇒ every named_dimension_deltas[].non_regressed === true`, and `version_kind ∈ {revert,restore} ⇒ parent_version_id !== null`, are now enforced at JSON-Schema (`if/then`) + Zod (`superRefine`) + Pydantic (`model_validator`) — previously asserted in prose but enforced nowhere. Python optional-not-nullable parity fixed (`tenant_id`/`cost_record_ref`/`replay_fidelity_level`/`signing_downgrade_reason`). Negative fixtures (accept+regressed, revert/restore-on-root) wired as expected-rejections.
  - The deferred `status`/`signing_mode`/`rekor_log_index` fields (DR-028 T1 line 105 vs P0-RATIFY-2) stay deferred until the authoring signing root is provisioned (DR-082 trigger 3); recorded in DR-085 D1.

## [0.7.0] - 2026-06-16

The **polyglot kernel** release. The same canonical contracts now ship as npm `@intentsolutions/core` (Zod validators + JSON Schemas) AND PyPI `intent-eval-core` (Pydantic v2 models), version-locked — and six audit-deferred kernel specs are locked additively. SemVer MINOR.

### Added

- **Python distribution: Pydantic v2 models generated from the kernel JSON Schemas** (#52), published to PyPI as `intent-eval-core` with sigstore-python keyless signing. The kernel is now **polyglot** — the same canonical contracts ship as npm `@intentsolutions/core` (Zod validators + JSON Schemas) AND PyPI `intent-eval-core` (Pydantic v2 models), version-locked (`scripts/check_version_lockstep.py`: `package.json` ↔ `python/pyproject.toml` ↔ `__init__.__version__`). Tagging `v0.7.0` publishes BOTH (npm with provenance, PyPI sigstore-python signed — first-ever PyPI release).
- **Python (Pydantic v2) distribution under `python/`** (#52, epic iec-E08; children E08a codegen / E08b validators / E08c PyPI / E08d sigstore-python). The kernel now ships a Python distribution so consumers can `pip install intent-eval-core` and get the SAME contracts the TypeScript side exposes as Zod validators + JSON Schemas, here as **Pydantic v2 models** (LLM-harness lab, agent-runtime sandbox, `validate-*` emit-evidence retrofits). Mirrors the audit-harness polyglot pattern (npm + PyPI, all signed).
  - **Codegen pipeline** (E08a): `scripts/codegen_pydantic.py` runs `datamodel-code-generator` (pinned `0.25.9`) over `schemas/v1/*.json` → `python/src/intent_eval_core/_generated/` (reference output; never imported directly — same discipline as the Zod `_generated/`). A preprocessing pass normalizes the predicate schemas' absolute `$ref`/`$id` (`evals.intentsolutions.io`, `github.com/...`) to relative so the generator resolves them locally (AJV resolves against each schema's `$id` base; we collapse to relative — both reach the same `_common.schema.json#/$defs/...`). `pnpm run codegen:pydantic` regenerates; `pnpm run codegen:pydantic:check` is the byte-identical idempotency gate (CI-gated, like the Zod codegen).
  - **Canonical model surface** (E08b): `python/src/intent_eval_core/models.py` re-exports the 13 entity + 3 predicate-body models under clean names (`GateResultV1`, `EvalSpec`, …) and layers hand-written Pydantic `model_validator`s for the `allOf`/`if-then` conditional rules the generator cannot express — the exact Python mirror of the Zod `.superRefine()` blocks (gate-result/v1's "advisory requires advisory_severity", "fail/advisory/error requires a non-empty reason", deferral-D coverage_detail membership). `extra="forbid"` (closed-world), enums, and `constr` patterns come from the generated structural floor.
  - **Parity tests** (E08b): `python/tests/test_parity.py` runs the SHARED golden fixtures (`tests/fixtures/v1/`, the same set the TS/AJV suite consumes) through the Python models and asserts identical accept/reject behavior — including the Blueprint B cross-entity invariants (enum non-crossing, MM-7 accepted by FailureTaxonomy but rejected by MatcherMap, subject-name regex, nullable prereg hash) and the `oneOf` assertion union. Wired into a dedicated `.github/workflows/python.yml` lane (py3.10–3.12). Version-lockstep gate (`scripts/check_version_lockstep.py`, also in `pnpm run check`) keeps `package.json` ↔ `pyproject.toml` ↔ `__init__.__version__` in agreement.
  - **PyPI publish leg, wired-but-dormant** (E08c/E08d): `release.yml` gains a tag-only `publish-pypi` job — tag-pinned checkout (`ref: ${{ github.ref }}`, CISO reproducible-from-tag invariant), build wheel+sdist, sigstore-python keyless signing (Fulcio OIDC + Rekor), then `twine upload dist/*.whl dist/*.tar.gz` (NOT `dist/*` — the `.sigstore` bundles are attached to the Release, not uploaded to PyPI), guarded on `secrets.PYPI_TOKEN` so it no-ops until the maintainer pushes the first tag. Package name `intent-eval-core` (pending maintainer confirmation). No schema change — this entry is the governing changelog record.
- **Six audit-deferred kernel specs LOCKED additively** (#47, `lineage: blueprint-b@7.4`; deferrals bd `bd_000-projects-{gzgj,ra9a,21re,9xyk,84li,k0fj}`). The shapes Blueprint B (intent-eval-lab `012-AT-ARCH-platform-runtime-blueprint.md`) named-but-deferred are now locked. Every lockup is **additive + backward-compatible** per Blueprint B § 7.2 — existing v1 rows/fixtures stay valid, no predicate-URI bump:
  - **deferral-A — `AssertionExpression` typed-class enum** (§ 2.1; bd `bd_000-projects-gzgj`): the previously-`unknown` assertion is now a discriminated union — named v1 classes (`output-equals` / `output-contains` / `output-matches` / `schema-conforms` / `judge-verdict` / `matcher-satisfied`) plus an open `extension: true` slot. Per-class `target` payload stays `unknown` (refined per engagement at the validator layer). `ASSERTION_CLASSES` runtime tuple + `AssertionExpressionSchema` Zod + `eval-spec.schema.json` `assertions[].items` oneOf. Adding a NAMED class still needs a Class-2 ISEDC pair DR.
  - **deferral-B — `MatcherInputPattern.structural` payload** (§ 2.3; bd `bd_000-projects-ra9a`): the wholly-undefined structural variant is locked as `StructuralMatcher` — a `mode: 'all'` conjunction of path-anchored `StructuralConstraint`s (`{ path, op, value? }`) over the candidate's parsed tree, with the closed `StructuralOp` set (`exists`/`absent`/`equals`/`type-is`/`matches`/`length-equals`). `STRUCTURAL_OPS` tuple + `StructuralMatcherSchema` Zod + `matcher-map.schema.json` structural-variant lockup (was `additionalProperties: true` + undefined `matcher`).
  - **deferral-C — `ScoringConfig` weights/tiebreaker** (§ 2.1; bd `bd_000-projects-21re`): the `weighted` rule's per-unit weights are now NAMED (`weight_dimension` ∈ {matcher, mm-class, judge} + `weights: [{ key, weight }]`) and an exact-tie `tiebreaker` (`fail-closed` / `fail-open` / `first-listed`) is added — all OPTIONAL, so `majority`/`unanimous` specs are unchanged. Ship/no-ship THRESHOLDS stay OFF the kernel surface per § 7.6 (consumer-side `tests/TESTING.md`); the deferral REINFORCES that separation rather than importing thresholds.
  - **deferral-D — `gate-result/v1` coverage-element shape** (§ 7.4 line 807; bd `bd_000-projects-9xyk`): the `coverage` array element type is LOCKED as `string` (forever, for backward-compat), and the "richer per-dimension metadata" lands as a SEPARATE OPTIONAL `coverage_detail: CoverageDimensionDetail[]` companion (`{ id, status, skip_reason?, threshold?, observed? }`). A validator-layer cross-field invariant enforces that every `coverage_detail` id is a member of the matching `coverage` array. Additive per § 7.2 — the predicate URI is untouched.
  - **deferral-E — `ToolInvocationError.enum_class` registry** (§ 2.11; bd `bd_000-projects-84li`): the registration PATTERN is locked — a kernel index of cross-cutting classes (`KERNEL_ERROR_CLASSES`: `network.timeout`, `provider.rate_limited`, `tool.crashed`, …) plus a `<domain>.<condition>` format (`ERROR_CLASS_PATTERN`) every tool-defined class registers under. `enum_class` stays an OPEN string — the registry constrains the CONVENTION, not the type. `isKernelErrorClass` / `isWellFormedErrorClass` guards + `_common.schema.json#/$defs/errorClass` pattern.
  - **deferral-G — `tenant_id` reservation** (§ 7.2; bd `bd_000-projects-k0fj`): an OPTIONAL `tenant_id?: Uuidv7` slot is reserved on `EvalSpec`, `EvalRun`, and `SkillSnapshot` so a future multi-tenant deployment does not force a consumer-side migration. The kernel reserves the SLOT only — tenant-isolation SEMANTICS remain out-of-scope for v1 (deferred to a future DR); single-tenant v1 rows simply omit it.
- **ID + event-ID standards (`primitives.ts`)** (#44, epic iec-E06; bd `bd_000-projects-r1u`). The kernel now owns the ID/event-ID STANDARD — what a valid id LOOKS LIKE and how lineage chains compose — without GENERATING one (generation is a clock read + SHA-256 hash, runtime execution forbidden by `FORBIDDEN.md` + `kernel-no-runtime-deps`; the UUIDv7/event-id GENERATORS are rescoped to a runtime producer). New pure, dependency-free exports on the main entry: recognition patterns (`UUIDV7_PATTERN`, `SHA256_PATTERN`, `SHA256_PREFIXED_PATTERN`), type guards (`isUuidv7`/`isSha256`/`isSha256Prefixed`/`isEventId`), safe brand-or-null helpers (`asUuidv7`/`asSha256`/`asSha256Prefixed`/`asEventId`) replacing the unchecked `value as Uuidv7` pattern, the deterministic-derivation `EVENT_ID_CONTRACT` (`evt-<sha256-hex>`, the pin that lets every producer derive the SAME id for replay determinism) + `EventId` brand, and the lineage-chain helpers (`LineageEdge`/`LineageDefect` types, `ancestorChain` parent→child resolution, `validateLineage` cycle/self-parent/missing-parent detection). No `schemas/` change, no new top-level file, no boundary edit — lives in the `primitives.ts` leaf.
- **Shared lifecycle-state-machine semantics (`src/state-machines/semantics.ts`)** (#44, epic iec-E05; bd `bd_000-projects-aft`). All 13 canonical entities already export a `TransitionMap<S>`; this adds the shared SEMANTICS the epic calls for, generic over any map (so the future retry/rollback/promotion machines are covered the moment they declare a map): `assertTransition` (throwing counterpart to `canTransition`, with `IllegalTransitionError`), `terminalStates`/`isTerminal`, `reachableStates`/`unreachableStates` (forward-closure dead-state detection), `validateTransitionMap` (the E05d structural-integrity harness counterpart — flags unknown-target/self-loop/duplicate-target), and `toMermaid` (the E05a `stateDiagram-v2` "visualizer", pure string, no I/O). Part of the `state-machines/` leaf layer — imports only `./types.js`, no entity, no npm package.
- **Retry / rollback / promotion lifecycle maps (`src/state-machines/lifecycle-maps.ts`)** (#45, epic iec-E05; bd `bd_000-projects-aft`; children E05b `bd_000-projects-h99` retry+backoff, E05c `bd_000-projects-f4x` rollback+promotion). Blueprint B § 3 (intent-eval-lab `012-AT-ARCH-platform-runtime-blueprint.md`) enumerates four formal machines; the EvalRun machine already shipped (`entities/EvalRun.ts`) and the shared semantics shipped (above). This declares the remaining THREE cross-cutting policy machines as concrete `TransitionMap<S>` instances over the shared-semantics layer: `retryTransitions` (`pending_backoff`/`retrying`/`succeeded`/`exhausted`/`dead_lettered`) with the pinned `RETRY_BACKOFF_POLICY` constants (`initial_delay_ms`/`backoff_factor`/`max_delay_ms`/`max_retries`/`max_retries_hard_cap`) and the `DEAD_LETTER_REASONS` set + `isDeadLetterReason` guard; `rollbackTransitions` (`pending`→`executing`→`verifying`→`completed`/`failed`); `promotionTransitions` (`candidate`→`advisory`→`approved`→`promoted`, with the `isedc_suspension` "any in-flight state → `suspended_for_review`" hook). Pure plain-data — the kernel SAYS the schedule/transitions, it does not sleep, read a clock, or draw jitter (runtime execution, forbidden — those live in the runtime producer). Part of the `state-machines/` leaf layer — imports only `./types.js`, no entity, no npm package.
- **ID + event-ID invariants doc (`000-docs/010-AT-STND-id-and-event-id-invariants-2026-06-13.md`)** (#45, epic iec-E06; bd `bd_000-projects-r1u`). The "documented invariants land in `000-docs/`" deliverable for the ID/event-ID standard: enumerates the ID-format, event-ID (uniqueness/determinism/ordering), and lineage invariants the kernel guarantees, and pins the kernel-vs-runtime boundary — the kernel owns the recognition + lineage-composition standard + the `EVENT_ID_CONTRACT` derivation PIN, while UUIDv7 generation and the SHA-256 event-ID digest are rescoped to a runtime producer (clock read + hash = runtime execution, forbidden by `FORBIDDEN.md`).
- **OTel semantic-conventions pin for the runtime events** (#42, `lineage: blueprint-b@4.3`; Gregg finding #2; bd `bd_000-projects-9pi3`). New canonical naming authority at `schemas/v1/otel-attributes.yaml` pinning the attribute names for the OTel runtime events Blueprint B (intent-eval-lab `000-docs/012-AT-ARCH-platform-runtime-blueprint.md`) § 4.3 enumerates — `runtime.dedup`, `replay.verdict`, `replay.input.drift`, `bundle.emission.refused`. Blueprint B § 4.3 locks the event CATEGORIES and names the events but DEFERS the per-attribute names (to the lab's iel-E12 `020` taxonomy, forward-ref); without a pin, the five emitters (j-rig, audit-harness, intent-rollout-gate, lab tests, the kernel) would drift on key spelling (`eval_run_id` vs `evalRunId` vs `run.id`) the moment two of them emit the same event independently. The yaml picks ONE OTel-idiomatic dotted-lowercase form per attribute (`eval.run_id`, `bundle.predicate_uri`) and pins each event's full attribute set with types + requirement level + closed enums (replay verdict, drifted-field, refused-contract). The TypeScript projection ships at the new opt-in subpath `@intentsolutions/core/otel/v1` (`src/otel/v1/`): named attribute-name constants + per-event attribute-set maps + closed-enum literal unions, all pure literals (no npm imports, no other-`src/` imports). A drift guard (`src/otel/v1/__tests__/attributes.test.ts`) parses the yaml and asserts the constants and yaml keys match bidirectionally. Blueprint B § 7.2 binds the paired normative 'must emit' attribute list on the lab side, citing this yaml as the spelling source; § 7.2 also forbids an OTel attribute namespace under `labs.intentsolutions.io` — these keys carry no domain. `FORBIDDEN.md` § Axis 2 gains the `src/otel/` allowed-src subpaths; `package.json` gains the `./otel/v1` export. The yaml is NOT a `changelog-observance`-watched schema file (not `*.schema.json` / authoring base / overlay / index), so this entry is the governing changelog record.
- **Cross-schema invariant catalog + kernel predicate helpers** (#41, implements plan 033 § 14.B; `lineage: dr-044@d-sak-1`). New machine-readable normative register at `schemas/authoring/cross-schema-invariants.v1.json` cataloging the 7 dependency-edge invariants over the 6 authoring contracts (§ 14.B.1 edges, § 14.B.2 catalog, § 14.B.3 routing): each carries `{id, statement, edge, enforced_at, severity, class}`. The one kernel-checkable ADVISORY invariant `INV-ALLOWED-DISALLOWED` (allowed-tools ∩ disallowed-tools = ∅) ships as a WARNING-level cross-field helper in `src/validators/v1/authoring/cross-schema/cross-schema-invariants.ts` — deliberately NOT folded into the byte-frozen `SkillFrontmatterSchema` (advisory routing per § 14.B.3 must not block parse). The 6 STRUCTURAL invariants resolve across artifacts and are enforced in the deep validators named in `enforced_at`; the kernel exports one typed predicate-helper per invariant (DI'd child-validator descent) for a deep validator to import. The cross-artifact descent wiring into `validate-plugin` / `validate-marketplace` is the explicitly-scoped REMAINDER (not built here).
- **6767-h COVERAGE MAP + three CI gates** (#41, #43, implements plan 033 § 14.2; `lineage: dr-044@d-sak-1`). New trace artifact `schemas/authoring/v1/6767h-coverage-map.json` — the § 14.2.1 "third value" — maps every field of the composed `skill-frontmatter` authoring contract (the walking skeleton) to its provenance: 6 `anthropic-spec-derived` rows (each cites a real `6767h_section` from the vendored heading inventory `schemas/prose-anchors/6767-h.headings.json` + an `anthropic_doc` URL) and 8 `is-only-extension` rows (each carries `category` + `rationale` + `upstream_convergence_trigger`). The map was then extended to all six authoring contracts (#43). Three new gates wired into `pnpm run check` + `.github/workflows/coverage-map-gates.yml` (§ 14.2.3): `check:coverage-map` (completeness — every composed field has an entry, no stale rows; bidirectional), `check:coverage-map-prose-anchors` (EXTENDS the PR #37 prose-anchor gate — REUSES its `loadInventory`/`resolves` machinery to validate the map's structured `6767h_section` citations against the same inventory the #37 `$comment` gate uses), and `check:is-extension-rationale` (every IS-only extension carries a non-empty rationale + convergence trigger). Coverage-map JSON is NOT a byte-frozen `authoring/v1` artifact and is NOT a `changelog-observance`-watched schema file (not `*.schema.json` / base / overlay / index), so this entry is the governing changelog record. `tsconfig.json` gains `allowImportingTsExtensions` (scripts-only typecheck; overridden off in `tsconfig.build.json` for emit) so gate #2 can import the #37 resolver as the `--experimental-strip-types` runtime requires.

### Fixed

- **`authoring/v2` generated Zod mirrors the schema's `minLength: 1`** (#51) — restores ajv ↔ Zod parity for the v2 contracts.

### Changed

- **CI hardening lanes** — vendored-config lint lane (`lint.yml`: yamllint + actionlint + markdownlint, #48), advisory typos spell-check lane (#49), `lefthook.yml` git-hooks config (#50), and a tailnet ntfy CI-failure alert (#46).

## [0.6.0] - 2026-06-13

The **authoring/v2 five-contract family** release plus two new CI gates. SemVer MINOR.

### Added

- **`authoring/v2` five-contract family** (#39, implements DR-062): `mcp-config`, `plugin-manifest`, `agent-definition`, `hook-config`, `marketplace-catalog` — v2 upstream-bases regenerated from the lab's captured projections (documented fields only, upstream requiredness, upstream wire forms); every IS narrowing/extension relocated to the v2 is-overlays with convergence triggers; pure-`allOf` compositions; codegen validators + fixture corpora. `authoring/v1` remains byte-frozen. Per-contract detail is canonical in `schemas/authoring/v2/CHANGELOG.md`.
- **Prose-anchor validity gate** (#37): vendored 6767-h heading inventory + `check-prose-anchors` CI workflow failing the build on dangling `$comment` citations.
- **Changelog-observance gate** (#38): any `schemas/` change without a same-PR governing-CHANGELOG entry (with lineage reference) fails CI.

### Fixed

- `ScoringConfigSchema` mirrors the open-world JSON Schema (`.strict()` → `.passthrough()`); NORMATIVE `gate_reasons` non-empty rule for `{fail, advisory, error}` now enforced in both the JSON Schema and the Zod validator (#36).
- Predicate-namespace gate scans the whole `schemas/authoring` family; byte-freeze test covers all seven v1 authoring validator sources (#36).

## [0.5.0] - 2026-06-11

The **STRICT v2 authoring fork** (#35). Lands `schemas/authoring/v2/skill-frontmatter` — the strict IS-marketplace contract that closes the 4 CCP-shadow frontmatter gaps — as a fresh, self-contained, **immutable fork** of v1 (copy-then-tighten, zero `$ref` into v1). Purely **additive**: a new export subpath `./schemas/authoring/v2/*` + `./validators/v1/authoring/v2`; no v1 import-meaning changes. SemVer MINOR. DR-049 + the CCP kernel-shadow finding. Lifecycle **SHIPPED-INTERNAL** (not canonical yet — canonical-promotion is gated on the DR-049 recall eval + corpus migration).

### Added

- **`schemas/authoring/v2/` STRICT authoring family** (#35) — `skill-frontmatter` ALONE is forked to v2 (the other 5 contracts stay at v1/SHIPPED-INTERNAL untouched, per DR-049 D-SAK-1: the permanent structure governs, it is not a clock to author all six). The v2 tree is a full self-contained mirror: `marketplace-tier.schema.json` (3 fold tightenings), `upstream-base/skill-frontmatter.v1.json` (byte-copy of v1 base modulo `$id`), `is-overlay/skill-frontmatter.v2.json` (v1 overlay + scoped-Bash narrowing), the composed `skill-frontmatter.schema.json` (pure `allOf` of the 3 v2 layers), `index.json`, `CHANGELOG.md`, and a non-normative `MIGRATION.md`. **Zero `$ref` into v1** — a `$ref` back into the frozen v1 family would let a future v1 patch silently mutate v2 and would make a stricter v2 fold inexpressible. Importable as `@intentsolutions/core/schemas/authoring/v2/<name>.schema.json` and via the Zod barrel `@intentsolutions/core/validators/v1/authoring/v2`.
- **The 4 v2 tightenings vs frozen v1** (each catches the kernel up to the CCP prose validator `validate-skills-schema.py`):
  - **Scoped-Bash** (is-overlay NARROW) — `allowed-tools` rejects a BARE unscoped `Bash` token in BOTH the string and array forms; only `Bash(scope:*)` is accepted (`Bashful` and any non-Bash token are fine). **Structurally JSON-Schema-expressible** (string-form negative `pattern` with token-boundary anchoring + array-form `not contains const`) — proven against ajv strict mode, so a plain ajv consumer AND the CCP kernel-shadow enforce it with **no Zod-only carve-out**. An `x-scoped-tool: "Bash"` annotation drives the matching Zod check for fold agreement.
  - **Shell-substitution widen** (securityChecks fold) — `description` rejects `$(` and backticks in addition to `${` and XML tags.
  - **Reserved-name hardening** (securityChecks fold) — `name` additionally rejects any name whose lowercase contains `claude` or `anthropic` as a SUBSTRING (per-letter char-class pattern; ECMA-262 has no `(?i)` inline flag). This is a genuine NEW rule, not a v1 bug: v1's exact-word enum (`skill`/`claude`/`anthropic`/`mcp`/`plugin`/`agent`) was a deliberate, internally consistent design that PASSED `claude-reflect`; the CCP prose validator (L1706) rejects the substring, so v2 adds the conjunct on top.
  - **Description cap 1024** (disclosureMarkers fold) — token budget lowered 1536 → 1024 chars (the agentskills.io documented soft cap + the CCP prose-validator ERROR cap).
- **Codegen parameterized by authoring family** (`scripts/codegen-authoring.ts`) — `ContractSpec` gained a typed `version: 'v1' | 'v2'` field; the schema-dir / validator-dir / overlay-file / header-path resolution derive from it, and a runtime write-guard refuses to emit any path under the frozen `schemas/authoring/v1/` tree (a v2-misroute-into-v1 guard). The codegen gained a keyword-driven scoped-tool emit path (feature-gated to the exact `x-scoped-tool` + `allOf[string|array]` shape, mirroring the existing kyh9 `x-mutually-exclusive-fields` carve-out pattern), generating `src/validators/v1/authoring/v2/skill-frontmatter.ts`. **The v1 generated output is byte-identical** — adding the v2 family does not perturb v1 codegen.

### Changed

- **v1 BYTE-FROZEN at `0.4.1`** — `schemas/authoring/v1/**` + `src/validators/v1/authoring/{skill-frontmatter,marketplace-tier}.ts` are byte-frozen and machine-enforced by a new test (`src/__tests__/authoring-v1-frozen.test.ts`) that git-diffs every frozen path against the `v0.4.1` tag and fails on any change. v1 stays the looser PUBLISHED contract (it accepts bare `Bash`, 1025–1536-char descriptions, `claude-reflect`, and `$(...)`/backtick descriptions forever).

### Security

- **Verification** — `pnpm run check` fully green: codegen idempotency (v1 + v2), predicate-namespace isolation, **DR-049 rubric-floor self-pin** (no required field removed — v2 NARROWS a type and ADDS fold conjuncts, never demotes a field; the floor guard reads v1 only and stays green), lint, typecheck, tests, arch (0 violations), boundaries (0 violations).
- **Monotonic-additive** property test — v2 rejects a strict SUPERSET of what v1 rejects: every v1-negative fixture is also v2-rejected, AND the 4 new violation classes are v1-ACCEPTED but v2-REJECTED (proving they are genuinely new tightenings).
- **ajv ↔ Zod fold agreement** for v2 on its fixtures — all 4 v2 rules are STRUCTURALLY enforced (scoped-Bash needs no Zod-only carve-out).
- **v1 byte-frozen** vs the `v0.4.1` tag (13 frozen paths) — machine-checked. 100% coverage floor held; `pnpm run build` + `api:check` + `test:types` + `harness:verify` pass.

## [0.4.1] - 2026-06-11

A **non-breaking relaxation** of the `skill-frontmatter` authoring contract's `allowed-tools` type (#34). SemVer PATCH — purely widening; every artifact valid under `0.4.0` stays valid. Acting-CTO authorization.

### Changed

- **`schemas/authoring/v1/is-overlay/skill-frontmatter.v1.json` — `allowed-tools` now accepts a CSV/space-delimited string OR a YAML array** (#34; non-breaking relaxation; faithful to the upstream prose spec + the published-plugin corpus; resolves the 23% CCP kernel-shadow deviation — 836/838 disagreements were this one field). The overlay type changed from `{"type":"array","items":{"type":"string"}}` to `{"anyOf":[{"type":"string"},{"type":"array","items":{"type":"string"}}]}`. This is a **SUPERSET** relaxation: array-authored skills stay valid AND string-authored skills now validate too. The upstream prose form is the agentskills.io EXPERIMENTAL space-separated string + Claude-docs `6767-h §3.1`, which the entire published-plugin corpus authors; the kernel previously narrowed to array-only, which the just-merged CCP kernel-shadow measured at **23.12% deviation against the published corpus (836/838 disagreements were this single field)**. `allowed-tools` stays **required** (the marketplace-required floor is untouched — DR-049 rubric-floor guard stays green); only the accepted *type* widened. A malformed value (number, null, object, array containing a non-string) still rejects.
- **`scripts/codegen-authoring.ts`** — extended keyword-driven (feature-gated to the exact `anyOf: [string, array-of-strings]` union via `isStringOrStringArrayAnyOf`) so the generated Zod validator (`src/validators/v1/authoring/skill-frontmatter.ts`) emits the combined `string | string[]` check. The other five contracts' generated output is **byte-identical** (no contract uses `anyOf`); codegen stays idempotent under `codegen:authoring:check`.

### Security

- **Verification** — `pnpm run check` fully green: codegen idempotency, predicate-namespace isolation, **DR-049 rubric-floor self-pin** (no required field removed — the relaxation widens a type, never demotes a field), lint, typecheck, 526 tests, arch (0 violations), boundaries (0 violations).
- **Monotonicity property test** (the 2026-04-28-debacle guard) stays green — loosening an OVERLAY field's accepted type is a relaxation of the overlay, not a demotion of a base-required field; `name`/`description` base requirements and the IS 8-field effective-required set are unchanged.
- **ajv ↔ Zod fold-agreement** (the D8 40-fixture backstop) stays green for both the string and array forms; the corpus carries a CSV-string positive fixture (`positive/canonical-02.json`) and a malformed-type negative (`negative/type-allowed-tools.json`).
- 100% coverage floor held; `pnpm run build` + `api:check` + `harness:verify` pass; `pnpm pack` ships `schemas/authoring/v1/` (21 files) including the relaxed overlay.

## [0.4.0] - 2026-06-11

The **bicameral kernel** release. Lands the new `schemas/authoring/v1/` family alongside the unchanged `schemas/v1/` runtime family — the kernel now serves two chambers: runtime contracts (Evidence Bundle, gate-result/v1, the 13 entities) and authoring contracts (the Spec Authority Kernel surface that validates skills, plugins, agents, MCP configs, hooks, and marketplace catalogs). Purely **additive** — no `schemas/v1/` runtime contract is changed, renamed, or removed; every prior EvidenceBundle and gate-result/v1 row stays valid. SemVer MINOR. ISEDC Session 8 charter DR-044 (Spec Authority Kernel charter) + Session 9 charter DR-049 (kernel-hardening gates). Acting-CTO publish authorization.

> **Unchanged:** The `schemas/v1/` runtime family (Evidence Bundle, `gate-result/v1`, the 13 canonical entities, and all v0.1–v0.3 predicate bodies) is **untouched**. No runtime contract is changed, renamed, or removed. No breaking changes — new `schemas/authoring/v1/` exports + new CI gates only; the runtime surface is byte-stable.
>
> **Cross-references:** DR-044 (ISEDC Session 8 — Spec Authority Kernel charter): `intent-eval-lab/000-docs/044-AT-DECR-isedc-council-session-8-sak-charter-2026-06-09.md`. DR-049 (ISEDC Session 9 — kernel-hardening gates + lifecycle binding): the predicate-namespace isolation, rubric-floor self-pin, and predicate-comment coherence gates plus the `skill-frontmatter` PUBLISHED / contracts #2–#6 SHIPPED-INTERNAL lifecycle posture. Engineering beads: `bd_000-projects-3kye` (.5/.6/.7 DR-049 gates) + `bd_000-projects-kyh9`.

### Added

- **`schemas/authoring/v1/` bicameral authoring-contract family** (#26, #29, #30, DR-044 D7/D8). Six per-contract schemas, each composed as an `allOf` of an upstream-base layer (authored by the open standard), the three universal folds (`deprecationRegistry`, `securityChecks`, `disclosureMarkers`), and an is-overlay layer (authored by IS). Each contract is importable as `@intentsolutions/core/schemas/authoring/v1/<name>.schema.json` and via its Zod validator under `@intentsolutions/core/validators/v1/authoring`:
  - **`skill-frontmatter`** — contract #1, the walking skeleton (#26). **STABLE — promoted to `lifecycle: "PUBLISHED"`** (deepest upstream capture; the stable, consumer-endorsed contract). Upstream sources: agentskills.io specification + code.claude.com/docs/en/skills (per `6767-b §4`).
  - **`plugin-manifest`** — contract #2, EXPERIMENTAL (`lifecycle: "SHIPPED-INTERNAL"`; #29). Upstream source: code.claude.com/docs/en/plugins-reference.
  - **`agent-definition`** — contract #3, EXPERIMENTAL (`lifecycle: "SHIPPED-INTERNAL"`; #30). Upstream source: code.claude.com/docs/en/sub-agents.
  - **`mcp-config`** — contract #4, EXPERIMENTAL (`lifecycle: "SHIPPED-INTERNAL"`; #30). Upstream sources: modelcontextprotocol.io/specification (2025-11-25) + code.claude.com/docs/en/mcp.
  - **`hook-config`** — contract #5, EXPERIMENTAL (`lifecycle: "SHIPPED-INTERNAL"`; #30). Upstream sources: code.claude.com/docs/en/hooks + code.claude.com/docs/en/settings.
  - **`marketplace-catalog`** — contract #6, EXPERIMENTAL (`lifecycle: "SHIPPED-INTERNAL"`; #30). Upstream sources: code.claude.com/docs/en/plugin-marketplaces + anthropics/claude-plugins-official.
- **4-fold `isMarketplace` authoring-tier decomposition** (#23) — the SAK foundation: the marketplace-tier rubric decomposed into `deprecationRegistry` / `securityChecks` / `disclosureMarkers` folds + the is-overlay required set, with a 240-fixture authoring corpus + structural-integrity test (#24) and a schema-policy eval closing audit C2 (#25).
- **Single-source authoring codegen** (`pnpm run codegen:authoring`, #28, DR-044 D8) — generates each contract's composed `*.schema.json` (with the effective-required `$comment` manifest) and its Zod validator from the two composed layers, so the upstream-base + is-overlay are the single source of truth. Idempotent; the `codegen:authoring:check` gate (in `pnpm run check`) fails on stale generated output. Per-contract base-row provenance label fixed in the generated manifest (#31).
- **Three DR-049 kernel-hardening CI gates** (#32, wired into `pnpm run check` + `ci.yml`):
  - **predicate-namespace isolation** (`scripts/check-predicate-namespace-isolation.ts`) — fails if any `schemas/authoring/v1/**` field, `$comment`, or `$id` references the `evals.intentsolutions.io` predicate namespace. Authoring conformance is a deterministic lint, never a signed attestation; the two namespaces stay isolated.
  - **rubric-floor self-pin** (`scripts/check-rubric-floor.ts`) — fails if a required field is removed or weakened from any contract's marketplace (is-overlay) required set or the `securityChecks` fold without an explicit `RUBRIC-FLOOR-ADR:` marker. Self-pinned in `.harness-hash` (via `.harness-hash-extra-patterns`) so the guard cannot be weakened in the same PR that weakens the floor.
  - **predicate-comment coherence** (`src/__tests__/authoring-comment-coherence.test.ts`, runs under `pnpm run test`) — mechanically verifies each contract's generated `$comment` effective-required manifest agrees with the schema's actual ajv accept/reject on the canonical fixtures (drop-one coherence) and with the validator's required constants. Proven non-vacuous by mutation.

### Changed

- **Lifecycle posture** — **`skill-frontmatter` is STABLE/published** (`lifecycle: "PUBLISHED"` in `schemas/authoring/v1/index.json`, CFO binding under acting-CTO sign-off) — endorsed as the stable, consumer-endorsed authoring contract. **Contracts #2–#6 (`plugin-manifest`, `agent-definition`, `mcp-config`, `hook-config`, `marketplace-catalog`) ship in the package but are EXPERIMENTAL** (`lifecycle: "SHIPPED-INTERNAL"`). Their `authoring/v1` stability is **pending the vendored deep-capture + the § 14.A policy-eval refinement** (planned for a future minor) before they are endorsed as stable. Treat their shape as subject to change.
- **`CompositionDag` wire format ratified** as adjacency-list-with-typed-edges (#27).

## [0.3.1] - 2026-06-08

Release-engineering patch. **No API or schema change** — the published package is byte-identical to v0.3.0 (the fixes are CI-only). Its purpose is to emit a **dashboard-verifiable** evidence manifest, closing the loop with the intent-eval-dashboard ingest.

### Fixed

- `release.yml` emit-evidence now creates the GitHub Release if absent before uploading `report-manifest.json` (#21; v0.3.0's emit failed "release not found" — the workflow only published to npm, never created a Release object).
- `cosign sign-blob --new-bundle-format` so the signed evidence bundle is the sigstore protobuf Bundle (`verificationMaterial` + `messageSignature`) the dashboard's `sigstore.verify()` consumes — v0.3.0 emitted the legacy `{base64Signature, cert, rekorBundle}` shape, which sigstore-js cannot parse (#21).

## [0.3.0] - 2026-06-08

`iec-E12` (ISEDC Session 5 Q2 / DR-018). Purely **additive** — no v0.1/v0.2 contract changes; every prior EvidenceBundle + gate-result/v1 row stays valid. SemVer MINOR. The v0.2.0 line shipped the EvidenceBundle field surface (`pre_registration_hash`); this release lands the deferred `EvidenceBundlePayload` wire format + the cross-field invariants.

### Added

- **`EvidenceStatement`** (entity type + `EvidenceStatementSchema` Zod validator) — the in-toto Statement v1 row shape carrying a `gate-result/v1` predicate, folded from j-rig. Pins `_type` to `https://in-toto.io/Statement/v1` and `predicateType` to the canonical `gate-result/v1` URI.
- **Cross-field invariants** (Blueprint B § 7.3 line 792, enumerated for `iec-E12a`) enforced as Zod refinements on `EvidenceStatementSchema`: **I1** `subject[0].name === predicate.gate_id`; **I2** `subject[0].digest.sha256 === predicate.input_hash` (compared without the `sha256:` prefix). These bind the in-toto subject to the predicate body so a row cannot claim a subject it did not evaluate. (Invariants are inherently cross-field and live in the Zod validator — they are not expressible in JSON Schema.)
- **`EvidenceBundlePayload`** (entity type + `EvidenceBundlePayloadSchema` Zod validator) — the JSON-array wire format an `EvidenceBundle`'s `storage_key` content-addresses: an ordered array of `EvidenceStatement` rows.
- **`extensions?: Record<string, unknown>`** escape hatch on `EvidenceStatement` for experimental, non-normative fields — kept OUT of the closed-world `gate-result/v1` predicate body. Consumers MUST NOT use it for ship/no-ship decisions.
- **`IN_TOTO_STATEMENT_V1_TYPE`** constant exported from `@intentsolutions/core/validators/v1`.

### Changed

- `api/intentsolutions-core.api.md` regenerated for the additive `.`-surface exports (`EvidenceStatement`, `EvidenceBundlePayload`).

### Security

- **No breaking changes.** New exports only; the normative `gate-result/v1` body is untouched.

## [0.2.0] - 2026-06-03

Purely **additive** schema-evolution release (amber-lighthouse Epic 2.1 / bead `ied-schema-evolution`). No v0.1 contract is changed, renamed, or removed — every v0.1.0 / v0.1.1 EvidenceBundle and gate-result/v1 row remains valid against v0.2.0. SemVer MINOR. Published to npm with sigstore provenance via tag `v0.2.0`. (No GitHub Release object was created for this tag — the dashboard-verifiable Release-emit fix lands in v0.3.1.)

### Added

- **`EvidenceBundle.pre_registration_hash?: Sha256Prefixed | null`** (#17, D2 binding) — optional + nullable pre-registration commitment hash. `sha256:<hex>` when the run was pre-registered, `null` when it was not, absent ≡ `null` (v0.1 producers stay valid). Lets the lab-reports dashboard render pre-registered null results with the same visual weight as positive results. Added consistently across the TS interface, the JSON Schema (`schemas/v1/evidence-bundle.schema.json`), and the Zod validator (`validators/v1/evidence-bundle`).
- **`retraction/v1` predicate body** (#17, B4 binding) — predicate URI `https://evals.intentsolutions.io/retraction/v1`. Append-only signed record that the platform has chosen NOT to surface a prior subject, with a CLOSED-SET `reason_class` enum (`partner-request | methodology-error | data-quality | consent-withdrawn | legal-hold | pre-publication-recall`; open text rejected — GC refusal binding), a resolvable `retracted_subject` reference, optional free-text `reason`, and `retracted_at`. New JSON Schema (`schemas/v1/retraction.schema.json`), TS types (`RetractionV1`, `RetractionReasonClass`, `RetractedSubject`, `RetractionV1Statement`, `RETRACTION_V1_URI`), and Zod validator (`validators/v1/retraction-v1`).
- **`dashboard-render/v1` predicate body** (#17, B3 binding, sequenced) — predicate URI `https://evals.intentsolutions.io/dashboard-render/v1`. Attests that a rendered dashboard HTML artifact (`rendered_artifact` with `content_hash`) was produced from a content-addressed set of evidence inputs (`input_bundles`, non-empty), plus `rendered_at` and a `<kebab-slug>@<semver>` `renderer` identity. Enables sign-your-own-homework reproduction. New JSON Schema (`schemas/v1/dashboard-render.schema.json`), TS types (`DashboardRenderV1`, `RenderedArtifact`, `DashboardInputBundle`, `DashboardRenderV1Statement`, `DASHBOARD_RENDER_V1_URI`), and Zod validator (`validators/v1/dashboard-render-v1`).
- **`PREDICATE_URIS` registry** extended with `RETRACTION_V1` + `DASHBOARD_RENDER_V1` constants; both predicate schemas registered in `schemas/v1/index.json` with `signing_mode: sigstore_staging` (they run in staging until production-Rekor unlock per DR-010 Q3).
- **L2 doc-quality gates + ALLOWLIST update** (#15), **Codecov upload + `codecov.yml`** (#14), and an **umbrella back-link** (#16) — repo-posture hygiene shipped alongside the schema evolution.

### Security

- **Predicate URI discipline** — all three predicate URIs in this release live at `evals.intentsolutions.io` and NEVER at `labs.intentsolutions.io` (CISO binding, DR-004 + DR-010). Enforced by schema tests + the boundary checker's URL-pattern axis.
- **No breaking changes.** Purely additive (the field is optional+nullable; the predicates are net-new URIs per § 7.2 backward-compat). Architectural bindings: amber-lighthouse plan Epic 2.1 (`ied-schema-evolution`, D2 / B3 / B4); DR-010 (ISEDC Session 4 widened-scope lock — predicate-URI host discipline, sigstore_staging default); Blueprint B § 7 (in-toto + DSSE predicate-body wrapping; § 7.2 backward-compat).

## [0.1.1] - 2026-05-25

Maintenance release. No new exported API surface — additions are CI/architecture posture, governance/documentation, and repo-scaffolding hygiene.

### Added

- **CI: SemVer regression suite** (`iec-E07`) — api-extractor golden snapshot + CI gate that fails on undocumented API drift + migration-notes generator. Downstream consumers can now trust that `0.x.y → 0.x.(y+1)` will NEVER silently rename or remove a public-surface export.
- **Architecture: 4-axis boundary enforcement** (`iec-E11`) — `FORBIDDEN.md` + `ALLOWLIST.md` + `CODEOWNERS` + checker + CI. Codifies kernel anti-goals (no runtime, no judges, no execution) as enforced rules rather than aspirational prose.
- **Repo scaffolding**: `SECURITY.md` (vulnerability-disclosure policy + threat model for kernel-of-contracts), `CONTRIBUTING.md` (dev setup + schema-as-canon discipline + architectural bindings), `CODE_OF_CONDUCT.md` (Contributor Covenant 2.1).

### Changed

- **Documentation: per-repo blueprint** (`iec-E10`) — applies Blueprint C template to this repo; lands at `000-docs/`.
- **Documentation: testing SOP + CI/CD bootstrap AAR** (`iec-E12` partial — ratify-and-close on testing scaffolding) — includes `TEST_AUDIT.md`.
- **Documentation: IEP /appaudit baseline** — operator-grade snapshot of the IEP ecosystem as of 2026-05-20, filed at `000-docs/`.
- **Documentation: post-v0.1.0 polish** — README install block, badges, status banners, `/validate-consistency` drift fixes.
- **Documentation: v0.1.0 release AAR** — `/release` Phase 8 deliverable filed at `000-docs/001-AA-AACR-release-v0.1.0-2026-05-17.md`.

### Security

- No security fixes in this release. Routine sigstore-provenance discipline preserved (every release tarball signed; consumers verify with `npm audit signatures`).
- **Architectural bindings**: [DR-010](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/010-AT-DECR-isedc-council-session-4-widened-scope-2026-05-13.md) (ISEDC Session 4 widened-scope lock — BINDING); [Blueprint A § 1.2 principle 10](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/011-AT-ARCH-ecosystem-master-blueprint.md) (schema is canon; this release adds the SemVer-regression CI gate that enforces it); [Blueprint C](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/013-AT-SPEC-repo-blueprint-template.md) (repo template applied via `iec-E10`).
- **Quality posture (unchanged from v0.1.0)**: 100% line/branch/function/statement coverage on consumer-facing code; 0 architecture violations across 8 forbidden dep-cruiser rules; 154+ vitest tests + ~80 tsd negative assertions; 31 ajv-based JSON Schema validation tests; 31 Zod validator tests; `@intentsolutions/audit-harness@1.1.4` wired (escape-scan + arch + harness-hash); sigstore provenance attached to published tarball.

## [0.1.0] - 2026-05-17

First public release. The canonical contracts kernel for the [Intent Eval Platform](https://github.com/jeremylongshore/intent-eval-lab) — TypeScript types, JSON Schemas, Zod validators, and state machines for the 13 canonical entities.

> **Adoption notes for downstream consumers.** Three sibling platform repos will migrate to this package.

| Repo | What to import | Migration shape |
| --- | --- | --- |
| `audit-harness` | `@intentsolutions/core` types for entities the harness emits predicate rows about; `@intentsolutions/core/validators/v1/gate-result-v1` for runtime parsing | Replace any local `gate-result/v1`-shaped types; brand existing identifier strings via the Zod parsers; emit signed rows whose predicate body satisfies `GateResultV1Schema` |
| `j-rig-skill-binary-eval` | `@intentsolutions/core` for `JudgeDecision`, `EvalRun`, `SessionTrace`, `ToolInvocation`; `@intentsolutions/core/validators/v1` for runtime parsing | Move existing entity types into this package; map judge verdicts (UPPERCASE `JudgeVerdict`) through the `@j-rig/rollout-gate` translator to RolloutGate decisions (lowercase `RolloutGateDecision`) |
| `intent-rollout-gate` | `@intentsolutions/core/validators/v1/gate-result-v1` for parsing DSSE-wrapped predicate bodies | Replace local schema definitions with the canonical `GateResultV1Schema`; verify DSSE signatures externally (out of kernel scope); apply consumer-side policy from `tests/TESTING.md` per § 7.6 architectural separation |

> **Codegen tooling:** the consuming codemod work was scoped down to "hand-migration acceptable" per iec-E09 acceptance criteria (sub-children E09b/c/d demoted to P2). No automated codemod ships in v0.1.0; the migration shape above is the documented manual recipe.
>
> **Tracking:** bead epic `bd_000-projects-00t` (iec-E09); Plane LAB-86; GH epic issue jeremylongshore/intent-eval-core#5.

### Added

- **`@intentsolutions/core`** (main entry) — pure types only, zero runtime dependencies.
  - 13 canonical entity interfaces per [Blueprint B § 2](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/012-AT-ARCH-platform-runtime-blueprint.md): `EvalSpec`, `EvalRun`, `MatcherMap`, `EvidenceBundle`, `JudgeDecision`, `RuntimeReceipt`, `RegressionPack`, `RolloutGate`, `SkillSnapshot`, `SessionTrace`, `ToolInvocation`, `CostRecord`, `FailureTaxonomy`.
  - **`gate-result/v1` NORMATIVE in-toto predicate body** per Blueprint B § 7.4 — the only fully spec-bound predicate at v1.
  - 10 branded primitive types: `Uuidv7`, `Sha256`, `Sha256Prefixed`, `Rfc3339`, `SemVer`, `KebabSlug`, `MicroUsd`, `StorageKey`, `OtelSpanId`, `ActorIdentity`.
  - State-machine transition maps + `canTransition` helper.
  - Composition DAG types with closed edge-kind enum (`feeds` / `gates` / `enriches`).
- **`@intentsolutions/core/schemas/v1`** — JSON Schema definitions (draft 2020-12).
  - 13 entity schemas at `schemas/v1/<entity>.schema.json`.
  - `gate-result.schema.json` with `$id = https://evals.intentsolutions.io/gate-result/v1.schema.json`.
  - `_common.schema.json` with 14 shared `$defs`.
  - `index.json` catalog.
  - Use with any JSON Schema validator (ajv, jsonschema-py, etc.).
- **`@intentsolutions/core/validators/v1`** — opt-in Zod runtime parsers.
  - Per-entity validators at `validators/v1/<entity>` for tree-shaking.
  - Branded Zod primitives mirroring the TS brands.
  - Discriminated unions for variant types.
  - `superRefine` enforcement of the Blueprint B § 7.4 `advisory_severity` conditional rule.
  - Requires `zod ^4.x` as a peer.

### Security

- **Architectural bindings**: [DR-010](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/010-AT-DECR-isedc-council-session-4-widened-scope-2026-05-13.md) (ISEDC Session 4 widened-scope lock; TS-primary signing surfaces; unification thesis binding); [Blueprint A](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/011-AT-ARCH-ecosystem-master-blueprint.md) (12 binding principles, kernel-only anti-goals); [Blueprint B](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/012-AT-ARCH-platform-runtime-blueprint.md) (runtime architecture, 13-entity domain model, `gate-result/v1` NORMATIVE spec); [Blueprint C](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/013-AT-SPEC-repo-blueprint-template.md) (repo template, this repo's blueprint per `iec-E10`); [Canonical Glossary](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/014-DR-GLOS-canonical-glossary.md) (single source of truth for platform terminology).
- **Quality posture**: 100% line/branch/function/statement coverage on all consumer-facing code; 0 architecture violations across 8 forbidden dep-cruiser rules (kernel-no-runtime-deps, predicates-no-entities, state-machines-pure, validators-only-import-zod, …); 154 vitest tests + ~80 tsd negative assertions ≈ 170 type-level + runtime assertions; 31 ajv-based JSON Schema validation tests with positive + negative golden fixtures; 31 Zod validator tests with positive + negative fixtures; full ERD-walk integration test locks every Blueprint B § 6.2 cross-entity invariant; `@intentsolutions/audit-harness@0.1.0` wired (escape-scan + arch + harness-hash via husky pre-commit + GitHub Actions CI); sigstore provenance attached to the published tarball — verify with `npm audit signatures`.

[Unreleased]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.14.0...HEAD
[0.14.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.13.0...v0.14.0
[0.13.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.12.1...v0.13.0
[0.12.1]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.12.0...v0.12.1
[0.12.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.11.1...v0.12.0
[0.11.1]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.11.0...v0.11.1
[0.11.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.10.0...v0.11.0
[0.10.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.9.0...v0.10.0
[0.9.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.8.0...v0.9.0
[0.8.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.7.0...v0.8.0
[0.7.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.6.0...v0.7.0
[0.6.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.4.1...v0.5.0
[0.4.1]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.4.0...v0.4.1
[0.4.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.3.1...v0.4.0
[0.3.1]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.3.0...v0.3.1
[0.3.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.1.1...v0.2.0
[0.1.1]: https://github.com/jeremylongshore/intent-eval-core/compare/v0.1.0...v0.1.1
[0.1.0]: https://github.com/jeremylongshore/intent-eval-core/releases/tag/v0.1.0
