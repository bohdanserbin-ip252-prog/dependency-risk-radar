# Ignore Rules

Ignore rules are scoped and expire.

```yaml
vulnerabilities:
  ignore:
    - id: GHSA-example
      package: example-package
      reason: Not reachable in our usage
      expires: 2026-12-31
```

Rules match by advisory ID and package name. Expired rules are ignored automatically. Reports still show the finding so reviewers can see the risk and the reason policy did or did not fail.
