# Risk Model

Dependency scores use explainable category scores and configurable weights.

Default weights:

```yaml
vulnerability: 0.40
maintenance: 0.20
license: 0.15
integrity: 0.15
popularity: 0.10
```

Categories:

- vulnerability: advisories, severity, fixed versions
- maintenance: archived/deprecated packages, stale releases, low maintainer count
- license: missing, unknown, denied, or mismatched license metadata
- integrity: missing lockfile, install scripts, broad or unpinned ranges
- popularity: very new packages, low adoption, typosquatting similarity

Repository score considers max dependency risk, average dependency risk, and policy failure penalty.

Every finding includes category, severity, score impact, evidence, and a recommendation when available.
