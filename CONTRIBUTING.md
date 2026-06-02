# Contributing

Thanks for helping improve Dependency Risk Radar.

## Development

```bash
npm install
npm test
npm run typecheck
npm run build
```

The default test suite must not require live network access. Add fixture metadata under `packages/test-fixtures/**/dep-risk.metadata.json` when a test needs registry, advisory, license, or maintenance signals.

## Pull Request Expectations

- Keep core logic independent of GitHub Action APIs.
- Add or update tests for parser, policy, risk, or reporter behavior.
- Do not execute dependency code in tests or scanners.
- Document new network calls and ensure `--offline` disables them.
- Keep config changes backward-compatible after v1.0.

## Release Checks

Before a release PR or tag:

```bash
npm run clean
npm run build
npm run lint
npm test
npm run verify:release
npm run pack:dry-run
```

Do not publish packages, move release tags, or sign artifacts without maintainer approval.

## Commit Style

Use an intent line plus useful trailers when appropriate:

```text
Implement npm lockfile parser

Constraint: offline fixture tests only.
Tested: npm test
Scope-risk: parser behavior for scoped packages.
```
