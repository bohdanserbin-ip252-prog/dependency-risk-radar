# Dogfooding

Dogfooding tracks representative scans used before v1.0 completion.

| Target | Type | Command | Result |
| --- | --- | --- | --- |
| `packages/test-fixtures/npm-basic` | npm fixture | `node packages/cli/dist/index.js scan packages/test-fixtures/npm-basic --format json --offline` | PASS: JSON parsed; policy `fail`; 4 dependencies; repository score 25 |
| `packages/test-fixtures/pip-requirements` | Python fixture | `node packages/cli/dist/index.js scan packages/test-fixtures/pip-requirements --format json --offline` | PASS: JSON parsed; dependencies `internal-tool,pytest,requests,unpinned-lib` |
| `examples/monorepo` | pnpm-style local example | `node packages/cli/dist/index.js scan examples/monorepo --format markdown --offline` | PASS: Markdown rendered with repository risk 25/100 and policy failures |
| `expressjs/express` shallow clone | real OSS npm repo | `node packages/cli/dist/index.js scan /tmp/dep-risk-dogfood/express --format json --offline` | PASS: 44 dependencies; ecosystem `npm`; repository score 25; policy `fail` |
| `pallets/flask` shallow clone | real OSS Python repo | `node packages/cli/dist/index.js scan /tmp/dep-risk-dogfood/flask --format json --offline` | PASS: 8 dependencies; ecosystem `pypi`; repository score 25; policy `fail` |
| `vitejs/vite` shallow clone | real OSS pnpm workspace repo | `node packages/cli/dist/index.js scan /tmp/dep-risk-dogfood/vite --format json --offline` | PASS: 394 dependencies; ecosystem `npm`; repository score 25; policy `fail` |

Real OSS scans are offline scans of cloned public repositories. Policy failures are expected with conservative default policy because unknown licenses and broad ranges are treated as review-worthy risk.
