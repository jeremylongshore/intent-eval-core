# Conformance vectors (synthetic)

**DRAFT. Not frozen. Not valid for production signing.**

These vectors are **synthetic**. Every input was built by hand to exercise one rule. None is
evidence from a real run, and no identifier, digest, model id or count in them describes a real
system. Their expected results were written by hand and are checked against the draft validators
and the draft JSON Schemas by `src/validators/draft/vnext/conformance.test.ts`.

## Files

| File                             | Subject                                                            |
| -------------------------------- | ------------------------------------------------------------------ |
| `measurement-write.vectors.json` | A `gate-result/v1` row with the draft `measurement` member, write. |
| `measurement-read.vectors.json`  | The same row, read by a forward-compatible reader.                 |
| `case-ledger.vectors.json`       | The case ledger body.                                              |
| `judge-card.vectors.json`        | The judge card body.                                               |
| `split.vectors.json`             | Split manifest, split-burn event, and a ledger checked against one. |
| `reason-codes.vectors.json`      | The registry document and its append-only rule.                    |
| `limits.vectors.json`            | The limits profile and its ratchet rule.                           |

## Vector format

```text
id          unique, stable
title       what the vector shows
covers      (optional) the negative control of record 132 exit criterion E5 it exercises
operation   which check to run (see below)
note        (optional) anything a reader needs to know about how the input was built
context     what the caller supplies beside the document
input       the document  (or `previous` and `next` for a rule between two versions)
expect
  result       accepted | refused        for a write, a validation or a version rule
               valid | not_valid         for a read or a cross-document check
  rules        the rule identifiers reported, sorted, without repeats. Empty for a positive vector,
               except a split burn that applies despite values it does not know (§ 8 rule 8).
  json_schema  accepts | rejects | not_applicable: what the producer JSON Schema alone says
  self_consistent_pass, measurement   (read_row only)
```

`not_valid` means: record the row as not covered and never count it as a pass. It is not an
instruction to reject the bundle.

Where `json_schema` is `accepts` on a refused vector, the JSON Schema cannot see the problem and
only the validator catches it. Where it is `rejects` on a valid **read** vector, the input carries a
member from a later revision: a reader drops it, and the closed producer schema refuses it, which is
why a reader must not validate with the producer schema.

## Operations

| Operation                    | Validator                                         | Context                                                                         |
| ---------------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------- |
| `write_row`                  | `validateDraftGateResultRowForWrite`              | `signing_mode`, `serialized_bytes`                                              |
| `read_row`                   | `readDraftGateResultRow`                          | `serialized_bytes`, `signer`, `expected_input_hash`, `case_ledger` (optional)   |
| `write_case_ledger`          | `validateDraftCaseLedgerForWrite`                 | `signing_mode`, `serialized_bytes`                                              |
| `read_case_ledger`           | `readDraftCaseLedger`                             | `serialized_bytes`                                                              |
| `write_judge_card`           | `validateDraftJudgeCardForWrite`                  | `signing_mode`                                                                  |
| `read_judge_card`            | `readDraftJudgeCard`                              | none                                                                            |
| `write_split_manifest`       | `validateDraftSplitManifestForWrite`              | `signing_mode`                                                                  |
| `read_split_manifest`        | `readDraftSplitManifest`                          | none                                                                            |
| `write_split_burn`           | `validateDraftSplitBurnForWrite`                  | `signing_mode`                                                                  |
| `read_split_burn`            | `readDraftSplitBurn`                              | none                                                                            |
| `check_ledger_against_split` | `checkDraftCaseLedgerAgainstSplit`                | `held_out`: the manifest, its content digest and the known burn events          |
| `validate_registry`          | `validateDraftReasonCodeRegistry`                 | none                                                                            |
| `check_registry_append_only` | `checkDraftReasonCodeRegistryAppendOnly`          | none (`previous`, `next`)                                                       |
| `validate_limits_profile`    | `validateDraftLimitsProfile`                      | none                                                                            |
| `check_limits_ratchet`       | `checkDraftLimitsRatchet`                         | none (`previous`, `next`)                                                       |

`serialized_bytes` is the UTF-8 byte length of the signed JSON and is supplied by the caller. The
over-limit vectors declare a length over the limit instead of carrying the padding.

A `case_ledger` context with `status: "resolved"` carries what a verifier established:
`content_sha256` is the SHA-256 of the RFC 8785 canonical JSON of `content`, and `subject_sha256` is
the subject digest of the ledger's own statement. The kernel does not hash, fetch or verify
signatures; the verifier does, and passes the results in.

## The nine negative controls of exit criterion E5

| Control                                      | Vectors                                    |
| -------------------------------------------- | ------------------------------------------ |
| Counts that disagree with the statistics     | `MW-N01`, `MR-N01`, `MR-N17`               |
| A ledger digest that resolves to nothing     | `MR-N02`, `MR-N03`                         |
| `reported` presented as `executed`           | `MW-N04`, `MW-N05`, `MR-N04`, `MR-N23`     |
| An unknown reason code                       | `MW-N06`, `MW-N07`, `MR-N05`, `MR-N06`     |
| An over-limit row                            | `MW-N09`, `MW-N10`, `MR-N07`, `MR-N25`     |
| A dev-split result presented as held-out     | `SP-N12`, `SP-N13`, `SP-N14`               |
| A row replayed from another revision         | `MR-N08`, `MR-N26`                         |
| A pass above a not-pass cell                 | `MW-N02`, `MR-N05`, `MR-N09`               |
| A partial run with a pass                    | `MW-N03`, `MR-N10`                         |

Revision 2 of `measurement` holds the `split` member out, so a row cannot itself claim a split. A
held-out claim exists only in the case ledger, and the control is exercised there, against the
split manifest and the burn events.
