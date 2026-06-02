# Stable Release Hardening Plan

**Goal:** Turn the current Dependency Risk Radar release candidate into a locally verified stable v1.0 release artifact set.
**Context:** The project already has passing implementation tests and dogfooding evidence, but release packaging still needs hardening.
**Execution:** Use the active `/goal`; do not publish to npm or GitHub without explicit approval.

## Task 1: Release Validation

**Goal:** Add a release verifier that checks package versions, Action bundle shape, npm package dry-run contents, and required docs.

**Files:** `scripts/verify-release.mjs`, `package.json`, `packages/*/package.json`, `packages/github-action/action.yml`.

**Approach:** Make the verifier fail on `0.x` versions, unbundled Action imports, source/test leakage in packed packages, missing build artifacts, missing release docs, and missing package provenance settings.

**Verification:** Run `npm run verify:release`; first observe RED, then GREEN after hardening.

**Done when:** The verifier passes only after release artifacts are stable.

## Task 2: Version And Package Contents

**Goal:** Set release version to `1.0.0` and constrain npm package contents to distributable artifacts.

**Files:** root and workspace `package.json`, workspace `tsconfig.json`, `.gitignore`.

**Approach:** Move `.tsbuildinfo` out of `dist`, add package `files` allowlists, and update workspace dependency versions.

**Verification:** `npm pack --workspaces --dry-run --json`.

**Done when:** Pack output contains `dist` and metadata, not `src`, tests, or `tsconfig.tsbuildinfo`.

## Task 3: GitHub Action Bundle

**Goal:** Make `packages/github-action/dist/index.js` usable by `uses:` consumers without `node_modules`.

**Files:** root `package.json`, `packages/github-action/package.json`, `packages/github-action/dist/index.js`, `packages/github-action/action.yml`.

**Approach:** Add `@vercel/ncc`, compile TypeScript, then bundle Action entrypoint into `dist/index.js`.

**Verification:** `npm run build`; inspect `dist/index.js` for no bare `@actions/*` or `@dependency-risk-radar/core` imports.

**Done when:** Action `main` points at the bundled file and release verifier passes.

## Task 4: Release Documentation

**Goal:** Document stable release gates and publish steps without executing external publication.

**Files:** `docs/release-engineering.md`, `README.md`, `CONTRIBUTING.md`.

**Approach:** Add commands for build, verify, pack dry-run, provenance, tags, and human approval gates.

**Verification:** Manual read plus release verifier doc checks.

**Done when:** A maintainer can run the local release checklist before publishing.
