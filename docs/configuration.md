# Configuration

Default file: `dep-risk.config.yaml`.

```yaml
version: 1

ecosystems:
  npm: true
  python: true

scan:
  include:
    - .
  exclude:
    - node_modules
    - .venv
    - dist
    - build

risk:
  maxRepositoryScore: 70
  maxDependencyScore: 85
  weights:
    vulnerability: 0.4
    maintenance: 0.2
    license: 0.15
    integrity: 0.15
    popularity: 0.1

vulnerabilities:
  failOn: [critical, high]
  warnOn: [medium]

licenses:
  allow: [MIT, Apache-2.0, BSD-2-Clause, BSD-3-Clause, ISC]
  deny: [AGPL-3.0, GPL-3.0, Unknown]

scripts:
  warnOnInstallScripts: true
  failOnInstallScripts: false
```

`dep-risk.schema.json` contains the machine-readable schema.
