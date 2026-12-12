# `intent-eval-core/000-docs/` — Index

Document filing standard: **Document Filing Standard v4.3** (lives outside this repo at `002-command-bible/DOCUMENT-FILING-STANDARD-v3.0.md`; despite the path name, the version is v4.3).

Naming: `NNN-CC-ABCD-description-YYYY-MM-DD.md` where:

- `NNN` is the next sequential 3-digit number (chronological)
- `CC` is the category-type code:
  - `AA` — After-action / audit / archive
  - `AT` — Architectural / technical authority docs
  - `DR` — Decision Records (reserved; canonical home is `intent-eval-lab/000-docs/`)
  - `RR` — Research / recon
  - `PP` — Planning / proposal
- `ABCD` is the sub-category code (e.g., `AACR` = After-Action Critical Review, `ARCH` = Architecture)
- `description` is kebab-case
- Date is the landing date (when the doc was first committed)

## Inventory

| ID | Title | Date | Category | Status |
| --- | --- | --- | --- | --- |
| 001 | [Release v0.1.0 AAR](001-AA-AACR-release-v0.1.0-2026-05-17.md) | 2026-05-17 | AA-AACR | committed |
| 002 | [Per-repo blueprint (applies Blueprint C)](002-AT-ARCH-repo-blueprint-2026-05-18.md) | 2026-05-18 | AT-ARCH | NORMATIVE (binding authority for this repo) |
| 003 | [Core repo boundary doctrine](003-AT-STND-core-repo-boundaries-2026-05-18.md) | 2026-05-18 | AT-STND | NORMATIVE (boundary enforcement; pairs with FORBIDDEN.md + ALLOWLIST.md + scripts/check-boundaries.ts) |
| 004 | [Testing SOP + CI/CD bootstrap AAR](004-AT-AAR-testing-cicd-bootstrap-2026-05-19.md) | 2026-05-19 | AT-AAR | informational (iec-E12 ratify-and-close) |
| 005 | [appaudit DevOps playbook](005-AA-AUDT-appaudit-devops-playbook.md) | 2026-05-20 | AA-AUDT | informational |
| 006 | [v0.2.0 additive schema evolution AAR](006-AA-AACR-v0.2.0-additive-schema-evolution-2026-06-03.md) | 2026-06-03 | AA-AACR | shipped (iec-E12 reconciled; v0.2.0 tagged + published; historical release record) |
| 007 | [Emit signed gate-result evidence for the dashboard](007-DR-RFC-emit-evidence-dashboard-ingest-2026-06-07.md) | 2026-06-07 | DR-RFC | accepted (nr75.4; emit engine + release.yml job) |
| 008 | [Schema-policy eval — marketplace-tier foundation](008-AA-EVAL-schema-policy-marketplace-tier-2026-06-09.md) | 2026-06-09 | AA-EVAL | closes audit C2 (foundation sound; coverage boundary measured) |
| 009 | [CompositionDag wire format normative spec](009-DR-RFC-compositiondag-wire-format-2026-06-10.md) | 2026-06-10 | DR-RFC | accepted (iec-deferral-F; locks CompositionDag serialization) |
| 010 | [ID + event-ID invariants](010-AT-STND-id-and-event-id-invariants-2026-06-13.md) | 2026-06-13 | AT-STND | NORMATIVE (iec-E06 invariant register; kernel-vs-runtime generation boundary) |
| 011 | [SkillVersion signing state machine (DR-028 T1 / DR-085 D1 deferred)](011-AT-DECR-skillversion-signing-state-machine-2026-07-09.md) | 2026-07-09 | AT-DECR | RATIFIED (acting-CTO, aon3.4; additive six OPTIONAL fields + staging-first state machine + both-directions cross-field invariant; kernel 0.10.0) |
| 012 | [Eval-substrate contract identity](012-AT-SPEC-eval-substrate-contract-identity-2026-08-01.md) | 2026-08-01 | AT-SPEC | IMPLEMENTATION APPLICATION — core `EvalSpec` remains canonical; J-Rig's skill-shaped profile is `SkillEvalSpec` with an explicit adapter and lineage; recorded against kernel 0.10.0; master plan `IEP-EVAL-EVOLUTION-001`; bead `bd_000-projects-htjt.1`. |
| 013 | [Canonical dashboard evidence](013-AT-SPEC-canonical-dashboard-evidence-2026-10-12.md) | 2026-10-12 | AT-SPEC | IMPLEMENTED — canonical payload hashing, projection consistency and mutation contracts for the private evidence producer. |
| 014 | [Typed trajectory assertion pair review](014-AT-DECR-pair-trajectory-assertions-2026-10-12.md) | 2026-10-12 | AT-DECR | RATIFIED for source integration with structural pattern validation |
| 015 | [YAML substitution policy baseline](015-AA-EVAL-yaml-shell-substitution-baseline-2026-10-19.md) | 2026-10-19 | AA-EVAL | Measured; kernel targets not met against marketplace labels; policy follow-up `9pey` remains open. |
| 016 | [Kernel adoption disposition packet](016-PP-PLAN-kernel-adoption-disposition-2026-11-12.md) | 2026-11-12 | PP-PLAN | PROPOSED — owner decisions unset; skill-card, capability and evaluation-profile review for bead6fwn / issue90; no schema adoption or release. |
| 017 | [Evidence contract vNext design](017-DR-RFC-evidence-contract-vnext-2026-12-12.md) | 2026-12-12 | DR-RFC | PROPOSED — design for the one-way-door review; reserves no field name or URI; blocked for release on the gate-result reader fix (#142). |
| 018 | [Evidence contract vNext two-emitter validation](018-AA-EVAL-evidence-contract-vnext-two-emitter-validation-2026-12-12.md) | 2026-12-12 | AA-EVAL | Design validation — J-Rig and mapped `claude plugin eval` fixtures validate against the draft schema (`018a`, `018b`); five design changes folded into 017 §11; emitter and adapter gaps listed. Unsigned; reserves nothing. |

## Cross-repo authority chain

This repo's `000-docs/` is **downstream** of `intent-eval-lab/000-docs/`. Canonical decisions live in the lab; this repo's docs are repo-local applications (AARs, per-repo blueprints) plus repo-specific decision records (none yet at v0.1.0).

The authority chain for any doc in this directory:

1. Blueprint A (lab) — ecosystem constitution
2. Blueprint B (lab) — runtime + canonical domain model
3. Blueprint C (lab) — per-repo blueprint template
4. Canonical Glossary (lab)
5. Binding DRs cited in this doc's frontmatter (lab)
6. This per-repo blueprint (002-AT-ARCH) — NORMATIVE for this repo
7. Other docs in this directory — informative unless explicitly marked NORMATIVE

Drift from a higher-authority doc is treated as drift from the constitution itself.
