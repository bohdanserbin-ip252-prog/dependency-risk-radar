# Getting Started

Install dependencies and build the workspace:

```bash
npm install
npm run build
```

Create a config:

```bash
node packages/cli/dist/index.js init
```

Scan a project:

```bash
node packages/cli/dist/index.js scan . --format table --offline
```

Fail CI when policy fails:

```bash
node packages/cli/dist/index.js scan . --fail-on-policy
```

Use `--offline` when CI should rely only on local metadata and cache.
