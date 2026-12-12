# Evidence contract vNext: statistics, baselines, judge cards, splits, pins and lineage

**Status: PROPOSED, 2026-12-12.** This is a design for review, not a contract. It reserves no
field name and no URI. Nothing in it is implemented, released or signed until the one-way-door
review ratifies it (bead `bd_000-projects-nyfw2.2.3`), and implementation is a separate bead
(`bd_000-projects-nyfw2.2.4`).

## 1. Why one design

The platform direction (umbrella `000-docs/003`, lab DR-128) puts repeated trials, intervals,
baselines, judge validity and held-out splits **inside the signed decision**. Each of those needs
fields on signed evidence. Predicate URIs are permanent from their first production-Rekor entry
(DR-064, DR-085/086), so the fields are designed once, together, against at least two emitters,
rather than accreting one pillar at a time.

**Normative inputs**, all in `intent-eval-lab/000-docs/`:

- 129, the statistical-evidence method (`iep-stats/1`), §10;
- 130, the judge-validity method (`iep-judge/1`), §7 and §9;
- 131, the task-validity and held-out-split method (`iep-task/1`), §8.

Each lists what a signed row must carry and reserves no names; this document proposes the names.

**Compatibility input:** DR-064 (forward, backward, mixing, deprecation), and the umbrella
compatibility matrix (`000-docs/004`).

## 2. A blocker found while designing

`GateResultV1Schema` is `.strict()`, a closed world, in every Core release from 0.10.0 through
0.12.1. A probe against 0.12.1 on 2026-12-12 gave:

| Row | Result |
|---|---|
| A known-good `gate-result/v1` row | valid |
| The same row plus one unknown optional field | rejected: `unrecognized_keys` |

**Why it conflicts.** DR-064 rule (a), FORWARD, says a v1 consumer MUST NOT reject a row for a
field added in a later minor revision. Every first-party consumer validates with this schema,
pinned anywhere from 0.10.0 to 0.12.x.

**Why it has not failed yet.** The last additive field, `coverage_detail`, landed on 2026-06-13,
before every consumer's pin.

**What vNext would do.** It would be the first field added since then, so a row carrying it
would be rejected by every older consumer. Tracked as issue #142 and bead
`bd_000-projects-nyfw2.2.5`, which blocks the release.

## 3. Decision 1: where the new evidence lives

| Option | For | Against |
|---|---|---|
| **A. One additive optional object on `gate-result/v1`** | Statistics stay co-signed with the decision they justify; one new key; DR-064 explicitly permits it; the `coverage_detail` precedent. | Needs the reader fix in §2 and a deploy order (§7). |
| **B. Sibling predicate for statistics** | `gate-result/v1` never grows. | A consumer can see a decision without the evidence behind it: the gap the direction exists to close. Doubles row count and verification work. |
| **C. `gate-result/v2`** | A clean slate. | Forks every consumer and starts DR-064's three-year support clock for v1. That cost buys nothing over A. |

**Recommendation: A for per-row measurement. Judge cards and split manifests get their own
predicates (§5).** Those two have independent lifecycles: a card is measured once, reused by many
rows and goes stale; a split manifest is created once and later burned. Rows reference both by
digest.

## 4. Proposed field: `measurement` on `gate-result/v1`

One optional object. Every member below is inside it, so `gate-result/v1` gains a single key.
`metadata` stays non-decisional (§7.4 line 818); nothing here may move into it.

### 4.1 Top level of `measurement`

| Field | Type | Required | Source | Meaning |
|---|---|---|---|---|
| `methods` | object: `stats` (required), `judge`, `task` (each a method id, present when that method applies; D4) | yes | 129, 130, 131 | e.g. `iep-stats/1`. Lets a verifier pick the recomputation rules. |
| `cells` | array of §4.2 | yes (may be empty only on `error` rows) | 129 §2 | One entry per criterion per cell. |
| `pins` | object, §4.3 | yes | plan direction | What exactly ran. |
| `split` | object: `evaluated` (`dev` or `held_out`), `manifest_digest`, `salt_record_digest` | when the suite has a split | 131 §5 | Which split this evidence covers. |
| `suite_role` | `capability` or `regression` | yes | 131 §6 | The zero-pass alarm applies to regression suites only. |
| `provenance_class` | `executed` or `reported` | yes | plan E8 | `reported` = ingested from another harness, not run by us. |
| `case_ledger_digest` | sha256-prefixed | yes | 131 §8 | Per-case ids, splits, validity statuses, reference and null-run digests live in a content-addressed ledger beside the bundle, keeping rows bounded. |
| `run_completeness` | object: `partial` (bool), `skipped_graders` (array of ids) | yes | plan E6 | Cost reuses the existing `cost_record_ref`; no new cost field. |
| `reward_hack_flags` | array of `{flag_id, case_id, detector, evidence_digest}` | yes (may be empty) | plan E5 | Detector is `name@version`. |
| `regraded_from` | object: `bundle_digest`, `input_hash` | when re-graded | plan E6 | Re-grading makes a new row; the old row stays. |
| `optimiser_row_ref` | sha256-prefixed digest of the optimiser's signed row | when an optimiser produced the skill version | 131 §5.2 | Proves the optimiser never saw the held-out split. |

### 4.2 A cell entry (one criterion in one cell)

| Field | Type | Meaning |
|---|---|---|
| `cell` | object: `task_id`, `task_version`, `config_id`, `config_version`, `model`, `grader_snapshot_sha256` | Method 129 §2's cell key. |
| `criterion_id`, `criterion_type` | string; `achievement` or `constraint` | 131 §2. |
| `counts` | object: `attempted`, `completed`, `harness_failure_count`, `ungraded`, `n`, `c`, `unknown` | Source of truth. Statistics are derived from these. |
| `interval` | object: `method` (`wilson`), `confidence` (0.95), `lower`, `upper` | 129 §4. |
| `pass_k` | object: `k`, `estimate`, `lower` | Present only when the policy declares `k`; `lower` = `L^k`. |
| `baseline` | object: `arms` (`[{arm, config_id, config_version, n, c}]`, arm ∈ `with`, `without`, `self_generated`; D1), `difference`, `interval` (`newcombe`, `lower`, `upper`), `mde` (no upper bound; D2), `mde_reference_rate` | 129 §8. `self_generated` measures Blueprint A's re-open trigger only. The cell entry is keyed on the `with` arm's config. |
| `judge` | object: `card_digest`, `f_u`, `l_adj` | Present when an LLM judge grades the criterion. 130 §9. |
| `decision` | object: `threshold`, `under_sampled` (bool), `reason` | The emitting gate's own determination, for verification. |

### 4.3 `pins`

| Field | Meaning |
|---|---|
| `model_id` | The **resolved** model id the provider reported. An alias is rejected. |
| `judge_model_id` | Resolved judge model id, when judged. |
| `harness` | `name@version` of the executing harness. |
| `sandbox_image_digest` | OCI digest, when execution ran in a container. |
| `mcp_recording_digest` | Digest of recorded MCP replays, when used. |

## 5. Two new predicates (sketch)

Both are new URIs under `evals.intentsolutions.io`, minted only after review.

- **`judge-card/v1`** carries everything in method 130 §7, for one judge and one criterion: the
  identity digest and its parts, the rubric digest, the test-item and development-item digests
  and counts per class, annotators and α with its interval, label provenance, digests of per-item
  gold labels and per-run verdicts, the confusion matrix, rates with Wilson intervals, κ, the
  fitness result, the measured date and spot-check links. A row's `judge.card_digest` names it.
- **`split-manifest/v1`** carries method 131 §5: the salt record, `T`, per-case split assignment
  digest, stratification flag and burned status. A row's `split.manifest_digest` names it.

## 6. Invariants

**Enforced by the schema:**

1. **No skill-level aggregate (C3).** There is no field that sums or averages across criteria or
   cells. `cells` is the only home of a rate, and every entry names one criterion in one cell.
2. **Error rows carry no promotion evidence.** When `gate_decision` is `error`, no cell may carry
   `interval`, `pass_k`, `baseline`, `judge` or `decision`. Counts may stay for diagnosis.
3. **Count consistency.** `attempted = completed + harness_failure_count`; `c ≤ n`;
   `unknown ≤ n − c`. On a non-error row, `ungraded = 0` and `n = completed`.
4. `pass_k` present ⇒ `n ≥ k`. `judge` present ⇒ `pins.judge_model_id` present (one-way; D3).
5. `provenance_class = reported` ⇒ `pins.harness` names the external harness.

**Enforced by verifiers** (audit-harness `report-lineage`), not the schema:

1. Every statistic recomputes from the counts within `1e-9`, or the row is rejected (129 §10).
2. `judge.f_u` and `judge.l_adj` recompute from the named card.
3. `decision.under_sampled` agrees with 129 §6's floors for the declared threshold.

## 7. DR-064 compatibility and deploy order

- **FORWARD.** Satisfied only after the §2 fix. Core ships a **read-side** schema that strips
  unknown keys, separate from the strict **write-side** schema producers use.
- **BACKWARD.** `measurement` is optional; a vNext consumer reads a v0.12 row unchanged and must
  not infer anything from its absence except "no statistics carried".
- **MIXING.** Bundles may hold rows with and without `measurement`, and rows of the two new
  predicates. Consumers process each row independently.
- **DEPRECATION.** No URI is retired.

**Deploy order. Each step waits for the one before:**

1. Release Core with the read-side schema.
2. Move every first-party consumer onto it: dashboard, gate, J-Rig and the CI lanes.
3. Release Core with `measurement` and the two predicates.
4. Only then may producers emit `measurement`.

## 8. Example row (illustrative values, computed with method 129's formulas)

One criterion, one cell, 20 trials per arm, with-skill 18 of 20, without-skill 11 of 20, policy
`k = 3`, threshold 0.60 on the Wilson lower bound.

```json
{
  "measurement": {
    "methods": { "stats": "iep-stats/1", "judge": "iep-judge/1", "task": "iep-task/1" },
    "suite_role": "capability",
    "provenance_class": "executed",
    "case_ledger_digest": "sha256:<64 hex>",
    "split": { "evaluated": "held_out", "manifest_digest": "sha256:<64 hex>", "salt_record_digest": "sha256:<64 hex>" },
    "pins": { "model_id": "<resolved model id>", "harness": "j-rig@<version>" },
    "run_completeness": { "partial": false, "skipped_graders": [] },
    "reward_hack_flags": [],
    "cells": [
      {
        "cell": { "task_id": "t-01", "task_version": "1", "config_id": "default", "config_version": "1", "model": "<resolved model id>", "grader_snapshot_sha256": "sha256:<64 hex>" },
        "criterion_id": "produces-valid-report",
        "criterion_type": "achievement",
        "counts": { "attempted": 20, "completed": 20, "harness_failure_count": 0, "ungraded": 0, "n": 20, "c": 18, "unknown": 0 },
        "interval": { "method": "wilson", "confidence": 0.95, "lower": 0.698966, "upper": 0.972134 },
        "pass_k": { "k": 3, "estimate": 0.715789, "lower": 0.341483 },
        "baseline": {
          "arms": [
            { "arm": "with", "config_id": "default", "config_version": "1", "n": 20, "c": 18 },
            { "arm": "without", "config_id": "no-skill", "config_version": "1", "n": 20, "c": 11 }
          ],
          "difference": 0.35,
          "interval": { "method": "newcombe", "lower": 0.072146, "upper": 0.570072 },
          "mde": 0.395643,
          "mde_reference_rate": 0.725
        },
        "decision": { "threshold": 0.6, "under_sampled": false, "reason": "PASS_LOWER_BOUND" }
      }
    ]
  }
}
```

This example shows why the MDE is carried. The difference interval excludes zero, so the skill
measurably adds value. But the MDE (0.40) is larger than the observed difference (0.35), so a
smaller true effect could easily have gone undetected at this size. The bounds above were
cross-checked against method 129's own worked examples (9 of 10 gives `L = 0.596`; 10 of 10
against 6 of 10 gives `[0.038, 0.687]`).

## 9. Questions for the one-way-door review

1. Approve option A plus the two new predicates, or prefer B or C?
2. Is `measurement` the right single key name, given it is permanent once signed?
3. Is the case ledger a signed artifact itself, or only content-addressed beside the signed row?
4. Should `decision.reason` reuse the method reason codes verbatim (`UNDER_SAMPLED`,
   `JUDGE_UNVALIDATED`, `HELD_OUT_MISSING`, `CASE_INVALID`) as a closed enum?
5. Size bounds: a maximum number of `cells` per row, or rely on one row per gate?

## 10. Validation before review (bead `bd_000-projects-nyfw2.2.2`)

Emit prototype rows from two emitters, J-Rig and a `claude plugin eval` result adapter, as
unsigned fixtures. Check that every field can be filled from real output. Check that §6's schema
invariants reject hand-made violations. Recompute every statistic in an independent
implementation.

## 11. Revisions after the two-emitter validation (000-docs/018)

Validating the design against J-Rig and a mapped `claude plugin eval` result (018) changed five
things. The tables and example above already include them.

- **D1.** Each baseline arm names its own config, because the arms are separate cells.
- **D2.** `mde` has no upper bound. A value above 1 means no lift is detectable at that size.
- **D3.** The judge invariant is one-way. A judged criterion without a card is reported, and the
  gate refuses it with `JUDGE_UNVALIDATED`.
- **D4.** Only `methods.stats` is required.
- **D5.** `grader_snapshot_sha256` uses the prefixed digest form.

The draft schema these fixtures validate against is `018a`. The emitter and adapter gaps found
(018 §4 and §5) decide what each emitter must change before it can produce vNext rows.
