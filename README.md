# `@intentsolutions/core`

The spec authority kernel for agent-native artifacts.

<!-- intent-select-partner:start -->
<p><a href="https://intentsolutions.io/"><img src="https://raw.githubusercontent.com/intent-solutions-io/.github/b82af5d3e7951d85e39ea9e65cc24ee8278722a7/assets/brand/claude-select-partner.svg" alt="Intent Solutions: Claude Partner Network Select Services Partner" width="300" height="95" /></a></p>

Intent Solutions is a Claude Partner Network Select Services Partner.
<!-- intent-select-partner:end -->

Part of the **[Intent Eval Platform](https://github.com/intent-solutions-io/intent-eval-platform)** — the umbrella grouping the platform's six repos: five converge via a shared Evidence Bundle schema (`intent-eval-core`, `intent-eval-lab`, `audit-harness`, `j-rig-skill-binary-eval`, `intent-rollout-gate`), plus `intent-eval-dashboard` as a satellite consumer (not part of the convergence taxonomy).

[![npm](https://img.shields.io/npm/v/@intentsolutions/core?color=cb3837&logo=npm)](https://www.npmjs.com/package/@intentsolutions/core)
[![CI](https://github.com/jeremylongshore/intent-eval-core/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/jeremylongshore/intent-eval-core/actions/workflows/ci.yml)
[![License](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)
[![Provenance](https://img.shields.io/badge/sigstore-provenance-066da5)](https://www.npmjs.com/package/@intentsolutions/core)

[![ko-fi](https://ko-fi.com/img/githubbutton_sm.svg)](https://ko-fi.com/U5S225PTME)

Shared contracts for the [Intent Eval Platform](https://github.com/jeremylongshore/intent-eval-lab) — TypeScript types, JSON Schemas, Zod validators, and state machines for runtime evidence and authoring artifacts.

> **Package version — v0.14.0.** Published versions are listed on [npm](https://www.npmjs.com/package/@intentsolutions/core) and [PyPI](https://pypi.org/project/intent-eval-core/). Contracts follow SemVer. npm releases carry Sigstore provenance — verify the installed release via `npm audit signatures`.

## Install

```bash
# Types and JSON Schemas (Zod is an installed package dependency)
pnpm add @intentsolutions/core

# Types + Zod runtime validators
pnpm add @intentsolutions/core zod
```

## Quick import surface

```ts
// Types
import type { EvalSpec, EvalRun, GateResultV1, Uuidv7 } from '@intentsolutions/core';

// JSON Schema (draft 2020-12) — language-agnostic
import gateResultSchema from '@intentsolutions/core/schemas/v1/gate-result.schema.json' with { type: 'json' };

// Zod validators (opt-in; tree-shakable)
import { GateResultV1Schema } from '@intentsolutions/core/validators/v1/gate-result-v1';
const parsed = GateResultV1Schema.parse(payload);

// State machine helpers
import { evalRunTransitions, canTransition } from '@intentsolutions/core';
canTransition(evalRunTransitions, 'queued', 'running'); // true
```

## Draft namespace (not a contract)

`@intentsolutions/core/draft/vnext` and `@intentsolutions/core/schemas/draft/vnext/*` hold the
draft of the evidence contract vNext (RFC `000-docs/017`). They are **outside semantic
versioning**: any release may change or remove them without a major version. Every schema `$id`
there is a `urn:intent-eval-core:draft:vnext:` name, every write validator refuses production
signing, and the conformance vectors are synthetic. Do not build on them except to review the
draft.

## What this is

`intent-eval-core` maintains the platform's shared contracts in two schema families:

- **Runtime tier** (`schemas/v1/`) — contracts for the 16 canonical platform entities (the 13 from Blueprint B § 2 + `SkillVersion` per DR-028 T1 + `UsageEvent` and `HumanReview` per DR-103 D1):
  - **TypeScript interfaces** for every entity
  - **JSON Schemas** as the language-neutral wire format
  - **Zod validators** for runtime validation at every trust boundary
  - **State machines** governing entity transitions
- **Authoring tier** (`schemas/authoring/v1/`) — the **Spec Authority Kernel (SAK)**: the single internal source of truth for authoring-artifact validity (skills, plugins, agents, MCP configs, hooks, marketplace catalogs). Each contract composes an upstream-base (the open standard) + the three universal folds + an IS overlay. `skill-frontmatter` is the published walking skeleton (DR-044 D7).

It is **not**:

- A runtime — execution lives in dedicated runtime packages
- A judge — behavioral evaluation lives in `@j-rig/*`
- A harness — deterministic gates live in `audit-harness`

Every validator in the platform — `audit-harness` deterministic gates, `j-rig` behavioral evaluators, `intent-rollout-gate` decision shell — depends on this package for canonical contract definitions. One source of truth, many consumers.

### Authority and upstream sources

For authoring artifacts, **canonical means canonical for Intent Solutions marketplace acceptance**. The upstream base follows captured specifications; the IS overlay expresses our additional acceptance requirements. Our schemas are Apache-2.0 original works, without a warranty of conformance to third-party specifications. Passing an authoring schema is a deterministic lint result, not vendor certification or a signed attestation.

The upstream sources are the [Agent Skills specification](https://agentskills.io/specification), [Anthropic's Claude Code documentation](https://code.claude.com/docs/en/overview), and the [Model Context Protocol specification](https://modelcontextprotocol.io/specification/2025-11-25). The lab's [public coverage map](https://github.com/jeremylongshore/intent-eval-lab/blob/main/specs/lineage/coverage-map.json) and [source registry](https://github.com/jeremylongshore/intent-eval-lab/blob/main/specs/upstream-surface-registry.v1.json) expose the captured sources and tracked coverage. Captures can lag upstream; the internal 6767-h prose-sync document does not replace those sources.

Delivered scope follows the schema indexes: [`authoring/v1`](schemas/authoring/v1/index.json) marks `skill-frontmatter` as `PUBLISHED` and the other five authoring contracts as `SHIPPED-INTERNAL`; [`authoring/v2`](schemas/authoring/v2/index.json) marks all six strict profiles as `SHIPPED-INTERNAL`. Packaging a schema does not promote its lifecycle. The marketplace's switch from advisory checks to blocking checks remains separately gated; this authority claim does not announce that switch.

These public-positioning rules implement [DR-049 D-SAK-1/2/4](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/049-AT-DECR-isedc-class-1-charter-ratification-2026-06-10.md) and [DR-081's delivered-scope rider](https://github.com/jeremylongshore/intent-eval-lab/blob/main/000-docs/081-AT-DECR-isedc-sak-class-1-charter-ratification-2026-06-17.md). README, package, blog, and marketplace descriptions use the opening one-liner and this scope. Architecture terminology stays in engineering documentation; changes to the public one-liner retain the CMO veto defined in those decisions.

### Eval-spec identity

`EvalSpec` in this package is the canonical kernel contract. The skill-specific
J-Rig document is a profile named `SkillEvalSpec` and must be adapted to the
kernel contract before it participates in shared evidence or rollout lineage.
The boundary and migration rules are recorded in [`000-docs/012-AT-SPEC-eval-substrate-contract-identity-2026-08-01.md`](000-docs/012-AT-SPEC-eval-substrate-contract-identity-2026-08-01.md).

## Architecture

This package is bound by the Intent Eval Platform's Phase A foundation, all on `main` of `intent-eval-lab`:

| Document | Role |
| --- | --- |
| **DR-010** — ISEDC Session 4 widened-scope lock | Governance, TS-primary signing surfaces, unification thesis (every validator emits Evidence Bundle) |
| **Blueprint A** — Ecosystem Master Blueprint | 12 binding principles, 5-repo taxonomy, anti-goals |
| **Blueprint B** — Platform Runtime Blueprint | 13-entity canonical domain model, `gate-result/v1` predicate contract |
| **Blueprint C** — Repo Blueprint Template | The template this repo's blueprint applies |
| **Canonical Glossary** | Platform terminology — every doc cites here |

The per-repo blueprint for `intent-eval-core` itself ships under epic `iec-E10` (Blueprint C application).

## License

Apache License 2.0 — see [LICENSE](LICENSE).

The kernel is permissively licensed so every downstream consumer (commercial, OSS, internal) can depend on it without friction. The platform's enforcement scripts (`audit-harness`) ship under Apache-2.0 for the same reason — the whole Intent Eval Platform is Apache-2.0.

## Status

Phase A foundation complete (2026-05-15). First public release `v0.1.0` shipped (2026-05-17) — closes epics `iec-E01` (scaffold), `iec-E02` (13 entities + gate-result/v1), `iec-E03` (JSON Schemas), `iec-E04` (Zod validators), `iec-E09` (NPM publishing). Track progress at:

- Bead workspace: `~/000-projects/.beads/` (prefix `iec-`)
- Plane sub-module: **Intent Eval Core — Kernel** in [LAB project](https://projects.intentsolutions.io)
- Master plan: `~/.claude/plans/se-the-council-bubbly-frog.md`

Private dashboard producer verification: [canonical evidence guide](000-docs/013-AT-SPEC-canonical-dashboard-evidence-2026-10-12.md).
