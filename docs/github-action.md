# GitHub Action

```yaml
name: Dependency Risk Radar
on: [pull_request]
jobs:
  dep-risk:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: dependency-risk-radar/action@v1
        with:
          config: dep-risk.config.yaml
          comment-pr: true
          fail-on-policy: true
```

Inputs:

- `config`
- `format`
- `comment-pr`
- `fail-on-policy`
- `token`

Outputs:

- `repository-risk-score`
- `policy-status`
- `report-path`

The Action reuses `@dependency-risk-radar/core`, writes reports under `dep-risk-reports`, emits annotations, and can comment on pull requests.

Release builds bundle the Action with `@vercel/ncc` into `packages/github-action/dist/index.js`. The committed release artifact must be standalone for `uses:` consumers.
