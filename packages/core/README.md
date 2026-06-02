# @dependency-risk-radar/core

Core library for Dependency Risk Radar.

Exports project detection, manifest and lockfile parsing, dependency graph construction, metadata/cache providers, risk scoring, policy evaluation, and report rendering.

```ts
import { scanProject, renderReport } from "@dependency-risk-radar/core";

const report = await scanProject({ rootPath: ".", offline: true });
console.log(renderReport(report, "markdown"));
```
