# @dependency-risk-radar/github-action

Bundled JavaScript GitHub Action for Dependency Risk Radar.

```yaml
- uses: dependency-risk-radar/action@v1
  with:
    config: dep-risk.config.yaml
    fail-on-policy: true
```

The release artifact includes a bundled `dist/index.js` built with `@vercel/ncc`, so consumers do not need `node_modules` in the action checkout.
