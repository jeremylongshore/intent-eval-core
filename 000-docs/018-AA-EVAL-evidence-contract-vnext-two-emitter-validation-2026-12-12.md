# Evidence contract vNext: validation against two emitters

**Status: design validation, 2026-12-12.** This reports on the `measurement` design in 000-docs/017
against two emitters, as DR-018 requires before release. Fixtures only: nothing here is signed,
reserved, released or shipped. Bead `bd_000-projects-nyfw2.2.2`.

## 1. Result

Both fixtures validate against the draft schema (018a) and satisfy the schema-enforced invariants
of 017 §6. Getting there took five changes to the design, now folded into the draft and into 017
§11. The validation also found eight gaps in the emitters and the adapter, listed in §4 and §5.
None of these gaps blocks the design. Each one decides what an emitter must change before it can
produce vNext rows.

| Emitter | Source of the fixture | Valid | Decision in the fixture |
|---|---|---|---|
| J-Rig | J-Rig's own `summarizeGradeObservations` (origin/main `c82d5b3`) over controlled observations | yes | `PASS_LOWER_BOUND` |
| `claude plugin eval` | A result built from the documented `aggregate-result.json` field subset, then mapped | yes | `UNDER_SAMPLED` |

Files:

- `018a-AA-EVAL-vnext-draft-measurement-schema.json`: the draft schema. It is a JSON Schema
  2020-12 document with a `urn:` id and no URI.
- `018b-AA-EVAL-vnext-two-emitter-fixtures.json`: per emitter, its raw output, the case ledger and
  the mapped fixture.

## 2. How the fixtures were made

### 2.1 J-Rig

I built `@j-rig/core` from origin/main and called its real `summarizeGradeObservations`. The input
was one task under two configs, `with-skill` and `without-skill`, each with 20 graded trials.
Two extra conditions were set: the with-skill arm had one harness time-out, and two without-skill
failures came from `unsure` judge verdicts. J-Rig produced:

| Arm | Attempted | Harness failures | Graded | Passed | Wilson 95% |
|---|---:|---:|---:|---:|---|
| with-skill | 21 | 1 | 20 | 18 | 0.698966, 0.972134 |
| without-skill | 20 | 0 | 20 | 11 | 0.342085, 0.741802 |

J-Rig's Wilson bounds match method 129's formula to within `1e-9`. The fixture's `pass^3`, the
Newcombe difference interval `[0.072146, 0.570072]` and the MDE `0.395643` were then computed with
method 129's formulas. Those formulas reproduce the method's own worked examples.

### 2.2 `claude plugin eval`

There is no published schema for its result. The documentation page's JSON table lists only the
fields a gating script usually reads. The sample result therefore uses only documented fields:
`schemaVersion`, `partial`, `claudeVersion`, `costUsd`, `aggregates`,
`cases[].arms.{with,without}[]` with `error`, `aborted` and `skippedPaidGraders`, and the grader
`passed` and `scored` flags.

The names of the per-run grader result fields are **unverified**. Confirming them needs one real
run, which costs model tokens, so it is left for the adapter bead.

The sample has one case with 3 runs per arm, which is the default. One without-arm run timed out.
The mapping recomputes every count from the per-run results and **ignores the result's own
aggregates** (§5, P2).

## 3. Design changes made by this validation

| # | Change | Why |
|---|---|---|
| D1 | Each baseline arm names its own `config_id` and `config_version`. | In J-Rig the two arms are separate configs, so under method 129's cell key they are separate cells. In plugin eval the arms differ by the plugin itself. A single `cell.config_id` cannot describe both arms. |
| D2 | `baseline.mde` has no upper bound. | With 3 runs per arm the formula gives 1.21. A value above 1 means no lift is detectable at this size. Clamping it would hide that. |
| D3 | The judge invariant becomes one-way: `judge` ⇒ `pins.judge_model_id`. | Both emitters have LLM-judged criteria but no judge card yet. A row must be able to *report* an unvalidated judge. The refusal happens at the gate (`JUDGE_UNVALIDATED`, method 130 §9.1), not in the schema. |
| D4 | Only `methods.stats` is required; `judge` and `task` appear when those methods apply. | Neither emitter applies method 130 yet, and plugin eval applies no part of method 131. |
| D5 | `cell.grader_snapshot_sha256` uses the same `sha256:`-prefixed digest form as every other digest. | J-Rig already emits it that way. 017's example used bare hex. |

## 4. J-Rig gaps

- **J1.** `unknown` is not aggregated. `GradeMeasurement` has no unknown count, but each grade keeps
  `metadata.judge.raw_verdict`, so the summarizer can count `unsure` verdicts. This needs a small
  emitter change.
- **J2.** Every `timed_out` run counts as a harness failure. J-Rig's `timeout_ms` is the task's own
  budget, and method 129 §3 says a run that exhausts its budget **failed the task**. The runner
  must record which kind of time-out it was.
- **J3.** `model` is the configured string, which can be an alias. The fixture uses a resolved id;
  a real emitter must take it from the provider response.
- **J4.** These have no source yet: the case ledger, `criterion_type`, judge cards, the split
  manifest, reward-hack detection and container digests. They arrive with pillars E4–E6. The
  fixture used a constructed ledger whose digest recomputes.
- **J5.** J-Rig also emits a Wald `standard_error`. It is not carried, because method 129 forbids
  Wald intervals for decisions.

## 5. `claude plugin eval` adapter gaps

- **P1.** **The default of 3 runs is below every floor in method 129.** A threshold of 0.50 needs
  4 runs even with zero failures. Plugin-eval evidence therefore maps to `UNDER_SAMPLED` unless
  `--runs` is raised. The maximum of 50 runs supports a lower-bound threshold of at most 0.92 with
  no failures.
- **P2.** `overallScore`, `meanDelta`, and the per-case `score` and `delta` are weighted aggregates
  across graders and cases. C3 forbids carrying them, so the adapter recomputes per-grader counts
  from per-run results. The names of those per-run fields are not yet documented.
- **P3.** Plugin eval scores runs that ended on an API error as 0, while method 129 excludes
  harness failures from `n`, so the adapter must not reuse plugin eval's scores. Time-outs appear
  only as free text in `error`, so the adapter cannot tell an agent time-out from an
  infrastructure one. **Recommendation:** a cell with an unclassifiable time-out is not decided and
  is re-run, which follows method 129 §3's unrecovered-shortfall rule. The fixture counts the
  time-out as a harness failure; its decision is `UNDER_SAMPLED` either way.
- **P4.** There is no resolved model id in the output, and the judge model defaults to the alias
  `haiku`. The pins must come from protected invocation configuration, and CI must pass full model
  ids. Otherwise the row cannot satisfy `pins`.
- **P5.** Cases and graders carry no versions. The adapter hashes the case prompt and the grader
  file from the suite, so it needs the suite directory, not just the result.
- **P6.** An LLM grader takes a 2-of-3 vote and has no Unknown answer, so `unknown` is 0 by
  construction. There is no judge card, so the gate refuses judged criteria with
  `JUDGE_UNVALIDATED` until one exists.
- **P7.** With-only graders (`scored: false`) have no baseline arm. They map to a cell entry
  without `baseline`.
- **P8.** The result was not run by us, so `provenance_class` is `reported`.

## 6. Field coverage

`populated`: filled from the emitter's output. `derived`: computed by the emitter or adapter from
its output. `constructed`: filled for this fixture only; a real emitter needs new work. `absent`:
the field is omitted because it does not apply.

| Field | J-Rig | plugin eval |
|---|---|---|
| `methods.stats` | populated | populated |
| `methods.judge` | absent (no card, D4) | absent (no card, D4) |
| `methods.task` | constructed (J4) | absent |
| `suite_role` | constructed (J4) | constructed |
| `provenance_class` | populated (`executed`) | populated (`reported`) |
| `case_ledger_digest` | constructed (J4) | constructed |
| `split` | absent (J4) | absent |
| `pins.model_id` | constructed (J3) | from protected invocation config (P4) |
| `pins.judge_model_id` | populated from grade metadata | from protected invocation config (P4) |
| `pins.harness` | populated | populated from `claudeVersion` |
| `pins.sandbox_image_digest`, `mcp_recording_digest` | absent (J4) | absent; recordings are committed in the suite but not digested in the output |
| `run_completeness.partial` | populated | populated from `partial` |
| `run_completeness.skipped_graders` | populated | derived from `skippedPaidGraders` |
| `reward_hack_flags` | populated (empty: no detector) | populated (empty: no detector) |
| `regraded_from`, `optimiser_row_ref` | absent | absent |
| `cells[].cell` | populated | derived (P5) |
| `cells[].criterion_id` | populated | populated from grader name |
| `cells[].criterion_type` | absent (J4) | absent |
| `cells[].counts` | populated; `unknown` derived (J1) | derived (P2, P3) |
| `cells[].interval`, `pass_k` | populated / derived | derived |
| `cells[].baseline` | derived (D1) | derived (D1, D2) |
| `cells[].judge` | absent (D3) | absent (D3, P6) |
| `cells[].decision` | derived | derived (P1) |

## 7. How to check

```sh
python3 -I -c "
import json, jsonschema
schema = json.load(open('000-docs/018a-AA-EVAL-vnext-draft-measurement-schema.json'))
jsonschema.Draft202012Validator.check_schema(schema)
validator = jsonschema.Draft202012Validator(schema)
bundle = json.load(open('000-docs/018b-AA-EVAL-vnext-two-emitter-fixtures.json'))
for name in ('jrig', 'plugin_eval'):
    errors = [e.message for e in validator.iter_errors(bundle[name]['fixture']['measurement'])]
    print(name, errors or 'valid')
"
```

Output on 2026-12-12: `jrig valid` and `plugin_eval valid`.

Two negative checks behave as intended. A fixture altered to name a `wald` interval and to add a
skill-level `skill_pass_rate` is rejected with two errors. Each `case_ledger_digest` is
recomputed from the bundled ledger and matches.
