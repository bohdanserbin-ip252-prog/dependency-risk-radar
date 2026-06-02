import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import type { DependencyNode, Ecosystem } from "./types.js";
import { buildPurl, exists, normalizeName, readJson, stableId, walkFiles } from "./utils.js";

type PackageJson = {
  name?: string;
  version?: string;
  private?: boolean;
  workspaces?: string[] | { packages?: string[] };
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
};

type ParserOptions = {
  rootPath: string;
  excludedNames: string[];
  ecosystems: Ecosystem[];
};

export async function parseProjectDependencies(options: ParserOptions): Promise<DependencyNode[]> {
  const nodes: DependencyNode[] = [];
  const root = options.rootPath;

  if (options.ecosystems.includes("npm")) {
    nodes.push(...(await parseNpmPackageLock(root)));
    nodes.push(...(await parseYarnClassic(root)));
    nodes.push(...(await parsePnpmLock(root)));
    nodes.push(...(await parseUnlockedPackageJson(root, nodes)));
  }

  if (options.ecosystems.includes("pypi")) {
    nodes.push(...(await parseRequirements(root)));
    nodes.push(...(await parsePep621Pyproject(root)));
    nodes.push(...(await parsePoetry(root)));
    nodes.push(...(await parsePipfileLock(root)));
  }

  return mergeNodes(nodes);
}

async function parseNpmPackageLock(root: string): Promise<DependencyNode[]> {
  const lockfilePath = path.join(root, "package-lock.json");
  if (!(await exists(lockfilePath))) return [];
  const lock = await readJson<{
    packages?: Record<
      string,
      {
        name?: string;
        version?: string;
        dependencies?: Record<string, string>;
        devDependencies?: Record<string, string>;
        optionalDependencies?: Record<string, string>;
        dev?: boolean;
        optional?: boolean;
        hasInstallScript?: boolean;
      }
    >;
  }>(lockfilePath);
  const directRanges = new Map<string, { range: string; dev: boolean; optional: boolean; manifestPath: string }>();
  for (const [packagePath, packageData] of Object.entries(lock.packages ?? {})) {
    if (packagePath.startsWith("node_modules/")) continue;
    const manifestPath = path.join(root, packagePath, "package.json");
    for (const [name, range] of collectRanges(packageData)) {
      directRanges.set(name, { ...range, manifestPath });
    }
  }
  const nodes: DependencyNode[] = [];

  for (const [entryPath, entry] of Object.entries(lock.packages ?? {})) {
    if (!entryPath.startsWith("node_modules/")) continue;
    const name = packageNameFromNodeModulesPath(entryPath);
    const range = directRanges.get(name);
    nodes.push(
      createNode({
        ecosystem: "npm",
        name,
        version: entry.version ?? "unknown",
        direct: Boolean(range),
        dev: Boolean(entry.dev) || range?.dev === true,
        optional: Boolean(entry.optional) || range?.optional === true,
        requestedRange: range?.range,
        manifestPath: range?.manifestPath ?? path.join(root, "package.json"),
        lockfilePath,
        installScripts: entry.hasInstallScript ? ["install"] : []
      })
    );
  }

  return nodes;
}

async function parseYarnClassic(root: string): Promise<DependencyNode[]> {
  const lockfilePath = path.join(root, "yarn.lock");
  const manifestPath = path.join(root, "package.json");
  if (!(await exists(lockfilePath)) || !(await exists(manifestPath))) return [];
  const manifest = await readJson<PackageJson>(manifestPath);
  const ranges = collectRanges(manifest);
  const text = await readFile(lockfilePath, "utf8");
  const nodes: DependencyNode[] = [];
  let currentNames: string[] = [];
  let version: string | undefined;

  function flush(): void {
    if (!version) return;
    for (const spec of currentNames) {
      const name = nameFromYarnSpec(spec);
      const range = ranges.get(name);
      nodes.push(
        createNode({
          ecosystem: "npm",
          name,
          version: version ?? "unknown",
          direct: Boolean(range),
          dev: range?.dev === true,
          optional: range?.optional === true,
          requestedRange: range?.range,
          manifestPath,
          lockfilePath,
          installScripts: []
        })
      );
    }
  }

  for (const line of text.split(/\r?\n/)) {
    if (!line.trim() || line.startsWith("#")) continue;
    if (!line.startsWith(" ") && line.endsWith(":")) {
      flush();
      currentNames = line
        .slice(0, -1)
        .split(",")
        .map((item) => item.trim().replace(/^"|"$/g, ""));
      version = undefined;
      continue;
    }
    const versionMatch = line.match(/^\s+version\s+"([^"]+)"/);
    if (versionMatch?.[1]) version = versionMatch[1];
  }
  flush();

  return nodes;
}

async function parsePnpmLock(root: string): Promise<DependencyNode[]> {
  const lockfilePath = path.join(root, "pnpm-lock.yaml");
  if (!(await exists(lockfilePath))) return [];
  const parsed = parseYaml(await readFile(lockfilePath, "utf8")) as {
    importers?: Record<
      string,
      {
        dependencies?: Record<string, { specifier?: string; version?: string }>;
        devDependencies?: Record<string, { specifier?: string; version?: string }>;
        optionalDependencies?: Record<string, { specifier?: string; version?: string }>;
      }
    >;
  };
  const nodes: DependencyNode[] = [];

  for (const [importer, importerData] of Object.entries(parsed.importers ?? {})) {
    const manifestPath = path.join(root, importer === "." ? "package.json" : importer, "package.json");
    for (const [name, spec] of Object.entries(importerData.dependencies ?? {})) {
      nodes.push(createPnpmNode(root, lockfilePath, manifestPath, name, spec, false, false));
    }
    for (const [name, spec] of Object.entries(importerData.devDependencies ?? {})) {
      nodes.push(createPnpmNode(root, lockfilePath, manifestPath, name, spec, true, false));
    }
    for (const [name, spec] of Object.entries(importerData.optionalDependencies ?? {})) {
      nodes.push(createPnpmNode(root, lockfilePath, manifestPath, name, spec, false, true));
    }
  }

  return nodes;
}

function createPnpmNode(
  root: string,
  lockfilePath: string,
  manifestPath: string,
  name: string,
  spec: { specifier?: string; version?: string },
  dev: boolean,
  optional: boolean
): DependencyNode {
  return createNode({
    ecosystem: "npm",
    name,
    version: normalizePnpmVersion(spec.version ?? spec.specifier ?? "unknown"),
    direct: true,
    dev,
    optional,
    requestedRange: spec.specifier,
    manifestPath: manifestPath || path.join(root, "package.json"),
    lockfilePath,
    installScripts: []
  });
}

async function parseUnlockedPackageJson(root: string, existingNodes: DependencyNode[]): Promise<DependencyNode[]> {
  const manifestPath = path.join(root, "package.json");
  if (!(await exists(manifestPath))) return [];
  const hasLockNodes = existingNodes.some((node) => node.package.ecosystem === "npm");
  if (hasLockNodes) return [];
  const manifest = await readJson<PackageJson>(manifestPath);
  const ranges = collectRanges(manifest);
  return [...ranges.entries()].map(([name, range]) =>
    createNode({
      ecosystem: "npm",
      name,
      version: "unknown",
      direct: true,
      dev: range.dev,
      optional: range.optional,
      requestedRange: range.range,
      manifestPath,
      installScripts: []
    })
  );
}

async function parseRequirements(root: string): Promise<DependencyNode[]> {
  const nodes: DependencyNode[] = [];
  for (const fileName of ["requirements.txt", "requirements-dev.txt"]) {
    const requirementsPath = path.join(root, fileName);
    if (!(await exists(requirementsPath))) continue;
    const dev = fileName.includes("dev");
    const text = await readFile(requirementsPath, "utf8");
    for (const line of text.split(/\r?\n/)) {
      const parsed = parseRequirementLine(line);
      if (!parsed) continue;
      nodes.push(
        createNode({
          ecosystem: "pypi",
          name: parsed.name,
          version: parsed.version,
          direct: true,
          dev,
          optional: false,
          requestedRange: parsed.range,
          manifestPath: requirementsPath,
          lockfilePath: requirementsPath,
          installScripts: []
        })
      );
    }
  }
  return nodes;
}

async function parsePoetry(root: string): Promise<DependencyNode[]> {
  const pyprojectPath = path.join(root, "pyproject.toml");
  const lockfilePath = path.join(root, "poetry.lock");
  if (!(await exists(pyprojectPath)) || !(await exists(lockfilePath))) return [];
  const pyproject = parseToml(await readFile(pyprojectPath, "utf8")) as Record<string, any>;
  const lock = parseToml(await readFile(lockfilePath, "utf8")) as { package?: Array<{ name: string; version: string }> };
  const lockVersions = new Map((lock.package ?? []).map((pkg) => [normalizeName(pkg.name), pkg.version]));
  const nodes: DependencyNode[] = [];
  const poetryDeps = pyproject.tool?.poetry?.dependencies ?? {};
  const poetryDevDeps = pyproject.tool?.poetry?.group?.dev?.dependencies ?? {};
  for (const [name, range] of Object.entries(poetryDeps)) {
    if (name === "python") continue;
    nodes.push(createPythonNode(name, String(range), false, pyprojectPath, lockfilePath, lockVersions));
  }
  for (const [name, range] of Object.entries(poetryDevDeps)) {
    nodes.push(createPythonNode(name, String(range), true, pyprojectPath, lockfilePath, lockVersions));
  }
  return nodes;
}

async function parsePep621Pyproject(root: string): Promise<DependencyNode[]> {
  const pyprojectPath = path.join(root, "pyproject.toml");
  if (!(await exists(pyprojectPath))) return [];
  const pyproject = parseToml(await readFile(pyprojectPath, "utf8")) as {
    project?: {
      dependencies?: string[];
      "optional-dependencies"?: Record<string, string[]>;
    };
  };
  const nodes: DependencyNode[] = [];
  for (const dependency of pyproject.project?.dependencies ?? []) {
    const parsed = parseRequirementLine(dependency);
    if (!parsed) continue;
    nodes.push(
      createNode({
        ecosystem: "pypi",
        name: parsed.name,
        version: parsed.version,
        direct: true,
        dev: false,
        optional: false,
        requestedRange: parsed.range,
        manifestPath: pyprojectPath,
        installScripts: []
      })
    );
  }
  for (const [group, dependencies] of Object.entries(pyproject.project?.["optional-dependencies"] ?? {})) {
    const dev = ["dev", "test", "tests", "lint"].includes(group.toLowerCase());
    for (const dependency of dependencies) {
      const parsed = parseRequirementLine(dependency);
      if (!parsed) continue;
      nodes.push(
        createNode({
          ecosystem: "pypi",
          name: parsed.name,
          version: parsed.version,
          direct: true,
          dev,
          optional: true,
          requestedRange: parsed.range,
          manifestPath: pyprojectPath,
          installScripts: []
        })
      );
    }
  }
  return nodes;
}

async function parsePipfileLock(root: string): Promise<DependencyNode[]> {
  const lockfilePath = path.join(root, "Pipfile.lock");
  if (!(await exists(lockfilePath))) return [];
  const lock = await readJson<{
    default?: Record<string, { version?: string }>;
    develop?: Record<string, { version?: string }>;
  }>(lockfilePath);
  const nodes: DependencyNode[] = [];
  for (const [name, spec] of Object.entries(lock.default ?? {})) {
    nodes.push(createPythonNode(name, spec.version ?? "unknown", false, lockfilePath, lockfilePath));
  }
  for (const [name, spec] of Object.entries(lock.develop ?? {})) {
    nodes.push(createPythonNode(name, spec.version ?? "unknown", true, lockfilePath, lockfilePath));
  }
  return nodes;
}

export async function detectSupportedFiles(rootPath: string, excludedNames: string[]): Promise<string[]> {
  const interesting = new Set([
    "package.json",
    "package-lock.json",
    "yarn.lock",
    "pnpm-lock.yaml",
    "requirements.txt",
    "requirements-dev.txt",
    "pyproject.toml",
    "poetry.lock",
    "Pipfile.lock"
  ]);
  const files = await walkFiles(rootPath, excludedNames);
  return files.filter((file) => interesting.has(path.basename(file)));
}

function createPythonNode(
  name: string,
  range: string,
  dev: boolean,
  manifestPath: string,
  lockfilePath: string,
  lockVersions = new Map<string, string>()
): DependencyNode {
  const normalized = normalizeName(name);
  const version = lockVersions.get(normalized) ?? versionFromPythonRange(range);
  return createNode({
    ecosystem: "pypi",
    name,
    version,
    direct: true,
    dev,
    optional: false,
    requestedRange: range,
    manifestPath,
    lockfilePath,
    installScripts: []
  });
}

function createNode(input: {
  ecosystem: Ecosystem;
  name: string;
  version: string;
  direct: boolean;
  dev: boolean;
  optional: boolean;
  requestedRange?: string | undefined;
  manifestPath: string;
  lockfilePath?: string | undefined;
  installScripts: string[];
}): DependencyNode {
  const name = normalizeName(input.name);
  const version = input.version || "unknown";
  const purl = buildPurl(input.ecosystem, name, version);
  return {
    id: purl,
    package: {
      ecosystem: input.ecosystem,
      name,
      version,
      purl
    },
    direct: input.direct,
    dev: input.dev,
    optional: input.optional,
    paths: [[name]],
    ...(input.requestedRange ? { requestedRange: input.requestedRange } : {}),
    resolvedVersion: version,
    manifestPath: input.manifestPath,
    ...(input.lockfilePath ? { lockfilePath: input.lockfilePath } : {}),
    installScripts: input.installScripts,
    privatePackage: false
  };
}

function collectRanges(manifest: {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
  optionalDependencies?: Record<string, string>;
}): Map<string, { range: string; dev: boolean; optional: boolean }> {
  const ranges = new Map<string, { range: string; dev: boolean; optional: boolean }>();
  for (const [name, range] of Object.entries(manifest.dependencies ?? {})) {
    ranges.set(normalizeName(name), { range, dev: false, optional: false });
  }
  for (const [name, range] of Object.entries(manifest.devDependencies ?? {})) {
    ranges.set(normalizeName(name), { range, dev: true, optional: false });
  }
  for (const [name, range] of Object.entries(manifest.optionalDependencies ?? {})) {
    ranges.set(normalizeName(name), { range, dev: false, optional: true });
  }
  return ranges;
}

function packageNameFromNodeModulesPath(entryPath: string): string {
  const parts = entryPath.replace(/^node_modules\//, "").split("/node_modules/").at(-1)?.split("/") ?? [];
  if (parts[0]?.startsWith("@")) return `${parts[0]}/${parts[1]}`;
  return parts[0] ?? entryPath;
}

function nameFromYarnSpec(spec: string): string {
  if (spec.startsWith("@")) {
    const atIndex = spec.indexOf("@", 1);
    return normalizeName(atIndex === -1 ? spec : spec.slice(0, atIndex));
  }
  return normalizeName(spec.split("@")[0] ?? spec);
}

function normalizePnpmVersion(version: string): string {
  return version.replace(/\(.+$/, "").replace(/^.*@(?=\d)/, "");
}

function parseRequirementLine(line: string): { name: string; version: string; range: string } | undefined {
  const cleaned = line.replace(/#.*/, "").trim();
  if (!cleaned || cleaned.startsWith("-")) return undefined;
  const withoutExtras = cleaned.replace(/\[[^\]]+\]/, "");
  const match = withoutExtras.match(/^([A-Za-z0-9_.-]+)\s*([<>=!~]=?.*)?$/);
  if (!match?.[1]) return undefined;
  const range = match[2]?.trim() ?? "unknown";
  return {
    name: match[1],
    version: versionFromPythonRange(range),
    range
  };
}

function versionFromPythonRange(range: string): string {
  const pinned = range.match(/^==\s*([A-Za-z0-9_.!+-]+)/);
  return pinned?.[1] ?? "unknown";
}

function mergeNodes(nodes: DependencyNode[]): DependencyNode[] {
  const merged = new Map<string, DependencyNode>();
  for (const node of nodes) {
    const key = `${node.package.ecosystem}:${node.package.name}:${node.resolvedVersion}:${node.manifestPath}`;
    const existing = merged.get(key);
    if (!existing) {
      merged.set(key, node);
      continue;
    }
    existing.direct = existing.direct || node.direct;
    existing.dev = existing.dev && node.dev;
    existing.optional = existing.optional && node.optional;
    existing.paths.push(...node.paths);
  }
  return [...merged.values()].sort((a, b) => a.package.name.localeCompare(b.package.name));
}
