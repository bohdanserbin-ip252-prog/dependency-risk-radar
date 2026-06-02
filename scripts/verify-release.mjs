#!/usr/bin/env node

import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const packageFiles = [
  "package.json",
  "packages/core/package.json",
  "packages/cli/package.json",
  "packages/github-action/package.json"
];
const workspacePackages = packageFiles.slice(1);
const expectedVersion = "1.0.0";
const errors = [];

const packages = new Map();
for (const file of packageFiles) {
  packages.set(file, JSON.parse(await readFile(path.join(root, file), "utf8")));
}

for (const [file, pkg] of packages) {
  if (pkg.version !== expectedVersion) {
    errors.push(`${file} version must be ${expectedVersion}, got ${pkg.version}`);
  }
}

for (const file of workspacePackages) {
  const pkg = packages.get(file);
  if (!Array.isArray(pkg.files) || pkg.files.length === 0) {
    errors.push(`${file} must define a release files allowlist`);
  }
  for (const requiredFile of ["README.md", "LICENSE"]) {
    if (!pkg.files?.includes(requiredFile)) {
      errors.push(`${file} release files must include ${requiredFile}`);
    }
  }
  if (pkg.name !== "@dependency-risk-radar/core") {
    const coreVersion = pkg.dependencies?.["@dependency-risk-radar/core"];
    if (coreVersion !== expectedVersion) {
      errors.push(`${file} must depend on @dependency-risk-radar/core ${expectedVersion}, got ${coreVersion}`);
    }
  }
}

const actionYaml = await readFile(path.join(root, "packages/github-action/action.yml"), "utf8");
if (!actionYaml.includes("main: dist/index.js")) {
  errors.push("packages/github-action/action.yml must point runs.main at dist/index.js");
}

const actionBundlePath = path.join(root, "packages/github-action/dist/index.js");
const actionBundle = await readFile(actionBundlePath, "utf8").catch(() => "");
if (!actionBundle) {
  errors.push("packages/github-action/dist/index.js must exist");
}
if (/from ["']@(actions|dependency-risk-radar)\//.test(actionBundle)) {
  errors.push("packages/github-action/dist/index.js must be bundled without bare @actions/* or @dependency-risk-radar/* imports");
}
if (!actionBundle.includes("Dependency Risk Radar")) {
  errors.push("packages/github-action/dist/index.js does not look like the action bundle");
}

const pack = await run("npm", ["pack", "--workspaces", "--dry-run", "--json"]);
if (pack.code !== 0) {
  errors.push(`npm pack --workspaces --dry-run failed:\n${pack.stderr}`);
} else {
  const packed = JSON.parse(pack.stdout);
  for (const entry of packed) {
    if (entry.version !== expectedVersion) {
      errors.push(`${entry.name} pack version must be ${expectedVersion}, got ${entry.version}`);
    }
    for (const file of entry.files ?? []) {
      if (/\.test\.(ts|js)$/.test(file.path) || file.path.startsWith("src/")) {
        errors.push(`${entry.name} package leaks non-release source/test file: ${file.path}`);
      }
      if (file.path.includes("tsconfig.tsbuildinfo")) {
        errors.push(`${entry.name} package leaks tsbuildinfo: ${file.path}`);
      }
    }
    for (const requiredFile of ["README.md", "LICENSE"]) {
      if (!(entry.files ?? []).some((file) => file.path === requiredFile)) {
        errors.push(`${entry.name} package is missing ${requiredFile}`);
      }
    }
  }
}

for (const doc of ["docs/release-engineering.md", "SECURITY.md", "CONTRIBUTING.md", "README.md"]) {
  const text = await readFile(path.join(root, doc), "utf8").catch(() => "");
  if (!text.trim()) errors.push(`${doc} must exist and be non-empty`);
}

if (errors.length > 0) {
  console.error(["Release verification failed:", ...errors.map((error) => `- ${error}`)].join("\n"));
  process.exit(1);
}

console.log("Release verification passed.");

function run(command, args) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: root, stdio: ["ignore", "pipe", "pipe"] });
    let stdout = "";
    let stderr = "";
    child.stdout.on("data", (chunk) => {
      stdout += chunk.toString();
    });
    child.stderr.on("data", (chunk) => {
      stderr += chunk.toString();
    });
    child.on("close", (code) => resolve({ code, stdout, stderr }));
  });
}
