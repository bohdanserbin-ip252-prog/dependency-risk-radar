# PLAN

## Goal

Implement Dependency Risk Radar v1.0 as a working TypeScript CLI, core library, and GitHub Action with offline-safe verification.

## Current Strategy

Harden the completed RC into a stable v1.0 release candidate by fixing package versions, package contents, GitHub Action bundling, release verification, and release documentation without publishing externally.

## Phases

- [x] Inspect relevant code and constraints.
- [x] Create goal-loop contract and working-memory files.
- [x] Scaffold npm workspace, packages, docs, examples, fixtures, and config.
- [x] Add RED tests for core behaviors.
- [x] Implement core parsers, graph, metadata/cache, risk, policy, and reporters.
- [x] Implement CLI and GitHub Action wrapper.
- [x] Complete docs and dogfooding evidence.
- [x] Run final verification and update acceptance evidence.
- [x] Add release validation tests/scripts for stable package and Action artifacts.
- [x] Bundle the GitHub Action and make npm package dry-runs clean.
- [x] Update release docs/checklist and final verification evidence.

## Open Decisions

- Real OSS dogfooding is desirable but may depend on network/time. Local representative fixtures are acceptable unless a later run can safely add real OSS scans.
- Config readiness has non-blocking gaps: `model_context_window` and `model_auto_compact_token_limit` are unset; `model_reasoning_effort` is `xhigh` instead of the goal-forge recommended `high`.
- Publishing to npm/GitHub remains gated by `CONTROL.md`; stable release means locally verified release artifacts and dry-runs, not external publication.
