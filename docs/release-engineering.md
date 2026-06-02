# Release Engineering

v1.0 is considered release-ready only when local release verification passes from a clean tree.

## Local Release Gates

```bash
npm ci
npm run clean
npm run build
npm run lint
npm test
npm audit --audit-level=high
npm run verify:release
npm run pack:dry-run
```

`npm run build` runs TypeScript compilation and bundles the GitHub Action with `@vercel/ncc`. The Action release artifact is `packages/github-action/dist/index.js`; it must not rely on `node_modules` in the consuming repository.

`npm run verify:release` checks:

- package versions are `1.0.0`
- workspace package dependencies match `1.0.0`
- npm package dry-runs do not include `src`, tests, or `tsconfig.tsbuildinfo`
- package tarballs include README and LICENSE
- GitHub Action `action.yml` points to `dist/index.js`
- GitHub Action `dist/index.js` is bundled without bare `@actions/*` or workspace imports

## Publishing Checklist

Publishing is a maintainer-controlled step and must not be automated without explicit approval.

1. Confirm `git status --short` contains only intended release files.
2. Review `docs/dogfooding.md` and latest verification evidence.
3. Run the local release gates above.
4. Publish npm packages with provenance from a trusted CI workflow or approved local environment.
5. Create a signed git tag for `v1.0.0` when signing is available.
6. Move the GitHub Action `v1` tag to the approved `v1.0.0` commit.
7. Publish release notes summarizing supported ecosystems, risk categories, output formats, policy gates, and privacy model.

## Stability Policy

After v1.0:

- follow semantic versioning
- keep config schema backward-compatible within major version 1
- document deprecated config keys before removal
- keep default tests offline-safe
- document all live network metadata calls
