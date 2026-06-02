# @dependency-risk-radar/cli

CLI for Dependency Risk Radar.

```bash
dep-risk init
dep-risk scan . --format table --offline
dep-risk policy check . --offline
dep-risk sbom . --output sbom.json
```

The CLI wraps `@dependency-risk-radar/core` and supports table, JSON, Markdown, SARIF, and CycloneDX output.
