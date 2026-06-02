<goal>
Implement Dependency Risk Radar v1.0 as a production-usable open-source TypeScript monorepo in this repository, based on `/home/tetra/Downloads/05-dependency-risk-radar-plan.md`.

The deliverable is a working CLI, reusable core library, and GitHub Action that scan npm/yarn/pnpm and Python dependency manifests or lockfiles, compute explainable dependency and repository risk, enforce policy-as-code, and emit table, JSON, Markdown, SARIF, and CycloneDX reports with offline-safe tests.
</goal>

<context>
Canonical product plan: `/home/tetra/Downloads/05-dependency-risk-radar-plan.md`.

Repository starts as an empty git repository at `/home/tetra/Documents/Dependency Risk Radar`.

Read first on every continuation:
- `AGENTS.md`
- `GOAL.md`
- `PLAN.md`
- `CONTROL.md`
- `ATTEMPTS.md`
- `NOTES.md`

Initial discovery commands:
- `git status --short --branch`
- `rg --files`
- `npm --version && node --version`

Expected top-level project shape:
- `packages/core`
- `packages/cli`
- `packages/github-action`
- `packages/test-fixtures`
- `docs`
- `examples`
- `.github`
- `dep-risk.schema.json`
</context>

<constraints>
- Respond in Ukrainian unless the user explicitly asks otherwise.
- Use TypeScript for core, CLI, and GitHub Action.
- Core logic must not depend on GitHub Action APIs.
- Do not execute dependency code, install scripts, package scripts from scanned projects, or arbitrary user project code.
- Do not read `.env`, credentials, secrets, or private registry tokens during scans.
- All live network access must be documented and disabled by `--offline`; default tests must not require live network.
- Do not add a mandatory cloud backend.
- Do not publish to npm or GitHub, sign release artifacts, or create external accounts without explicit user approval.
- Support v1.0 ecosystems only: npm/yarn/pnpm and Python requirements/pyproject/poetry/pipenv. Post-v1 ecosystems are out of scope.
- Prefer conservative risk defaults and explainable findings over aggressive false positives.
- Keep unrelated git changes untouched.
</constraints>

<scorecard>
Primary score: v1.0 acceptance checklist completion.

Passing threshold:
- 100% of `done_when` items are complete with evidence recorded in `GOAL.md` Progress.
- `npm test`, `npm run typecheck`, and `npm run build` all pass.
- CLI smoke checks on npm and Python fixtures pass without live network.
- No default test depends on live metadata services.

Regression checks:
- Parser fixtures cover npm package-lock, yarn classic lock, pnpm lock/workspace, requirements, pyproject, poetry lock, and Pipfile.lock.
- Reporter tests cover JSON, Markdown, SARIF, and CycloneDX.
- Policy tests cover repository score, dependency score, vulnerability severity, license deny/unknown, install scripts, ignore expiry, and offline/cache behavior.

Scoring command or inspection path:
- Run focused test files while iterating.
- Run `npm test`, `npm run typecheck`, `npm run build`, and CLI smoke commands before final completion.
- Inspect `GOAL.md` Progress evidence before calling the goal complete.

Stop condition:
- Stop and ask if completion requires publishing, external credentials, legal release approval, production secrets, or changing scope beyond the canonical plan.
- If the same implementation approach fails twice for the same capability, record the blocker in `GOAL.md` and pivot with evidence.
</scorecard>

<done_when>
- [x] Repo contains a coherent npm workspace with `packages/core`, `packages/cli`, `packages/github-action`, `packages/test-fixtures`, `docs`, `examples`, `.github`, `dep-risk.schema.json`, `README.md`, `CONTRIBUTING.md`, `SECURITY.md`, `LICENSE`, and issue templates. Evidence: `rg --files`; `npm run build`.
- [x] Core library exports stable APIs for project detection, manifest/lockfile parsing, dependency graph construction, metadata fetching/cache, risk scoring, policy evaluation, and report rendering. Evidence: `packages/core/src/index.ts`; `npm run typecheck`.
- [x] Parsers support `package.json`, `package-lock.json`, `yarn.lock`, `pnpm-lock.yaml`, npm workspaces, pnpm workspaces, `requirements.txt`, `requirements-dev.txt`, `pyproject.toml`, `poetry.lock`, and `Pipfile.lock`, proven by fixture tests. Evidence: `npm test`; `node packages/cli/dist/index.js scan packages/test-fixtures/npm-workspaces --format json --offline`.
- [x] Risk engine emits explainable findings for vulnerability, maintenance, license, integrity, popularity, and policy categories, with dependency and repository scores in the documented 0-100 model. Evidence: `npm test`; `node packages/cli/dist/index.js explain fast-json-x packages/test-fixtures/npm-basic --offline`.
- [x] Policy engine loads and validates `dep-risk.config.yaml`, supports allow/deny licenses, severity gates, score gates, install-script gates, ignore rules with expiry, and maps failures to CLI/action exit behavior. Evidence: `npm test`; `node packages/cli/dist/index.js policy check packages/test-fixtures/npm-basic --offline` exits 1.
- [x] CLI implements `dep-risk init`, `dep-risk scan`, `dep-risk diff`, `dep-risk explain`, `dep-risk policy check`, and `dep-risk sbom` with documented flags and fixture smoke tests. Evidence: `packages/cli/src/index.ts`; `npm test`; CLI smoke commands.
- [x] Reporters emit terminal table, JSON, Markdown, SARIF, and CycloneDX SBOM; JSON schema, SARIF, and CycloneDX outputs have automated validation or structural tests. Evidence: `npm test`; SARIF smoke output `2.1.0` with 17 results; SBOM smoke output `CycloneDX` with 4 components.
- [x] Metadata layer supports disk cache, TTL, offline mode, npm/PyPI/OSV-style provider abstractions, mocked tests, secret-safe URL handling, and documented network behavior. Evidence: `packages/core/src/metadata.ts`; `packages/core/src/cache.ts`; `npm test`; `docs/privacy-security.md`.
- [x] GitHub Action provides `action.yml`, PR comment generation, annotations, artifact/report paths, outputs, and fail-on-policy behavior without duplicating core logic. Evidence: `packages/github-action/action.yml`; `packages/github-action/src/action.test.ts`; `npm test`.
- [x] Documentation covers quickstart, CLI reference, GitHub Action setup, configuration, policies, risk model, supported ecosystems, SBOM export, privacy/security model, ignore rules, and FAQ. Evidence: `docs/*.md`; `README.md`.
- [x] Default verification passes: `npm test`, `npm run typecheck`, `npm run build`, and CLI smoke scans on at least one npm fixture and one Python fixture. Evidence: final verification commands on 2026-06-02.
- [x] Dogfooding evidence exists for at least three representative repositories or local project fixtures, recorded in `docs/dogfooding.md`; use real OSS repos only if network/time makes it practical without blocking local v1.0 readiness. Evidence: `docs/dogfooding.md` includes local fixtures plus real OSS offline scans of `expressjs/express`, `pallets/flask`, and `vitejs/vite`.
- [x] Stable release hardening is complete: package versions are `1.0.0`, npm package dry-runs contain only release artifacts, GitHub Action `dist/index.js` is a bundled standalone action with no bare workspace/action imports, release verification is scripted, and release docs/checklist describe publish/tag/provenance gates without performing external publication. Evidence: `npm run clean && npm run build && npm run lint && npm test && npm run verify:release && npm run pack:dry-run && npm audit --audit-level=high` exited 0 at 2026-06-02T13:34:12Z; compiled CLI smoke returned npm fixture `fail 4 25`; SBOM smoke returned `CycloneDX 4`; Action dist inspection returned `bundled 1921412`.
</done_when>

<feedback_loop>
Fast check:
- Run targeted `vitest` tests for the package or capability just changed, expected under 30 seconds once dependencies are installed.

Cadence:
- After each parser/risk/policy/reporter implementation step.
- Before marking any `done_when` item complete.

Proxy validity:
- Fixture tests exercise lockfile/manifests and generated reports without live network, matching CI-safe usage.

Slower escalation:
- Run `npm test`, `npm run typecheck`, `npm run build`, and CLI smoke commands after each major phase and before final completion.
</feedback_loop>

<workflow>
1. Maintain `PLAN.md`, `ATTEMPTS.md`, `NOTES.md`, and `CONTROL.md`.
2. Scaffold monorepo package/workspace metadata, configs, docs skeleton, fixtures, and tests.
3. Write RED tests for core data model, parsers, policy, risk, and reporters.
4. Implement core incrementally until focused tests pass.
5. Implement CLI and action wrappers around core; add smoke and contract tests.
6. Fill required docs and examples.
7. Run broad verification, fix failures, and record evidence.
8. Only mark acceptance items complete after verified evidence is present.
</workflow>

<working_memory>
Maintain:
- `PLAN.md`: current strategy, phase checklist, open decisions.
- `ATTEMPTS.md`: meaningful approaches, commands, results, next adjustments.
- `NOTES.md`: durable discoveries and blockers.

Update cadence:
- Update `PLAN.md` when the current phase changes.
- Update `ATTEMPTS.md` after every meaningful implementation attempt or failed check.
- Update `NOTES.md` whenever a discovery should survive context compaction.
</working_memory>

<human_control_surface>
Create and maintain `CONTROL.md` as the compact human operator panel for this goal.

Before each phase change, strategic pivot, expensive step, or sidecar ingestion, reread `CONTROL.md`. If it changed, summarize the relevant change in `PLAN.md` and adapt before proceeding.

Initial knobs:
- Primary priority: production-usable local v1.0 behavior with evidence.
- Network allowed for dependency installation and optional live dogfooding; default tests must remain offline-safe.
- Approval required for publishing, external account setup, destructive git operations, changing acceptance criteria, or expanding ecosystems beyond npm/Python.
</human_control_surface>

<verification_loop>
Focused checks:
- `npm test -- <test-file-or-pattern>` while implementing a capability.
- CLI smoke commands on `packages/test-fixtures`.

Broad checks:
- `npm test`
- `npm run typecheck`
- `npm run build`
- `npm run lint` if lint is configured.

Manual inspection:
- Verify `README.md`, docs pages, `action.yml`, config schema, and generated reports match the canonical plan.
- Verify no report prints private registry credentials.
</verification_loop>

<execution_rules>
- Check git status before edits.
- Preserve unrelated user changes.
- Prefer `rg` over `grep` when available.
- Use `apply_patch` for manual edits.
- Read context files before implementation.
- Batch independent file reads in parallel when supported.
- Keep the goal scorecard current.
- Use the fastest representative feedback check while iterating.
- Run focused tests before broad tests.
- Do not paper over failures.
- Do not widen scope.
- Keep final answers concise and evidence-oriented.
</execution_rules>

<output_contract>
Final state must include the implemented project files, passing verification evidence in `GOAL.md`, and a concise Ukrainian summary listing what was built and which commands passed.

Call `update_goal { status: "complete" }` only after every `done_when` item has evidence.
</output_contract>

## Progress

- Completed: active goal detected with `get_goal`; repository inspected as empty git repo on `master`; canonical plan read from `/home/tetra/Downloads/05-dependency-risk-radar-plan.md`.
- Completed: Graphify search found no available `query_graph`/`get_neighbors`/`shortest_path` MCP tools and no local Graphify artifacts.
- Completed: Codex config readiness checked with `/home/tetra/codex-skills-src/goal-forge/scripts/inspect_codex_config.py`; `/goal` supported and project trusted, but autonomous profile has context/compact/reasoning-effort gaps.
- Completed: workspace/test fixture scaffold created and RED baseline verified with `npm test` showing 10 expected failures for missing implementation APIs.
- Completed: core API, CLI, GitHub Action helpers, live metadata abstraction, diff mode, docs, examples, and dogfooding evidence implemented; `npm test`, `npm run typecheck`, and `npm run build` pass.
- Completed: product smoke passed for npm fixture JSON scan, Python fixture JSON scan, monorepo Markdown scan, CycloneDX SBOM output, `--fail-on-policy` exit 1, and `npm audit --json` total vulnerabilities 0.
- Completed: final verification passed at 2026-06-02T13:16:44Z: `npm run lint && npm test && npm run build` exited 0 with 3 test files / 10 tests passed; `npm audit --json` reported 0 vulnerabilities. Earlier smoke checks covered SARIF, explain, npm workspace, policy check, SBOM, npm/Python/monorepo scans, and `git status --short`.
- Completed: real OSS dogfooding passed: shallow clones of `expressjs/express`, `pallets/flask`, and `vitejs/vite` scanned offline with dependency counts 44, 8, and 394 respectively.
- Completed: post-dogfooding final verification passed at 2026-06-02T13:19:33Z: `npm run lint && npm test && npm run build` exited 0, `npm audit --json` total vulnerabilities 0, and `rg '\[ \]' GOAL.md PLAN.md` found no open checkboxes.
- In progress: stable release hardening. Bridge note: feeds the new stable-release `done_when` item; output crosses into release state when package versions, npm pack dry-runs, standalone bundled Action dist, release verify script, docs, tests, build, and audit all pass.
- Completed: stable release hardening passed at 2026-06-02T13:34:12Z: versions are `1.0.0`; Action dist is ncc-bundled; `npm run verify:release`, `npm run pack:dry-run`, tests, typecheck/lint, build, audit, CLI scan smoke, and SBOM smoke pass. External npm/GitHub publishing remains gated by `CONTROL.md` and was not performed.
- Completed: all `done_when` items checked with evidence. Ready to call `update_goal complete`.
