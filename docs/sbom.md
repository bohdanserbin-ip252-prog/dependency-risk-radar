# SBOM Export

Dependency Risk Radar can emit CycloneDX 1.5:

```bash
dep-risk sbom . --output sbom.json
dep-risk scan . --format cyclonedx --output sbom.json
```

The SBOM includes package name, version, package URL, direct/dev metadata, and dependency risk score properties. Vulnerability findings are represented in the CycloneDX `vulnerabilities` collection.
