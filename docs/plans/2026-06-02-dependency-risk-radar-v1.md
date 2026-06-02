# Dependency Risk Radar v1 Implementation Plan

**Goal:** Build a production-usable local v1.0 of Dependency Risk Radar from an empty repository.
**Context:** The canonical product plan is `/home/tetra/Downloads/05-dependency-risk-radar-plan.md`.
**Execution:** Use the active `/goal` plus `GOAL.md` as the source of truth; execute task-by-task with focused tests before broad checks.

## Task 1: Workspace Scaffold

**Goal:** Create a TypeScript npm workspace with core, CLI, GitHub Action, fixtures, docs, and examples.

**Files:** `package.json`, `tsconfig*.json`, `vitest.config.ts`, `packages/**`, `docs/**`, `examples/**`, `.github/**`, `dep-risk.schema.json`.

**Approach:** Use npm workspaces. Keep shared implementation in `packages/core`; let `packages/cli` and `packages/github-action` depend on core.

**Verification:** `npm install`, then `npm run typecheck` once source exists.

**Done when:** Workspace scripts exist and npm can discover packages.

## Task 2: Core Tests And Models

**Goal:** Lock down data contracts for package identity, dependency nodes, risk findings, reports, config, and policies.

**Files:** `packages/core/src/**/*.ts`, `packages/core/src/**/*.test.ts`, `packages/test-fixtures/**`.

**Approach:** Write fixture-driven tests first for parsers, graph construction, risk scoring, policy, and report rendering.

**Verification:** Focused `vitest` runs for core tests.

**Done when:** RED tests define the required v1.0 behavior before implementation fills it in.

## Task 3: Parsers And Graph Builder

**Goal:** Support required npm/yarn/pnpm and Python manifests/lockfiles.

**Files:** `packages/core/src/detector`, `packages/core/src/parsers`, `packages/core/src/graph`, `packages/test-fixtures`.

**Approach:** Parse structured formats with JSON/YAML/TOML helpers when available; use bounded line parsing for lockfiles and requirements where no official parser is included.

**Verification:** Parser fixture tests covering each required file type.

**Done when:** Fixture suite returns normalized dependency nodes with direct/dev/optional/workspace metadata.

## Task 4: Metadata, Cache, Risk, And Policy

**Goal:** Compute explainable scores and policy outcomes offline by default, with provider abstractions for live metadata.

**Files:** `packages/core/src/metadata`, `packages/core/src/cache`, `packages/core/src/risk`, `packages/core/src/policy`.

**Approach:** Implement cache with TTL, offline reads, mocked provider tests, conservative defaults, ignore expiry, and secret masking.

**Verification:** Unit tests for score model, policy gates, cache behavior, and secret-safe reports.

**Done when:** Dependency and repository scores plus policy violations match documented cases.

## Task 5: Reporters, CLI, And Action

**Goal:** Expose user-facing workflows through CLI and GitHub Action.

**Files:** `packages/core/src/reporting`, `packages/cli/src`, `packages/github-action/src`, `packages/github-action/action.yml`.

**Approach:** CLI commands call core. GitHub Action wraps CLI/core, sets outputs, writes annotations/comment body, and respects fail-on-policy.

**Verification:** Reporter tests, CLI smoke tests on fixtures, action contract tests.

**Done when:** Required commands and report formats work without live network.

## Task 6: Docs, Dogfooding, Final Verification

**Goal:** Complete docs and evidence for a stable local release.

**Files:** `README.md`, `docs/**`, `examples/**`, `.github/**`, `docs/dogfooding.md`, `GOAL.md`.

**Approach:** Document quickstart, CLI, action setup, configuration, policies, risk model, supported ecosystems, SBOM, privacy/security, ignore rules, and FAQ.

**Verification:** `npm test`, `npm run typecheck`, `npm run build`, CLI smoke commands, manual docs inspection.

**Done when:** Every `GOAL.md` acceptance item has evidence and the active goal can be marked complete.
