# Privacy And Security Model

Dependency Risk Radar is designed for local and CI use without a required cloud backend.

Safety rules:

- never execute dependency code
- never run install scripts
- do not read `.env` files, secrets, or credentials
- mask credentials in registry URLs before reporting
- use fixture/mocked metadata in default tests
- allow all live metadata calls to be disabled with `--offline`

Documented live metadata sources:

- npm registry metadata
- PyPI package metadata
- OSV advisory queries

Cache entries store package metadata only. They must not contain private registry tokens.
