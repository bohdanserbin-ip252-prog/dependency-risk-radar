# CLI Reference

## `dep-risk init [path]`

Creates `dep-risk.config.yaml`.

## `dep-risk scan [path]`

Options:

- `--config <path>`
- `--format table|json|markdown|sarif|cyclonedx`
- `--output <path>`
- `--ecosystem npm,python`
- `--fail-on-policy`
- `--offline`
- `--cache-dir <path>`

## `dep-risk diff --base <ref> --head <ref>`

Extracts each git ref into a temporary directory, scans both trees, and reports added, removed, or changed dependency risk.

## `dep-risk explain <package-name> [path]`

Prints findings and recommendations for one dependency.

## `dep-risk policy check [path]`

Evaluates policy status and exits non-zero on failure.

## `dep-risk sbom [path]`

Writes a CycloneDX SBOM. Use `--output sbom.json` to save it.
