# Policies

Policy evaluation turns findings into CI decisions.

Supported gates:

- repository score
- dependency score
- vulnerability severity
- denied or unknown licenses
- install scripts
- ignore rules with expiry

Example ignore:

```yaml
vulnerabilities:
  ignore:
    - id: GHSA-example
      package: example-package
      reason: Not reachable in our usage
      expires: 2026-12-31
```

Expired ignores are not honored. Ignores suppress policy failure for the matching advisory; they do not remove the underlying finding from the report.
