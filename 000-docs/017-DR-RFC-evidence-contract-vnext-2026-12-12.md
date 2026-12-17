# Evidence contract vNext: statistics, baselines, judge cards, splits, pins and lineage

> **Revision note, 2026-12-16 (revision 2).** This document was first filed on 2026-12-12 as a
> proposal. It is revised in place after the council review recorded in the lab at
> `intent-eval-lab/000-docs/132-AT-DECR-evidence-vnext-isedc-review.md` ("record 132"). The
> revision applies every change in record 132 § 10. Section 14 maps each council recommendation
> to where this document implements it, and § 15 lists what is not adopted and why.
>
> **What the owner has and has not decided.** The owner set the direction on 2026-12-16 (record
> 132 § 2, restated in § 1.1 below). The owner has **not** ruled on the council's recommendations
> or its exit criteria. This revision uses those recommendations as the working draft direction
> only. Nothing here should be read as the owner having accepted them.
>
> **Everything in this document is a draft. Nothing is frozen.** The first production signature
> of any new or amended predicate definition is reserved to the owner.

**Status: DRAFT, revision 2, 2026-12-16.** A design under review, not a contract. Draft schemas,
validators and conformance vectors that implement it live in a separate draft namespace
(`schemas/draft/vnext/`, `src/validators/draft/vnext/`). `gate-result/v1` is unchanged: its
canonical schema, its writer schema and its reader schema do not define anything in this document.

Beads: `bd_000-projects-nyfw2.2.3` (review), `bd_000-projects-nyfw2.2.4` (implementation).

## 1. Why one design

The platform direction (umbrella `000-docs/003`, lab DR-128) puts repeated trials, intervals,
baselines, judge validity and held-out splits **inside the signed decision**. Each of those needs
fields on signed evidence. Predicate URIs are permanent from their first production-Rekor entry
(DR-064, DR-085/086), so the fields are designed once, together, against at least two emitters,
rather than accreting one pillar at a time.

**Normative inputs**, all in `intent-eval-lab/000-docs/`:

- 129, the statistical-evidence method (`iep-stats/1`);
- 130, the judge-validity method (`iep-judge/1`);
- 131, the task-validity and held-out-split method (`iep-task/1`);
- 132, the owner direction and council review this revision follows.

**Compatibility input:** DR-064 (forward, backward, mixing, deprecation) and the umbrella
compatibility matrix (`000-docs/004`).

### 1.1 Owner direction (record 132 § 2)

These eight decisions are the owner's. They are the only decided part of this design.

1. One additive, optional object on `gate-result/v1`. Not a sibling predicate and not a `/v2`.
2. `measurement` is the **proposed** permanent name of that object.
3. Two new predicates proceed: `judge-card/v1` and `split-manifest/v1`.
4. The case ledger is signed independently and the row references its content digest.
5. Decision reason codes are controlled and versioned, with defined forward-compatible behaviour.
6. Evidence size limits are explicit and set from measured workloads.
7. Producers validate strictly; consumer readers are forward-compatible.
8. Existing signed evidence stays valid.

Authorized now: architecture, implementation, testing and merging. Reserved: the first production
signature of any permanent new predicate definition. The owner's instruction is not to freeze the
contract early.

### 1.2 The rule this revision follows

Record 132 § 1 states the rule every council seat reached:

> Sign only what a real emitter has filled from real output. Reserve everything else in public
> text, not in a signed schema.

Revision 2 therefore shrinks `measurement` to what a real emitter can fill today, renames what
would be misread, and moves everything else into reserved text (§ 4.6).

## 2. The reader blocker, and where it stands

`GateResultV1Schema` is `.strict()`, a closed world, in every Core release. Until Core 0.13.0 it
was the only schema, so every consumer would have rejected a row carrying one new member, against
DR-064 rule (a), FORWARD.

**Fixed in Core 0.13.0 (2026-12-16):** `GateResultV1ReaderSchema`,
`EvidenceStatementReaderSchema` and `EvidenceBundlePayloadReaderSchema` drop unknown **keys**. A
test in the draft namespace proves that a `gate-result/v1` row carrying the draft `measurement`
member is accepted by the 0.13.0 reader with the member dropped, and rejected by the writer.

**Not fixed:** the reader rule for unknown **values** (§ 8). Section 12 states exactly what the
0.13.0 readers do and what is missing. Released v1 reader behaviour is not changed by this
revision.

## 3. Decision 1: where the new evidence lives

| Option                                                  | For                                                                                                                       | Against                                                                                                                       |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| **A. One additive optional object on `gate-result/v1`** | Statistics stay co-signed with the decision they justify; one new key; DR-064 permits it; the `coverage_detail` precedent. | Needs the reader work in § 2 and § 12 and a deploy order (§ 11).                                                              |
| **B. Sibling predicate for statistics**                 | `gate-result/v1` never grows.                                                                                             | A consumer can see a decision without the evidence behind it. Doubles row count and verification work.                        |
| **C. `gate-result/v2`**                                 | A clean slate.                                                                                                            | Forks every consumer and starts DR-064's three-year support clock for v1. That cost buys nothing over A.                      |

**Decided by the owner: A.** The case ledger, judge cards and split manifests get their own
predicates (§ 5), because each has its own lifecycle.

## 4. `measurement` on `gate-result/v1`, revision 2

One optional object. `measurement` is a proposed name. `metadata` stays non-decisional; nothing
here may move into it. The producer JSON Schema is
`schemas/draft/vnext/measurement.schema.json`. It supersedes draft `018a`, which is kept unedited
as the record of revision 1.

### 4.1 Members of `measurement`

| Member             | Type                                                              | Required | Meaning                                                                                                                                                          |
| ------------------ | ----------------------------------------------------------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `methods`          | object with `stats`                                               | yes      | `stats` is the statistics method id, `iep-stats/1`. It fixes the interval methods, the confidence and the recomputation rules.                                   |
| `cells`            | array of cell entries (§ 4.2)                                     | yes      | One entry per criterion per cell. Empty exactly when `gate_decision` is `error` (§ 7, `ERROR_ROW_CELLS`).                                                        |
| `pins`             | object (§ 4.3)                                                    | yes      | What exactly ran.                                                                                                                                                |
| `provenance_class` | `executed` or `reported`                                          | yes      | See § 4.5.                                                                                                                                                       |
| `run_completeness` | object: `partial` (boolean), `skipped_graders` (array of ids)     | yes      | Whether the run completed as planned. A skipped grader implies `partial`. A partial run cannot carry a pass.                                                     |
| `suite_role`       | `capability` or `regression`                                      | no       | The gate takes the suite role from its own policy and treats a mismatch with this value as not-pass.                                                             |
| `case_ledger`      | typed reference (§ 4.4) to a `case-ledger/v1` statement           | no       | The gate, not the schema, refuses a promotion that lacks a ledger. A reference that cannot be resolved is not-pass.                                              |
| `source_artifact`  | typed reference (§ 4.4): `media_type` and `digest`                | see § 4.5 | The bytes a `reported` row ingested. Required on a `reported` row and forbidden on an `executed` row.                                                            |

Required means required by the draft producer schema. No required member can be filled with an
empty or constructed value: `cells` is empty only on an error row, where an empty list is the
statement "no cell was decided", and `skipped_graders` lists what was skipped.

### 4.2 A cell entry (one criterion in one cell)

| Member         | Type                                                                                                                                                             | Required | Meaning                                                                                                                                                  |
| -------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `cell`         | object: `task_id`, `task_version`, `config_id`, `config_version`, `model`, `grader_snapshot_digest`                                                              | yes      | Method 129 § 2's cell key. `model` must equal `pins.model_id`.                                                                                           |
| `criterion_id` | identifier                                                                                                                                                       | yes      | The graded dimension.                                                                                                                                    |
| `judge`        | object: `identity_digest`, `rubric_digest`                                                                                                                       | no       | Join key to the judge card that graded the cell (§ 5.2). Absent when no judge graded it.|
| `counts`       | object: `attempted`, `completed`, `harness_failures`, `ungraded`, `graded`, `passed`, `unknown`                                                                  | yes      | The source of truth. Every statistic is derived from these.                                                                                              |
| `interval`     | object: `method` (`wilson`), `confidence` (0.95), `lower`, `upper`                                                                                               | yes      | Wilson score interval of `passed / graded`.                                                                                                              |
| `pass_all_k`   | object: `k`, `estimate`, `lower`                                                                                                                                 | no       | The chance that **all** `k` trials pass (method 129 writes `pass^k`). It is **not** pass@k. Present only when the policy declares `k`.                    |
| `baseline`     | object: `arms`, `difference`, `interval` (`newcombe`, `confidence` 0.95, `lower`, `upper`), `mde`, `mde_reference_rate`                                          | no       | Comparison against a without-skill arm. `arms` holds exactly one `with` and one `without` arm, each `{arm, config_id, config_version, graded, passed}`. |
| `decision`     | object: `threshold`, `under_sampled`, `reason` (`code`, `outcome_class`, `registry_version`)                                                                     | yes      | The emitting gate's own determination, stated so a verifier can check it against the counts (§ 9).                                                       |

There is no member that sums or averages across criteria or cells (C3).

**A cell decides the pass rate only.** Its `decision` compares the Wilson bound of the pass rate
with `threshold`. `pass_all_k` and `baseline` are reported, never decided: the cell has no
threshold for the baseline difference or for pass^k, so it cannot say it is under-sampled against
them. A policy that gates on either reads the reported statistic and its own threshold. If a later
revision lets a cell decide on them, it adds the threshold as a must-understand member (§ 8 rule 7),
so a reader of this revision marks such a row not valid instead of trusting it.

### 4.3 `pins`

| Member           | Required | Meaning                                                                             |
| ---------------- | -------- | ----------------------------------------------------------------------------------- |
| `model_id`       | yes      | The **resolved** model id the provider reported. Never an alias.                    |
| `harness`        | yes      | `name@version` of the executing harness. On a `reported` row, the external harness. |
| `judge_model_id` | no       | Resolved judge model id, when a model judge graded any criterion.                   |

A row covers one resolved model. Evidence for another model goes in its own row.

### 4.4 Typed references

Every reference to another signed artifact is an object, never a bare digest string:

```json
{ "predicate_type": "https://evals.intentsolutions.io/case-ledger/v1", "digest": { "sha256": "<64 hex>" } }
```

**Two digest encodings, each with one job.** A reference to another signed statement or an
ingested artifact uses the in-toto DigestSet (`{ "sha256": "<64 hex>" }`), because that is what
in-toto subjects and verifiers already compare. A content digest inside a body (the grader
snapshot, judge and rubric digests, case content) is a prefixed string (`sha256:<64 hex>`). Each
member has exactly one encoding, fixed by its schema, so two producers can never write one value
two ways. A verifier that compares across the two converts explicitly.

- `digest` is an in-toto DigestSet. Producers emit `sha256` only.
- `predicate_type` says what the referenced statement must be. A reference to plain bytes
  (`source_artifact`) carries `media_type` in its place.
- The digest is over the **canonical content** of the referenced body (RFC 8785 JSON), not over
  its signature envelope, so re-signing never breaks the link.

The member spelling (`predicate_type`, `media_type`) follows the snake_case of `gate-result/v1`.
The in-toto resource descriptor itself spells `mediaType`. Which spelling to freeze is open (§ 16).

### 4.5 `provenance_class`: what is attested

- **`executed`**: the signer ran the trials. A reader honours `executed` only when the verified
  signer is on its first-party runner allowlist. Otherwise it treats the row as `reported`, and
  because such a row carries no `source_artifact` it is not valid.
- **`reported`**: the row was built from another harness's output. A `reported` row attests two
  things only: that the bytes named by `source_artifact` were ingested, and that the statistics
  were recomputed from them. It does **not** attest that the other harness's result is true.

### 4.6 Members held out of revision 2 (reserved in text only)

No real emitter fills these today, so none is in the draft schema. A producer that emits one is
refused (`UNKNOWN_MEMBER`); a reader drops it. Each may be added later as an optional member, once a
real emitter fills it. The names in the right-hand column are intentions, not reservations.

| Revision 1 member                               | Why it is held out                                                                                     | Intended form when it arrives                                                                              |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------- |
| `split`                                         | No real split exists. Waits for `split-manifest/v1` (§ 5.3).                                           | A typed reference to the split manifest. Until then a held-out claim lives only in the case ledger.        |
| `cells[].judge`, `methods.judge`                | No real judge card exists. Waits for `judge-card/v1` (§ 5.2).                                          | Spelled-out names in place of `f_u` and `l_adj`; a typed reference to the card.                            |
| `methods.task`                                  | No emitter fills it.                                                                                   | Unchanged.                                                                                                 |
| `optimiser_row_ref`                             | No emitter fills it.                                                                                   | US spelling, as a typed reference to the optimizer's signed row.                                           |
| `reward_hack_flags`                             | No detector exists. A required empty array would read as "checked and clean".                          | `integrity_flags` with a `detectors_run` list. An empty `detectors_run` means "not checked", never "clean". |
| `criterion_type`                                | No emitter fills it.                                                                                   | Unchanged.                                                                                                 |
| `pins.sandbox_image_digest`, `pins.mcp_recording_digest` | No emitter fills them.                                                                         | Typed references.                                                                                          |
| the `self_generated` baseline arm               | No emitter fills it.                                                                                   | A third `arm` value. Readers already treat an unknown arm as not valid.                                    |
| `regraded_from`                                 | A general correction link is designed first (§ 4.10).                                                  | Replaced by that link.                                                                                     |

### 4.7 Renames

| Revision 1               | Revision 2                | Why                                                                                            |
| ------------------------ | ------------------------- | ---------------------------------------------------------------------------------------------- |
| `pass_k`                 | `pass_all_k`              | The value is the chance that all `k` trials pass. Readers take `pass_k` for pass@k.            |
| `grader_snapshot_sha256` | `grader_snapshot_digest`  | The name should not fix the algorithm. The value keeps the `sha256:` prefixed form.            |
| `n`                      | `graded`                  | Readable without the method open.                                                              |
| `c`                      | `passed`                  | As above.                                                                                      |
| `harness_failure_count`  | `harness_failures`        | The other counts carry no `_count` suffix.                                                     |
| `case_ledger_digest`     | `case_ledger`             | It is now a typed reference object, not a digest string.                                       |
| `decision.reason` (string) | `decision.reason` (object) | It now carries the code, its outcome class and the registry version (§ 9).                   |

The methods keep writing `n`, `c` and `pass^k`; the schema descriptions state the correspondence.

### 4.8 Members that repeat one another

A value stated twice can disagree with itself. Each repeat is either gone or bound by a rule the
write-side validator enforces and the reader checks (§ 7).

| Repeat                                                              | Treatment                                                                                                              |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| The `with` arm against the cell's `graded`, `passed` and config     | Bound: `WITH_ARM_MISMATCH`.                                                                                            |
| `cell.model` against `pins.model_id`                                | Bound: `MODEL_PIN_MISMATCH`.                                                                                           |
| `interval.method` and `confidence` against `methods.stats`          | Bound: the producer schema fixes both by `const`; a reader that meets another value marks the cell not valid.          |
| `pass_all_k.estimate` and `lower` against `k` and the counts        | Bound: both are recomputed (`STATISTIC_MISMATCH`).                                                                     |
| `decision.reason.outcome_class` against the registry                | Bound: `OUTCOME_CLASS_MISMATCH`. The registry, not the row, gives the class.                                           |
| `skipped_graders` against `partial`                                 | Bound: `PARTIAL_FLAG`.                                                                                                 |
| `ungraded` (always 0) and `completed` (always equal to `graded`) on a decided cell | Bound: `COUNTS_ARITHMETIC`. Whether to drop the two members before a freeze is open (§ 16).             |

### 4.9 Identifiers

Every free-text identifier (`task_id`, `task_version`, `config_id`, `config_version`, `model`,
`criterion_id`, `case_id`, grader ids) matches `^[A-Za-z0-9][A-Za-z0-9._:/@+-]*$`. Its maximum
length is in the limits profile (§ 10), not in the schema. A pattern cannot tell a client or
partner name from any other word, so real rows also get a disclosure review before signing (record
132, exit criterion E9).

### 4.10 A general correction link (design only)

Revision 1 had `regraded_from`. Record 132 asks for a general correction link to be designed
before any such member is admitted. The starting shape, which is **not** in the draft schema:

```json
{ "supersedes": { "row": { "predicate_type": "https://evals.intentsolutions.io/gate-result/v1", "digest": { "sha256": "<64 hex>" } }, "reason": "<one of a fixed list>" } }
```

The superseded row stays in the log. The fixed reason list, and how this relates to the existing
`retraction/v1` predicate (which withdraws a subject rather than replacing a row), are not yet
designed. No correction row has been produced (exit criterion E8).

## 5. The other predicates (all drafts)

Draft rows are signed to the staging transparency log under the intended final identifiers, and no
draft identifier is created (record 132 Q6). The draft JSON Schemas carry `urn:` identifiers, so no
schema `$id` implies a final address. Every draft write validator refuses the production signing
mode (§ 11.2).

### 5.1 `case-ledger/v1`

A typed statement, signed on its own, whose subject is the subject of the row that references it.
Schema: `schemas/draft/vnext/case-ledger.schema.json`.

- The body names its own format (`iep-case-ledger/1`), so it validates the same way however it is
  wrapped.
- Each case carries `case_id`, `task_id`, `task_version` and `tallies`: per criterion and cell, the
  counts that case contributed. `split`, `validity` and `evidence_digests` are optional until a
  real emitter fills them.
- A verifier checks: the retrieved content hashes to the referenced digest; the signer is allowed
  by policy; the ledger has the same subject as the row; the ledger is in the transparency log;
  case ids are unique; and every cell's counts, and each baseline arm's, equal the sum of the
  matching tallies. The kernel implements the checks that need only the data; the verifier does the
  hashing, retrieval, signature and log checks and passes the results in.
- A reference that resolves to nothing retrievable is not-pass.
- A digest of content that is not public is salted. For a held-out case this is enforced. A
  salted digest names its salt in `salt_id`; the salt itself is never published, so `salt_id` tells
  a verifier who holds the salts which one recomputes the digest. An unsalted digest names no salt
  (`SALT_REFERENCE`).
- Not production-signed until a real run has produced a ledger.

### 5.2 `judge-card/v1`

One judge and one criterion, per method 130 § 7. Schema:
`schemas/draft/vnext/judge-card.schema.json`.

- Annotators appear only as opaque pseudonyms (`ann-` followed by 16 to 64 hex characters), derived
  with a salt that is new for each card, so a pseudonym is never stable across cards. A name, an
  email address or a handle is not a valid value.
- Every content digest in the card is salted. The card carries no client content.
- The card records `measured_at`. It carries no staleness flag: a reader decides staleness at read
  time.
- The Wilson intervals and the fitness result are recomputed from the recorded counts.
  Krippendorff's α and Cohen's κ need the labels, which a verifier rebuilds from the pinned
  digests; the kernel range-checks them only.
- `errored_runs` records, per gold class, the judge runs that errored. An errored run is not a
  verdict, and dropping it could hide a false pass, so any errored run on a gold-fail item makes the
  judge not fit. Errored runs cannot exceed `runs_per_item` times the class's items.
- **Joining a card to a cell.** `criterion_id` alone is not a join key: a card for another judge
  configuration or another rubric version would match. A cell names the judge that graded it in
  `judge` (`identity_digest`, `rubric_digest`), and a card applies to the cell only when the
  criterion, the judge configuration digest and the rubric digest all match
  (`checkDraftJudgeCardJoin`; `JUDGE_CARD_JOIN_ABSENT`, `JUDGE_CARD_JOIN_MISMATCH`).
- **The one rounded comparison.** Fitness compares the recorded `false_pass.upper`, which is
  rounded up, with the limit (method 130 § 6). This is the only place a decision reads a rounded
  statistic, and rounding up can only make a judge less fit (§ 6 rule 4).
- Not production-signed until a real gold set labelled by at least two human annotators exists.
  Written annotator consent comes first (lab, method 130).

### 5.3 `split-manifest/v1` and the split-burn event

Schemas: `schemas/draft/vnext/split-manifest.schema.json`, `split-burn.schema.json`.

- A manifest is immutable: the case ids of one split with their content digests, the salt, the
  held-out fraction as an exact fraction, and the threshold `T = ⌊f × 2^64⌋` as a decimal string.
- **Burning a split is its own signed event** that references the manifest by typed reference. It
  is not a status inside the manifest. The identifier proposed for it, `split-burn/v1`, is this
  draft's proposal; neither the owner nor record 132 names one (§ 16).
- A development result must not be presented as held-out. `measurement.split` is held out of
  revision 2, so a row cannot itself claim a split. A held-out claim exists only in the case
  ledger, and it is checked there (`checkDraftCaseLedgerAgainstSplit`): every ledger case that
  claims `held_out` must be listed in the held-out manifest, the ledger's `suite_id` must be the
  manifest's suite (`SPLIT_SUITE_MISMATCH`), the case must carry the salted `content_digest` the
  manifest lists for it (`SPLIT_CONTENT_MISMATCH`), and that split must not be burned. A case id
  alone does not show that the same content was run.
- **The row reader does not check splits.** `readDraftGateResultRow` resolves the case ledger but
  is not given the held-out manifest, so `self_consistent_pass` says nothing about whether held-out
  evidence is really held out. A policy that requires held-out evidence must run the split check
  itself.
- Not production-signed until a real split has been created and burned.

## 6. Number encoding and tolerance

Revision 1 said statistics recompute "within `1e-9`" while its fixtures carried six decimal places.
Both cannot hold. The rule is now:

1. **Counts** are JSON integers, zero or greater.
2. **Every statistic** is computed in IEEE 754 binary64 from the counts, rounded to the nearest
   value with **six decimal places**, and written as a plain JSON number. A tie may round either
   way. A value with more than six decimal places is refused (`STATISTIC_ENCODING`).
3. **A reader recomputes** each statistic from the counts in binary64 and accepts the emitted value
   when `|emitted − recomputed| ≤ 5 × 10⁻⁷ + 10⁻⁹`: half a unit in the sixth place, which the
   encoding allows, plus the `10⁻⁹` method 129 § 4 allows between two unrounded implementations.
   Otherwise the cell is not valid (`STATISTIC_MISMATCH`).
4. **A decision never uses a rounded statistic.** Whether a threshold is met is decided by the
   exact algebraic test of method 129 § 5 on the counts: `passed/graded ≥ t` and
   `graded × (passed/graded − t)² ≥ z² × t × (1 − t)`.
5. A statistic derived from another is derived from the **unrounded** value.
   A consequence for display: a rounded lower bound can equal the threshold while the exact test
   fails (vector MW-P13: 355 of 554 at threshold 0.6 carries `lower: 0.6` and `FAIL_LOWER_BOUND`).
   A renderer shows the carried decision and never re-decides from the rounded bound.

| Statistic                                   | Definition                                                                                                   | Range      | Rounding              |
| ------------------------------------------- | ------------------------------------------------------------------------------------------------------------ | ---------- | --------------------- |
| `interval.lower`, `interval.upper`          | Wilson score interval, `z = 1.959963984540054`, clamped to `[0, 1]`. Needs `graded ≥ 1`.                     | `[0, 1]`   | nearest, 6 places     |
| `pass_all_k.estimate`                       | `C(passed, k) / C(graded, k)`, `1 ≤ k ≤ graded`.                                                             | `[0, 1]`   | nearest, 6 places     |
| `pass_all_k.lower`                          | The unrounded Wilson lower bound raised to the power `k`.                                                    | `[0, 1]`   | nearest, 6 places     |
| `baseline.difference`                       | `with` rate minus `without` rate.                                                                            | `[−1, 1]`  | nearest, 6 places     |
| `baseline.interval.lower`, `.upper`         | Newcombe hybrid score interval from the two unrounded Wilson intervals, clamped to `[−1, 1]`.                | `[−1, 1]`  | nearest, 6 places     |
| `baseline.mde_reference_rate`               | Mean of the two arms' pass rates.                                                                            | `[0, 1]`   | nearest, 6 places     |
| `baseline.mde`                              | `2.802 × √(2p̄(1 − p̄)/n)` with `p̄` the reference rate and `n` the smaller arm's `graded`.                    | `≥ 0`, no upper bound | nearest, 6 places |
| `decision.threshold`                        | Policy input, not a statistic. Any JSON number with `0 < t < 1`. Compared exactly.                           | `(0, 1)`   | none                  |
| judge card `accuracy`, `false_fail`, `false_pass.lower` | Wilson bounds, as above.                                                                         | `[0, 1]`   | nearest, 6 places     |
| judge card `false_pass.upper`               | Wilson upper bound of the false-pass rate (method 130 writes `f_U`).                                         | `[0, 1]`   | **up**, 6 places. Accepted when `0 ≤ emitted − recomputed ≤ 10⁻⁶`, each side widened by `10⁻⁹`. |
| judge card `alpha`, `kappa`                 | Need the labels. Range-checked by the kernel; recomputed by a verifier that has the labels.                  | `[−1, 1]`  | not specified yet     |
| split `threshold`                           | `⌊f × 2^64⌋` in exact integer arithmetic, as a decimal string.                                               | integer    | exact                 |

**Two points the methods leave open**, followed here and flagged in § 16:

- Method 129 § 8.2 writes the MDE multiplier as `1.960 + 0.842`, to three decimals, while the
  interval uses the full quantile. This draft follows the method text (`2.802`), so one published
  formula gives one value. A conformance vector shows that the unrounded quantiles give a different
  sixth-place value and are refused.
- Method 129 states the MDE for equal arms. For unequal arms this draft uses the smaller arm's
  `graded`, the conservative reading.

## 7. Invariants, and what enforces each

**Correction.** Revision 1 listed five invariants under "Enforced by the schema". That was wrong.
Draft schema 018a had no conditional rules, so it enforced none of the cross-field invariants, and
one of them needs `gate_decision`, which is outside `measurement`. A JSON Schema states shape:
which members exist, their types, patterns and closed value sets. The rules below are enforced by
the **write-side validator** (`validateDraftGateResultRowForWrite`), checked again by the
**reader** (`readDraftGateResultRow`), and published as **conformance vectors**
(`schemas/draft/vnext/conformance/`), each with its expected result and reason. Of the negative
row vectors on the write side, the producer JSON Schema alone accepts every one that breaks a
cross-field rule.

| Rule                             | What must hold                                                                                                                                         | Needs more than the JSON Schema because |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------- |
| `COUNTS_ARITHMETIC`              | `attempted = completed + harness_failures`; `completed = graded + ungraded`; `passed ≤ graded`; `unknown ≤ graded − passed`. In a decided cell, `ungraded = 0` and `graded ≥ 1`. | arithmetic across members |
| `STATISTIC_MISMATCH`, `STATISTIC_ENCODING` | Every statistic agrees with the counts under § 6. This is "the counts agree with the statistics" and "`pass_all_k` is the all-k value".        | recomputation             |
| `INTERVAL_BOUNDS`                | `0 ≤ lower ≤ upper ≤ 1` for a rate; `−1 ≤ lower ≤ upper ≤ 1` for a difference.                                                                         | ordering across members   |
| `PASS_ALL_K_UNDEFINED`           | `1 ≤ k ≤ graded`.                                                                                                                                      | compares two members      |
| `BASELINE_ARMS`                  | Exactly one `with` and one `without` arm, each with `graded ≥ 1` and `passed ≤ graded`.                                                                | compares array items      |
| `WITH_ARM_MISMATCH`              | The `with` arm equals the cell: config and counts.                                                                                                     | equality across members   |
| `MODEL_PIN_MISMATCH`             | `cell.model = pins.model_id`.                                                                                                                          | equality across members   |
| `DUPLICATE_CELL`                 | No two entries share a criterion and a cell.                                                                                                           | uniqueness on a derived key |
| `THRESHOLD_RANGE`                | `0 < threshold < 1`.                                                                                                                                   | (the schema does state this one; the validator gives the stable reason) |
| `UNDER_SAMPLED_FLAG`             | `graded < 5`, or below the zero-failure floor for the threshold, or the code `UNDER_SAMPLED` ⇒ `under_sampled` is true. Under-sampled evidence never carries a pass. | method arithmetic |
| `DECISION_DISAGREES_WITH_COUNTS` | `PASS_LOWER_BOUND` only when the exact test meets the threshold; `FAIL_LOWER_BOUND` only when it does not.                                             | method arithmetic         |
| `REASON_CODE_UNKNOWN`            | The code is in the registry.                                                                                                                           | the registry is a separate file |
| `OUTCOME_CLASS_MISMATCH`         | The carried class is the registry's class for the code.                                                                                                | as above                  |
| `REGISTRY_VERSION_MISMATCH`      | The named registry version defines the code. A producer names the version it validated against.                                                        | as above                  |
| `PASS_ABOVE_NOT_PASS_CELL`       | `gate_decision` is `pass` only when every cell's code is a pass code in the registry. A pass cannot sit above a not-pass cell or a cell with an unknown code. | `gate_decision` is outside `measurement` |
| `PARTIAL_RUN_WITH_PASS`          | A partial run cannot carry `gate_decision: pass`.                                                                                                      | as above                  |
| `PARTIAL_FLAG`                   | A skipped grader ⇒ `partial` is true.                                                                                                                  | compares two members      |
| `ERROR_ROW_CELLS`                | An error row carries no cells, and only an error row may carry none. An undecided cell is not promotion evidence.                                      | `gate_decision` is outside `measurement` |
| `PROVENANCE_SOURCE`              | `reported` ⇔ `source_artifact` present. `reported` cannot be presented as `executed`.                                                                  | conditional presence      |
| `EXECUTED_CLAIM_UNVERIFIED`      | `executed` is honoured only for a signer on the first-party runner allowlist. (Reader only.)                                                           | needs the verified signer |
| `SUBJECT_MISMATCH`               | The row's `input_hash` is the revision being decided. A row replayed from another revision is not evidence for this one. (Reader only.)                | needs the caller's revision |
| `LEDGER_UNRESOLVED`, `LEDGER_DIGEST_MISMATCH`, `LEDGER_SUBJECT_MISMATCH`, `LEDGER_INVALID`, `LEDGER_COUNTS_MISMATCH` | A referenced ledger resolves, hashes to the reference, has the row's subject, is itself valid, and recomputes every cell and arm. (Reader only.) | needs the ledger |
| `SPLIT_MISMATCH`, `SPLIT_BURNED` | A case that claims `held_out` is in the held-out manifest, and that split is not burned.                                                               | needs the manifest and burn events |
| `OVER_LIMIT`                     | The row is within the limits profile (§ 10).                                                                                                           | the limits are a separate file; bytes are not visible to a schema |
| `CRITICAL_MEMBER_UNKNOWN`        | Every must-understand entry names a member this revision defines (§ 8 rule 7).                                                                         | a later revision's names are unknown by definition |
| `CRITICAL_MEMBER_ABSENT`, `CRITICAL_MEMBER_DUPLICATE` | A producer lists each must-understand member once and emits it. (Writer only.)                                                       | presence of another member |
| `COVERAGE_WITHOUT_CELL`          | A passing row carries a cell for every dimension in `coverage.dimensions_evaluated`.                                                                   | `coverage` is outside `measurement` |
| `RUNNER_PIN_MISMATCH`            | The row's `runner` is the harness `pins.harness` names.                                                                                                | `runner` is outside `measurement` |
| `SERIALIZED_BYTES_UNDERSTATED`   | The declared signed length is at least the row's compact JSON length.                                                                                  | bytes are not visible to a schema |
| `DUPLICATE_SKIPPED_GRADER`, `BASELINE_ARM_SAME_CONFIG` | Each skipped grader is listed once; the `without` arm uses a different configuration from the `with` arm.                            | uniqueness and comparison across members |
| `UNKNOWN_MEMBER`                 | A producer emits no member this revision does not define. (Writer only; the JSON Schema also states this.)                                             |                           |
| `UNKNOWN_VALUE`                  | A producer emits no value outside a closed set. A reader marks it not valid (§ 8).                                                                     |                           |
| `PRODUCTION_SIGNING_RESERVED`    | A draft definition is never signed in production mode (§ 11.2).                                                                                        | not a property of the data |

Still left to an outside verifier (audit-harness), because the kernel does not hash, fetch or
check signatures: retrieving and hashing a ledger, the signer allowlist itself, transparency-log
inclusion, and recomputing α and κ from labels.

## 8. The reader rule for unknown values

Producers are strict. Readers are forward-compatible, and the two must not be confused: a reader
must not validate with the closed producer schema.

1. **An unknown member is dropped.** It is not an error.
2. **An unknown value is never a pass and never valid-and-ignored.** This covers every closed set:
   an enumerated value (`provenance_class`, `suite_role`, an arm, `outcome_class`), a reason code, a
   method id, an interval method or confidence, a role, a digest form, a referenced predicate type,
   and a format version. The reader **keeps the row**, marks the cell or row **not valid**, and
   says which value it did not know. A later **registry version** is not by itself unknown: the
   registry is append-only, so a code the reader's registry defines keeps its meaning and class in
   every later version, and the reader checks the code against its own registry. A code the reader
   does not know is not valid, whatever version the row names.
3. **Not valid means not-pass.** The row is recorded as not covered. It never counts toward a
   promotion, whatever `gate_decision` or `outcome_class` it carries.
4. **A row that is not valid does not reject the bundle.** Rows are read one at a time (DR-064,
   MIXING).
5. **Absence means only "no statistics carried".** A row without `measurement` is an ordinary v1
   row.
6. **The byte ceiling is checked before the row is parsed** (§ 10). The caller supplies the byte
   length of the signed statement, because only the caller holds those bytes. The reader checks it
   from below: a declared length shorter than the row's own compact JSON is refused
   (`SERIALIZED_BYTES_UNDERSTATED`) before anything else is read.
7. **A must-understand member is never dropped.** `measurement.critical` lists members (`name`, or
   `cells.name` for a member of every cell) that a reader must know to decide the row. A reader
   that does not know a listed member marks the row not valid. This is what lets a later revision
   add a member that restricts a pass (integrity flags, supersession) without every reader of this
   revision ignoring it. A producer lists only members it emits.
8. **Restrictive evidence fails closed by being applied.** A document whose only effect is to
   restrict, such as a split burn, takes effect once it parses and its reference to what it
   restricts is well formed, even when it carries a closed value the reader does not know. The
   unknown values are still reported.

The draft reader `readDraftGateResultRow` implements this for a row carrying `measurement`. It
never throws on row content. It returns `status` (`valid` or `not_valid`), `self_consistent_pass`,
the findings with their rule ids, and per-cell verifiability. `self_consistent_pass` is true only
for a valid passing row read against an expected revision. It is not a promotion signal: a
release decision still compares thresholds to policy, requires the policy's criteria, a ledger,
executed provenance and a judge card where the policy says so. A renderer that passes no expected
revision never gets true.

## 9. Reason-code registry

`decision.reason` carries three things: the `code`, its `outcome_class`, and the
`registry_version` (`iep-reasons/<n>`).

The registry is a data file in Core, `schemas/draft/vnext/reason-codes.json`, with a schema and a
validator. Version 1:

| Code                | Outcome class | Meaning                                                                                                                        | Source          |
| ------------------- | ------------- | ------------------------------------------------------------------------------------------------------------------------------ | --------------- |
| `PASS_LOWER_BOUND`  | `pass`        | The Wilson lower bound meets the threshold, by the exact comparison on the counts.                                             | method 129 § 5  |
| `FAIL_LOWER_BOUND`  | `not_pass`    | The Wilson lower bound is below the threshold, by the exact comparison on the counts.                                          | method 129 § 5  |
| `UNDER_SAMPLED`     | `not_pass`    | The evidence is too thin to decide. A property of the evidence, not of the skill.                                              | method 129 § 6  |
| `JUDGE_UNVALIDATED` | `not_pass`    | A model judge graded the criterion and no fit, fresh, matching judge card supports it.                                         | method 130 § 9.1 |
| `HELD_OUT_MISSING`  | `not_pass`    | The ship claim does not rest on valid held-out evidence, the manifest does not match, or a required optimizer row is missing.  | method 131 § 5.3 |
| `CASE_INVALID`      | `not_pass`    | An achievement criterion the policy gates on has no valid held-out case behind it.                                             | method 131 § 3.5 |

Rules:

- **Append-only.** A code is never removed and never given a new meaning, outcome class or origin.
  It can only be deprecated. Adding or deprecating a code needs a new registry version. A test fails if any committed
  code changes, against both a pinned baseline and the registry on `main`.
- **A code is added by a Core pull request** whose entry cites the lab method clause or decision
  record it implements (`source`).
- **An unknown code is not-pass**, whatever class the row carries, and the reader names the code and
  the upgrade path. The carried class is for display and for readers that know the code; it never
  upgrades an unknown code to a pass. An invented code buys a forger nothing.
- **Two outcome classes**, `pass` and `not_pass`. A class a reader does not know is not-pass.
- **Namespaced codes.** The syntax `x-<namespace>:<CODE>` is reserved for vendor and experimental
  codes. No such code is in the registry, so a validated producer cannot emit one and every reader
  treats one as unknown. It is never valid on a first-party production signature.
- **Relation to `gate_reasons`.** `gate_reasons` on `gate-result/v1` stays free text and unchanged.
  Registry codes are carried only in `measurement.cells[].decision.reason`. A producer may repeat a
  code in `gate_reasons` for display. A consumer never parses a code out of `gate_reasons` and
  never decides from it.

Reader findings such as `LEDGER_UNRESOLVED` and `OVER_LIMIT` are validator rule ids, not registry
codes: they describe why a reader could not use a row, not what a gate decided.

## 10. Limits profile

Limits are enforced on **both sides** and **never by truncation**. The numbers live in a versioned
profile, `schemas/draft/vnext/limits-profile.json`, not in any predicate, so a producer limit can
move without a new predicate version.

- **On write:** a producer over a limit **refuses to emit** and splits the evidence into several
  rows by `task_id`. Splitting is safe because no statistic spans rows.
- **On read:** an over-limit row is **not-pass** and recorded as not covered. The byte ceiling is
  checked before the row is parsed. An over-limit row never crashes a consumer and never defaults
  to pass.
- **Ratchet:** a consumer ceiling is at or above its producer limit and only ever rises, and a new
  producer limit never exceeds the previous profile's consumer ceiling, so a reader one profile
  behind can still read every row a producer may emit.
- The message names the limit, the measured value, the profile version and what to do.

**Every number in profile version 1 is a PLACEHOLDER: provisional, to be set from measured staging
rows.** No staging row exists yet. The consumer ceiling is four times the producer limit as a
placeholder ratio.

| Limit               | Producer (provisional) | Consumer (provisional) | Unit       | Measures                                                        |
| ------------------- | ---------------------- | ---------------------- | ---------- | --------------------------------------------------------------- |
| `row_bytes`         | 65,536                 | 262,144                | bytes      | UTF-8 length of the statement JSON that carries the row.        |
| `cells_per_row`     | 256                    | 1,024                  | items      | Entries in `measurement.cells`.                                 |
| `skipped_graders`   | 64                     | 256                    | items      | Entries in `run_completeness.skipped_graders`.                  |
| `identifier_length` | 256                    | 1,024                  | characters | Any single string in `measurement` or in a case ledger.         |
| `ledger_cases`      | 4,096                  | 16,384                 | items      | Entries in a case ledger.                                       |
| `ledger_bytes`      | 4,194,304              | 16,777,216             | bytes      | UTF-8 length of the canonical ledger content.                   |

**What has been measured.** Validation report 018 states no sizes. Its two committed fixtures
(018b) are **constructed**, are in the superseded revision 1 shape, and are not staging rows. They
give: one cell per row, no skipped grader, one ledger case, a longest string of 71 characters, a
`measurement` object of 1,310 bytes (J-Rig) and 1,320 bytes (plugin eval adapter) as compact JSON,
and ledgers of 70 and 77 bytes. The profile records these under `observed`, a test recomputes them
from the committed file, and they set no limit.

Not yet stated: a limit on flags (it arrives with the held-out flags member), and the
transparency log's own entry limit, which the final numbers must sit below and which has not been
measured here.

## 11. Compatibility, deploy order and signing mode

### 11.1 DR-064

- **FORWARD.** A v1 reader drops `measurement`. Proven by a test against the 0.13.0 reader schemas.
  The unknown-value part of the rule is not yet in the released readers (§ 12).
- **BACKWARD.** `measurement` is optional. A vNext consumer reads an older row unchanged and infers
  nothing from the absence except "no statistics carried".
- **MIXING.** A bundle may hold rows with and without `measurement`, and statements of the new
  predicates. Consumers read each row on its own. The released payload reader does not yet do this
  for a statement of another predicate type (§ 12).
- **DEPRECATION.** No URI is retired.
- **Existing signed evidence stays valid.** The canonical `gate-result/v1` schema bytes are pinned
  by a test, and every `gate-result/v1` row committed in this repository validates under the writer
  schema, the reader schema and the canonical schema exactly as before.

**Deploy order. Each step waits for the one before:**

1. Release Core with reader schemas that drop unknown keys. **Done in 0.13.0.**
2. Release Core with the unknown-value rule in the readers, and per-row reading of a payload (§ 12).
   **Implemented on `main` (2026-12-17), not yet released:** `readGateResultV1Row` and
   `readEvidenceBundlePayload`.
3. Move every first-party consumer onto the reader forms: dashboard, gate, J-Rig and the CI lanes.
4. Producers emit `measurement` to the **staging** log only, validated by the draft write-side
   validator.
5. Only after the owner authorizes it: `measurement` is added to the canonical schema and signed in
   production.

### 11.2 Signing mode

Core already has a signing-mode vocabulary (`SigningMode`: `sigstore_staging`, `rekor_production`,
`unsigned_experimental`). The draft uses it as a **required option of every draft write
validator**, not as a member of any body:

- `rekor_production` is always refused (`PRODUCTION_SIGNING_RESERVED`). A mode the kernel does not
  know is refused too.
- It is an option, not a body member, because the mode describes the act of signing, and because a
  draft-only body member would have to be removed at the freeze. That removal would itself be a
  shape change, against record 132 Q6, which wants the staging rows to have the final shape.
- The draft catalog (`schemas/draft/vnext/index.json`) marks every entry as a draft whose
  production signing is refused.

## 12. What the released 0.13.0 readers do with unknown values

Record 132 § 11 asks the Core reader release to "add the unknown-value rule". Core 0.13.0 does not
fully implement it. This revision does **not** change released v1 reader behaviour; the findings
are recorded here and characterized by tests in
`src/validators/draft/vnext/compatibility.test.ts`.

**What 0.13.0 does:**

- Unknown **keys** are dropped at every level of the row. This is the part 0.13.0 set out to fix.
- An unknown **value** in a closed member that v1 defines (`gate_decision`, `advisory_severity`,
  `replay_fidelity_level`, `coverage_detail[].status`) makes the row fail to parse. So such a value
  is never a pass and is never valid-and-ignored. That half of the rule holds.

**What is missing, and where:**

| # | Gap                                                                                                                                                                                                                                              | Where                                                                                       |
| - | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------- |
| 1 | There is no outcome that keeps the row and marks it not valid. A row with an unknown value is indistinguishable from a malformed row: the consumer gets a parse error, not "kept, not-pass, here is the value I did not know".                    | `GateResultV1ReaderSchema`, `src/validators/v1/gate-result-v1.ts`                            |
| 2 | `EvidenceBundlePayloadReaderSchema` is an array of statement schemas, so one row that fails to parse fails the **whole payload**. The rule says such a row never rejects the bundle.                                                              | `src/validators/v1/evidence-statement.ts`                                                    |
| 3 | `EvidenceStatementReaderSchema` fixes `predicateType` to the `gate-result/v1` URI, so a statement of any other predicate type fails, and through gap 2 so does the payload that holds it. A bundle that mixes in a ledger statement is unreadable. | `src/validators/v1/evidence-statement.ts`                                                    |
| 4 | `measurement` is dropped whole as an unknown key. The v1 reader cannot see inside it, so it honours `gate_decision: pass` on a row whose cell carries a not-pass or unknown reason code. A consumer on 0.13.0 alone is protected only by the producer's validation and by a verifier, not by its own reader. | by design of key-dropping; closed by a reader that knows `measurement` (`readDraftGateResultRow` is the draft of it) |

Gaps 1 to 3 are the work of deploy step 2 (§ 11.1). As of 2026-12-17 they are closed on `main` by
`readGateResultV1Row` (gap 1) and `readEvidenceBundlePayload` (gaps 2 and 3); the released 0.13.0
readers still behave as described above until the next Core release. Gap 4 is why a consumer that gates on
statistics must use a reader that knows `measurement`, and why first-party consumers move to it
before producers emit.

## 13. Example row (synthetic values, computed with method 129's formulas)

One criterion, one cell, 20 trials per arm, with-skill 18 of 20, without-skill 11 of 20, policy
`k = 3`, threshold 0.60 on the Wilson lower bound. This is conformance vector `MW-P02` without its
`gate-result/v1` members. It is synthetic: no real run produced it.

```json
{
  "measurement": {
    "methods": { "stats": "iep-stats/1" },
    "cells": [
      {
        "cell": { "task_id": "t-01", "task_version": "1", "config_id": "with-skill", "config_version": "1", "model": "<resolved model id>", "grader_snapshot_digest": "sha256:<64 hex>" },
        "criterion_id": "produces-valid-report",
        "counts": { "attempted": 20, "completed": 20, "harness_failures": 0, "ungraded": 0, "graded": 20, "passed": 18, "unknown": 0 },
        "interval": { "method": "wilson", "confidence": 0.95, "lower": 0.698966, "upper": 0.972134 },
        "pass_all_k": { "k": 3, "estimate": 0.715789, "lower": 0.341483 },
        "baseline": {
          "arms": [
            { "arm": "with", "config_id": "with-skill", "config_version": "1", "graded": 20, "passed": 18 },
            { "arm": "without", "config_id": "without-skill", "config_version": "1", "graded": 20, "passed": 11 }
          ],
          "difference": 0.35,
          "interval": { "method": "newcombe", "confidence": 0.95, "lower": 0.072146, "upper": 0.570072 },
          "mde": 0.395643,
          "mde_reference_rate": 0.725
        },
        "decision": {
          "threshold": 0.6,
          "under_sampled": false,
          "reason": { "code": "PASS_LOWER_BOUND", "outcome_class": "pass", "registry_version": "iep-reasons/1" }
        }
      }
    ],
    "pins": { "model_id": "<resolved model id>", "harness": "<harness>@<version>" },
    "provenance_class": "executed",
    "run_completeness": { "partial": false, "skipped_graders": [] },
    "suite_role": "capability",
    "case_ledger": { "predicate_type": "https://evals.intentsolutions.io/case-ledger/v1", "digest": { "sha256": "<64 hex>" } }
  }
}
```

This example shows why the MDE is carried. The difference interval excludes zero, so the skill
measurably adds value. But the MDE (0.40) is larger than the observed difference (0.35), so a
smaller true effect could easily have gone undetected at this size. `pass_all_k.estimate` is
`C(18,3)/C(20,3) = 0.715789`: the chance that three trials in a row all pass, not the chance that
at least one does. The bounds were cross-checked against method 129's worked examples (9 of 10
gives a lower bound of 0.596; 10 of 10 against 6 of 10 gives `[0.038, 0.687]`).

## 14. Council recommendations and where this revision implements them

The recommendations are record 132's. The owner has not ruled on them. "Draft" below means: in the
draft namespace, unsigned, changeable.

| Record 132                                                                                   | Where implemented                                                                                         |
| -------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| § 10: shrink the required set of `measurement`; the rest optional or held out                | § 4.1, § 4.2, § 4.3, § 4.6; `measurement.schema.json`                                                     |
| § 10: rename `pass_k`, `grader_snapshot_sha256`, `n`, `c`, `harness_failure_count`           | § 4.7                                                                                                     |
| § 10: typed reference objects in place of bare digest strings                                | § 4.4; `case_ledger`, `source_artifact`, the burn event's `manifest`                                      |
| § 10: remove duplicated fields or bind them by an enforced equality rule                     | § 4.8; rules in § 7                                                                                       |
| § 10: state the baseline interval's confidence                                               | § 4.2 (`baseline.interval.confidence`)                                                                    |
| § 10: specify number encoding and tolerance                                                  | § 6                                                                                                       |
| § 10: add the reader rule for unknown values                                                 | § 8; `readDraftGateResultRow`; state of the released readers in § 12                                      |
| § 10: add the `reported` source digest                                                       | § 4.1, § 4.5 (`source_artifact`); rule `PROVENANCE_SOURCE`                                                |
| § 10: `decision` carries a registry code, its outcome class and the registry version         | § 4.2, § 9                                                                                                |
| § 10: create the registry and the limits profile in Core                                     | § 9, § 10; `reason-codes.json`, `limits-profile.json`, their schemas and validators                       |
| § 10: move the cross-field invariants into the write-side validator; publish vectors         | § 7; `validateDraftGateResultRowForWrite`; `schemas/draft/vnext/conformance/`                             |
| § 10: correct the statement that the schema enforces the invariants                          | § 7, "Correction"                                                                                         |
| § 10: add `case-ledger/v1` as a draft predicate                                              | § 5.1                                                                                                     |
| § 10: keep `judge-card/v1` and `split-manifest/v1` as drafts                                 | § 5.2, § 5.3                                                                                              |
| § 10: model split burning as its own event                                                   | § 5.3; `split-burn.schema.json`                                                                           |
| Q1: `executed` checked against the signer's identity                                         | § 4.5; rule `EXECUTED_CLAIM_UNVERIFIED`. The allowlist itself is consumer policy.                         |
| Q1: identifiers bounded in length and character set                                          | § 4.9, § 10                                                                                               |
| Q1: a general correction link designed before `regraded_from` is admitted                    | § 4.10, design only                                                                                       |
| Q1: the gate takes the suite role from policy; the gate refuses a promotion without a ledger | Stated in § 4.1. Enforcement belongs to the rollout gate, not Core.                                       |
| Q2: ledger checks a verifier must be able to make                                            | § 5.1; reader rules `LEDGER_*`                                                                            |
| Q2: non-public content digests are salted                                                    | § 5.1, § 5.2, § 5.3; enforced for held-out content and for judge cards                                    |
| Q3: append-only registry; unknown code is not-pass; top-level decision agrees with cells     | § 9; rules `REASON_CODE_UNKNOWN`, `PASS_ABOVE_NOT_PASS_CELL`                                              |
| Q3: namespaced codes allowed in syntax only; relation to `gate_reasons` documented           | § 9                                                                                                       |
| Q4: limits on both sides, never truncate, profile not predicate, ratchet, bytes before parse | § 10; rule `OVER_LIMIT`                                                                                   |
| Q5: card records a measured date, not a staleness flag; pseudonyms; salted digests           | § 5.2                                                                                                     |
| Q6: staging log under final identifiers; no draft identifier                                 | § 5, § 11.2                                                                                               |
| § 8 binding: no required member empty by default or constructed                              | § 4.1                                                                                                     |
| § 8 binding: no closed value set unless readers treat unknown values as not-pass             | § 8                                                                                                       |
| § 8 binding: nothing that decides a result may be ignored or default to pass                 | § 8, § 9, § 10                                                                                            |
| § 9 E5: the nine negative controls                                                           | Conformance vectors; the table in `schemas/draft/vnext/conformance/README.md` lists the vectors for each  |

## 15. Not adopted, or not done here, and why

| Item                                                                                                  | Status                | Reason                                                                                                                                                                                                 |
| ----------------------------------------------------------------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| GC's rename of `decision` to `cell_determination`                                                     | Not adopted           | Record 132 itself does not take it; GC accepted keeping `decision`.                                                                                                                                    |
| GC's staging under a non-final identifier                                                             | Not adopted           | Record 132 itself does not take it (Q6). No draft identifier is created.                                                                                                                               |
| CTO's suggestion that baseline arms reference sibling cell entries carrying full counts               | Not adopted           | A seat answer, not in the recommendation, which binds the `with` arm by an equality rule. The `without` arm's harness failures and unknowns are therefore visible only in the ledger. Open (§ 16).     |
| Registry "mirrored on the predicate domain" (Q3)                                                      | Not done here         | It needs a published page on the predicate host. This revision mints nothing there; the registry is a file in Core only.                                                                               |
| The unknown-value rule in the **released** v1 readers (§ 11 of record 132)                            | Not done here         | Changing released v1 reader behaviour is outside a draft-only change. The gaps are stated in § 12 for the reader release.                                                                              |
| Limits "set from measured staging runs" (Q4, E6)                                                      | Not done              | No staging row exists. Every number is a marked placeholder (§ 10). Inventing numbers would be worse than marking them provisional.                                                                    |
| A limit on flags (Q4)                                                                                 | Deferred              | The flags member is held out (§ 4.6). Its limit arrives with it.                                                                                                                                       |
| The correction link as a schema member (`supersedes`)                                                 | Design only           | Record 132 asks for it to be designed before `regraded_from` is admitted, not to be shipped. No emitter has produced a correction row.                                                                 |
| A client- or partner-name ban inside the identifier pattern (GC)                                      | Not adopted as a pattern | A pattern cannot recognize a name. The identifier is bounded in character set and length, and the disclosure review of real rows (E9) is where names are caught.                                    |
| Registry codes for reader conditions (a seat named `LEDGER_MISSING`, `EVIDENCE_OVER_LIMIT`)           | Not adopted           | These are reader findings, not gate decisions. A producer never signs one into a cell. They are validator rule ids (§ 9). Whether the rollout gate needs registry codes for them is its own decision.  |
| Recomputing Krippendorff's α and Cohen's κ in the kernel                                              | Not done              | Both need the labels, and the kernel does not fetch or hash. They are range-checked; a verifier with the labels recomputes them.                                                                       |
| Exit criteria E1 to E4 and E6 to E14                                                                  | Outside this revision | They need real emitters, a second implementation, the consumers, the predicate domain and the owner. This revision supplies the draft they are measured against.                                       |

## 16. Open points that need a decision

None of these is decided by this revision. Each is reversible until the first production signature.

1. **`split-burn/v1`.** Record 132 asks for split burning to be its own signed event and names no
   identifier. This draft proposes one.
2. **Spelling of typed reference members:** `predicate_type` and `media_type` (matching
   `gate-result/v1`) or the in-toto resource descriptor's `mediaType`. An informal read by an
   in-toto maintainer was suggested and waits for the platform readiness decision.
3. **MDE:** follow method 129's rounded multiplier `2.802` (this draft) or the full quantiles; and
   the rule for unequal arms. Belongs to the lab method.
4. **Error rows.** With `interval` and `decision` required in every cell, an error row carries no
   cells, so diagnosis counts live only in the ledger. The alternative is that an error row carries
   no `measurement` at all.
5. **`ungraded` and `completed`** are fixed by rule on every decided cell (§ 4.8). Drop them before
   a freeze, or keep them for readability.
6. **The `without` arm** carries only `graded` and `passed` (§ 15, CTO's suggestion).
7. **Whether the rollout gate needs registry codes** for missing-ledger and over-limit outcomes.
8. **Limits.** Every number, and the consumer-to-producer ratio, once staging rows exist.

### 16.1 Adversarial review of revision 2 (2026-12-17)

An independent adversarial review ran attacks against the built draft. Two cheap defects were fixed
before this draft merged: the unknown-member check accepted names inherited from `Object.prototype`,
and the draft subpaths would have shipped in the next npm release with no note that they sit outside
semantic versioning. The rest must be resolved before the owner review package. Items 1–3 cannot be
fixed after the first production signature, and are resolved in the draft as of 2026-12-17: item 1
by § 8 rule 7, item 2 by § 8 rule 8, item 3 by the rename to `self_consistent_pass`, its new
renderer rule, and `COVERAGE_WITHOUT_CELL`. Binding `runner` to `pins.harness` is still open.
Items 5–7 are resolved as of 2026-12-17: item 5 by changing the text of § 8 rule 2 (a later
registry version is not unknown; an unknown code is), item 6 by comparing `source`, requiring a
raised version for any addition or deprecation (`REGISTRY_VERSION_NOT_RAISED`), pinning each
source digest in the baseline, and failing instead of skipping when `origin/main` exists but the
file does not; item 7 by `LIMITS_PRODUCER_ABOVE_PREVIOUS_CEILING`.
Item 8 and the runner binding of item 3 are resolved as of 2026-12-17 (§ 8 rule 6,
`RUNNER_PIN_MISMATCH`). Of item 12, the display disagreement now has a vector and a sentence in
§ 6, and duplicate skipped graders, an identical `without` arm and a fraction not in lowest terms
(`SPLIT_FRACTION_NOT_REDUCED`) are refused. Still open in item 12: a salt reference for
`salted: true`, and the two digest encodings.
Items 9–11 are resolved as of 2026-12-17: item 9 by stating that a cell decides the pass rate only
(§ 4.2), item 10 by `errored_runs` and the rounded-comparison note (§ 5.2), item 11 by the cell's
`judge` join key (§ 5.2).
Item 4 is resolved as of 2026-12-17: the ledger carries `suite_id` and a salted `content_digest`
per case, the split check compares both, and § 5.3 says the row reader does not check splits.
Item 12 is resolved as of 2026-12-17: the salt reference by `salt_id` (§ 5.1) and the digest
encodings by the rule in § 4.4. Every item in this list is now resolved in the draft.

1. **No member can restrict a pass later (one-way door).** § 8 rule 1 drops unknown members, so a
   later restrictive member (integrity flags, supersession, a split claim) would be ignored by every
   reader of this revision. Proposed: a must-understand list in `measurement`; a reader that does not
   know a listed member marks the row not valid.
2. **An unknown burn `cause` un-burns a split.** Restrictive evidence must take effect when its
    signature and references verify, whatever its closed values say.
3. **`counts_as_pass` overclaims.** It means only "self-consistent and the decision is pass". It
    says nothing about the policy threshold, criteria with no cell, ledger failures the row omits,
    a missing ledger, a null expected input hash, `reported` provenance, or a missing judge card.
    Rename it or require a policy context; bind `coverage.dimensions_evaluated` to the cells and
    `runner` to `pins.harness`.
4. **Split binding uses `case_id` only.** Add a salted content digest per ledger case and a suite
    binding; the row reader does not check splits and must say so or take the split context.
5. **Unknown registry version** is accepted on read, contrary to § 8 rule 2. Change the text or
    the code.
6. **Registry append-only check** does not compare `source` and allows deprecation without a
    version bump; the main-branch comparisons skip while the files are absent from `main`.
7. **Limits ratchet** must also require each new producer limit to stay at or below the previous
    consumer ceiling.
8. **"Byte ceiling before parse"** is not possible with an API that takes a parsed object and a
    caller-supplied byte count. Take raw bytes or reword the rule.
9. **A cell cannot express the baseline δ or a pass^k threshold**, so under-sampling against those
    cannot be checked. Add them or state that a cell decides the pass rate only.
10. **Judge-card fitness** can drop false passes caused by errored runs; record missing and errored
    runs per class, and state the rounded-statistic exception.
11. **No join key binds a cell to a judge card** beyond `criterion_id`.
12. Nits: `salted: true` has no salt reference; interval and decision can disagree on display at
    the boundary (needs a vector); duplicate `skipped_graders` accepted by the validator but not the
    schema; a `without` arm identical to `with` is accepted; two encodings of one held-out fraction
    give two manifest digests; two digest encodings in one body.

## 17. History

### 17.1 The review questions of revision 1, and where they were answered

| Question in revision 1 § 9                                         | Answer                                                                                           |
| ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ |
| Option A plus the two new predicates, or B or C?                   | Owner direction 1 and 3 (§ 1.1).                                                                 |
| Is `measurement` the right single key name?                        | Owner direction 2: the proposed permanent name.                                                  |
| Is the case ledger signed, or only content-addressed?              | Owner direction 4: signed independently. Record 132 Q2 recommends a typed predicate (§ 5.1).     |
| Should `decision.reason` be a closed enum of the method codes?     | Owner direction 5. Record 132 Q3 recommends an append-only registry with an unknown-code rule (§ 9). |
| Size bounds?                                                       | Owner direction 6. Record 132 Q4 recommends a limits profile enforced on both sides (§ 10).      |

### 17.2 Revisions after the two-emitter validation (000-docs/018)

Validating revision 1 against J-Rig and a mapped `claude plugin eval` result (018) changed five
things. Revision 2 keeps D1, D2 and D4; D3 and D5 concern members that are now held out or renamed.

- **D1.** Each baseline arm names its own config, because the arms are separate cells.
- **D2.** `mde` has no upper bound. A value above 1 means no lift is detectable at that size.
- **D3.** The judge invariant is one-way. (The `judge` member is held out of revision 2.)
- **D4.** Only `methods.stats` is required.
- **D5.** The grader snapshot uses the prefixed digest form. (Now named `grader_snapshot_digest`.)

Report 018's fixtures (018b) validate against draft schema 018a, revision 1. They are kept as the
record of that validation and are not valid revision 2 documents. The emitter and adapter gaps
found there (018 § 4 and § 5) still decide what each emitter must change before it can produce
vNext rows.
