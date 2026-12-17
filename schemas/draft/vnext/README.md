# Evidence contract vNext: draft schemas

**DRAFT. Not frozen. Not valid for production signing.**

Everything in this directory is a working draft of the evidence contract vNext. It implements the
draft direction of the council review (intent-eval-lab `000-docs/132`) as revised in Core RFC 017
(`000-docs/017`, revision 2026-12-16). The owner has not ruled on that review. Nothing here is a
contract, and the first production signature of any definition here is reserved to the owner.

`gate-result/v1` is not changed by anything in this directory. Its canonical schema is
`schemas/v1/gate-result.schema.json`, and a test pins its bytes.

## What is here

| File                          | What it is                                                                                  |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `index.json`                  | Catalog of the draft artifacts, with the draft status of each.                              |
| `measurement.schema.json`     | The proposed `measurement` member of `gate-result/v1`, revision 2. Supersedes draft `018a`. |
| `case-ledger.schema.json`     | Body of the proposed `case-ledger/v1` predicate.                                            |
| `judge-card.schema.json`      | Body of the proposed `judge-card/v1` predicate.                                             |
| `split-manifest.schema.json`  | Body of the proposed `split-manifest/v1` predicate.                                         |
| `split-burn.schema.json`      | Body of the event that burns a held-out split. Its identifier is this draft's proposal.     |
| `reason-codes.json`           | Decision reason-code registry `iep-reasons`, version 1. Append-only.                        |
| `reason-codes.schema.json`    | Schema of the registry document.                                                            |
| `limits-profile.json`         | Evidence limits profile `iep-limits`, version 1. **Every number is a placeholder.**         |
| `limits-profile.schema.json`  | Schema of the limits profile document.                                                      |
| `conformance/`                | Synthetic positive and negative vectors with the expected result and reason of each.        |

## How a draft is marked

- Every JSON file carries `"$comment": "DRAFT. Not frozen. Not valid for production signing."`.
- Every schema `$id` is a `urn:intent-eval-core:draft:vnext:…` name. No identifier under a web host
  is minted here.
- The intended final predicate types are recorded in `index.json` so that draft rows can be signed
  to the staging transparency log under the final identifiers. Recording them mints nothing.
- Every draft write validator takes the signing mode as a required option and refuses
  `rekor_production`.

## Producer shape and reader rule

Each `*.schema.json` here is the **producer** shape: closed objects and closed value sets. A reader
must not validate with it. A reader:

- drops a member it does not know;
- treats a value it does not know (an enumerated value, a reason code, a method id, a role, a
  format or registry version) as **not valid**. Such a value never counts as a pass and is never
  valid-and-ignored;
- reads each row on its own. One row that is not valid does not reject the bundle.

A JSON Schema cannot express the cross-field rules (counts against statistics, a pass above a
not-pass cell, a partial run with a pass, and the rest). The write-side validator enforces them,
and the vectors in `conformance/` show each one.

## Using it

The package exposes the draft only under explicit draft subpaths:

```ts
import {
  validateDraftGateResultRowForWrite,
  readDraftGateResultRow,
} from '@intentsolutions/core/draft/vnext';
import measurementSchema from '@intentsolutions/core/schemas/draft/vnext/measurement.schema.json' with { type: 'json' };
```

Nothing in this directory is re-exported from the package root or from `validators/v1`.

## Limits

Limits live in `limits-profile.json`, not in any predicate, and are enforced on both sides. A
producer over a limit refuses to emit and splits the evidence into several rows. A consumer treats
an over-limit row as not-pass. Nothing is ever truncated. The numbers in version 1 are placeholders
until they are set from measured staging rows.
