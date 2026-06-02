import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  DiskMetadataCache,
  evaluatePolicy,
  loadConfig,
  maskSecrets,
  renderReport,
  scanProject
} from "./index";

const fixtureRoot = path.resolve("packages/test-fixtures");
const fixedNow = new Date("2026-06-02T12:00:00Z");

describe("scanProject", () => {
  it("scans npm package-lock fixtures with explainable risk and policy failures", async () => {
    const result = await scanProject({
      rootPath: path.join(fixtureRoot, "npm-basic"),
      offline: true,
      now: fixedNow
    });

    expect(result.dependencies.map((node) => node.package.name).sort()).toEqual([
      "fast-json-x",
      "left-pad-plus",
      "legacy-request",
      "no-license-lib"
    ]);
    expect(result.repository.score).toBeGreaterThan(20);
    expect(result.policy.status).toBe("fail");

    const fastJson = result.scores.find((score) => score.packageId.includes("fast-json-x"));
    expect(fastJson?.findings.map((finding) => finding.id)).toContain("GHSA-fast-json-x");
    expect(fastJson?.findings[0]?.recommendation).toContain("1.2.3");

    const leftPad = result.scores.find((score) => score.packageId.includes("left-pad-plus"));
    expect(leftPad?.findings.some((finding) => finding.id === "integrity:install-script")).toBe(true);
    expect(leftPad?.findings.some((finding) => finding.category === "popularity")).toBe(true);
  });

  it("scans pnpm, yarn, requirements, poetry, and pipenv fixtures", async () => {
    const fixtureCases = [
      ["pnpm-workspaces", ["workspace-root-lib", "workspace-dev-tool", "web-only-lib"]],
      ["npm-workspaces", ["root-only-lib", "workspace-only-lib"]],
      ["yarn-classic", ["tiny-safe"]],
      ["pip-requirements", ["requests", "unpinned-lib", "internal-tool", "pytest"]],
      ["pyproject-basic", ["httpx", "mypy", "rich"]],
      ["poetry-basic", ["django", "ruff"]],
      ["pipfile-basic", ["flask", "black"]]
    ] as const;

    for (const [fixtureName, packageNames] of fixtureCases) {
      const result = await scanProject({
        rootPath: path.join(fixtureRoot, fixtureName),
        offline: true,
        now: fixedNow
      });
      expect(result.dependencies.map((node) => node.package.name).sort()).toEqual(
        [...packageNames].sort()
      );
      expect(result.graph.directDependencyIds.length).toBeGreaterThan(0);
    }
  });
});

describe("policy and config", () => {
  it("loads YAML config and respects non-expired vulnerability ignores", async () => {
    const config = loadConfig(`
version: 1
risk:
  maxRepositoryScore: 5
  maxDependencyScore: 50
vulnerabilities:
  failOn: [critical, high]
  ignore:
    - id: GHSA-fast-json-x
      package: fast-json-x
      reason: Not reachable in this fixture
      expires: 2026-12-31
licenses:
  deny: [Unknown]
scripts:
  failOnInstallScripts: true
`);
    const result = await scanProject({
      rootPath: path.join(fixtureRoot, "npm-basic"),
      config,
      offline: true,
      now: fixedNow
    });
    const policy = evaluatePolicy(result, config, fixedNow);

    expect(policy.violations.map((violation) => violation.id)).not.toContain(
      "policy:vulnerability:GHSA-fast-json-x"
    );
    expect(policy.violations.map((violation) => violation.id)).toContain("policy:install-script");
    expect(policy.violations.map((violation) => violation.id)).toContain("policy:license:Unknown");
  });
});

describe("reports", () => {
  it("renders JSON, Markdown, SARIF, and CycloneDX reports with stable structure", async () => {
    const result = await scanProject({
      rootPath: path.join(fixtureRoot, "npm-basic"),
      offline: true,
      now: fixedNow
    });

    expect(JSON.parse(renderReport(result, "json")).repository.score).toBe(result.repository.score);
    expect(renderReport(result, "markdown")).toContain("Dependency Risk Radar");

    const sarif = JSON.parse(renderReport(result, "sarif"));
    expect(sarif.version).toBe("2.1.0");
    expect(sarif.runs[0].results.length).toBeGreaterThan(0);

    const bom = JSON.parse(renderReport(result, "cyclonedx"));
    expect(bom.bomFormat).toBe("CycloneDX");
    expect(bom.components.map((component: { name: string }) => component.name)).toContain(
      "fast-json-x"
    );
  });

  it("masks credentials in registry URLs", () => {
    expect(maskSecrets("https://user:secret@registry.example.com/npm/pkg")).toBe(
      "https://[redacted]@registry.example.com/npm/pkg"
    );
  });
});

describe("DiskMetadataCache", () => {
  it("round-trips metadata and expires stale cache entries", async () => {
    const cacheDir = await mkdtemp(path.join(tmpdir(), "dep-risk-cache-"));
    try {
      const cache = new DiskMetadataCache({
        cacheDir,
        now: () => fixedNow,
        ttlMs: 60_000
      });
      await cache.set("pkg:npm/example@1.0.0", { license: "MIT" });
      await expect(cache.get("pkg:npm/example@1.0.0")).resolves.toEqual({ license: "MIT" });

      const expired = new DiskMetadataCache({
        cacheDir,
        now: () => new Date(fixedNow.getTime() + 120_000),
        ttlMs: 60_000
      });
      await expect(expired.get("pkg:npm/example@1.0.0")).resolves.toBeUndefined();
    } finally {
      await rm(cacheDir, { recursive: true, force: true });
    }
  });
});
