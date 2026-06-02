# FAQ

## Is this a vulnerability scanner?

Not only. Vulnerabilities are one signal. Dependency Risk Radar combines vulnerability, maintenance, license, integrity, popularity, and policy signals into an explainable risk report.

## Does it upload my dependency graph?

No mandatory upload exists. Live metadata lookups can query public registries and OSV, and can be disabled with `--offline`.

## Does it install packages?

No. It reads manifests, lockfiles, configuration, cache, and optional local fixture metadata.

## Why are broad ranges risky?

Broad ranges can admit unexpected updates. The risk is lower than a known vulnerability, but it matters in sensitive CI and production paths.
