import { readFile } from "node:fs/promises";
import path from "node:path";
import { parse as parseToml } from "smol-toml";
import { parse as parseYaml } from "yaml";
import { buildPurl, exists, normalizeName, readJson, walkFiles } from "./utils.js";
export async function parseProjectDependencies(options) {
    const nodes = [];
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
async function parseNpmPackageLock(root) {
    const lockfilePath = path.join(root, "package-lock.json");
    if (!(await exists(lockfilePath)))
        return [];
    const lock = await readJson(lockfilePath);
    const directRanges = new Map();
    for (const [packagePath, packageData] of Object.entries(lock.packages ?? {})) {
        if (packagePath.startsWith("node_modules/"))
            continue;
        const manifestPath = path.join(root, packagePath, "package.json");
        for (const [name, range] of collectRanges(packageData)) {
            directRanges.set(name, { ...range, manifestPath });
        }
    }
    const nodes = [];
    for (const [entryPath, entry] of Object.entries(lock.packages ?? {})) {
        if (!entryPath.startsWith("node_modules/"))
            continue;
        const name = packageNameFromNodeModulesPath(entryPath);
        const range = directRanges.get(name);
        nodes.push(createNode({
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
        }));
    }
    return nodes;
}
async function parseYarnClassic(root) {
    const lockfilePath = path.join(root, "yarn.lock");
    const manifestPath = path.join(root, "package.json");
    if (!(await exists(lockfilePath)) || !(await exists(manifestPath)))
        return [];
    const manifest = await readJson(manifestPath);
    const ranges = collectRanges(manifest);
    const text = await readFile(lockfilePath, "utf8");
    const nodes = [];
    let currentNames = [];
    let version;
    function flush() {
        if (!version)
            return;
        for (const spec of currentNames) {
            const name = nameFromYarnSpec(spec);
            const range = ranges.get(name);
            nodes.push(createNode({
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
            }));
        }
    }
    for (const line of text.split(/\r?\n/)) {
        if (!line.trim() || line.startsWith("#"))
            continue;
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
        if (versionMatch?.[1])
            version = versionMatch[1];
    }
    flush();
    return nodes;
}
async function parsePnpmLock(root) {
    const lockfilePath = path.join(root, "pnpm-lock.yaml");
    if (!(await exists(lockfilePath)))
        return [];
    const parsed = parseYaml(await readFile(lockfilePath, "utf8"));
    const nodes = [];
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
function createPnpmNode(root, lockfilePath, manifestPath, name, spec, dev, optional) {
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
async function parseUnlockedPackageJson(root, existingNodes) {
    const manifestPath = path.join(root, "package.json");
    if (!(await exists(manifestPath)))
        return [];
    const hasLockNodes = existingNodes.some((node) => node.package.ecosystem === "npm");
    if (hasLockNodes)
        return [];
    const manifest = await readJson(manifestPath);
    const ranges = collectRanges(manifest);
    return [...ranges.entries()].map(([name, range]) => createNode({
        ecosystem: "npm",
        name,
        version: "unknown",
        direct: true,
        dev: range.dev,
        optional: range.optional,
        requestedRange: range.range,
        manifestPath,
        installScripts: []
    }));
}
async function parseRequirements(root) {
    const nodes = [];
    for (const fileName of ["requirements.txt", "requirements-dev.txt"]) {
        const requirementsPath = path.join(root, fileName);
        if (!(await exists(requirementsPath)))
            continue;
        const dev = fileName.includes("dev");
        const text = await readFile(requirementsPath, "utf8");
        for (const line of text.split(/\r?\n/)) {
            const parsed = parseRequirementLine(line);
            if (!parsed)
                continue;
            nodes.push(createNode({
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
            }));
        }
    }
    return nodes;
}
async function parsePoetry(root) {
    const pyprojectPath = path.join(root, "pyproject.toml");
    const lockfilePath = path.join(root, "poetry.lock");
    if (!(await exists(pyprojectPath)) || !(await exists(lockfilePath)))
        return [];
    const pyproject = parseToml(await readFile(pyprojectPath, "utf8"));
    const lock = parseToml(await readFile(lockfilePath, "utf8"));
    const lockVersions = new Map((lock.package ?? []).map((pkg) => [normalizeName(pkg.name), pkg.version]));
    const nodes = [];
    const poetryDeps = pyproject.tool?.poetry?.dependencies ?? {};
    const poetryDevDeps = pyproject.tool?.poetry?.group?.dev?.dependencies ?? {};
    for (const [name, range] of Object.entries(poetryDeps)) {
        if (name === "python")
            continue;
        nodes.push(createPythonNode(name, String(range), false, pyprojectPath, lockfilePath, lockVersions));
    }
    for (const [name, range] of Object.entries(poetryDevDeps)) {
        nodes.push(createPythonNode(name, String(range), true, pyprojectPath, lockfilePath, lockVersions));
    }
    return nodes;
}
async function parsePep621Pyproject(root) {
    const pyprojectPath = path.join(root, "pyproject.toml");
    if (!(await exists(pyprojectPath)))
        return [];
    const pyproject = parseToml(await readFile(pyprojectPath, "utf8"));
    const nodes = [];
    for (const dependency of pyproject.project?.dependencies ?? []) {
        const parsed = parseRequirementLine(dependency);
        if (!parsed)
            continue;
        nodes.push(createNode({
            ecosystem: "pypi",
            name: parsed.name,
            version: parsed.version,
            direct: true,
            dev: false,
            optional: false,
            requestedRange: parsed.range,
            manifestPath: pyprojectPath,
            installScripts: []
        }));
    }
    for (const [group, dependencies] of Object.entries(pyproject.project?.["optional-dependencies"] ?? {})) {
        const dev = ["dev", "test", "tests", "lint"].includes(group.toLowerCase());
        for (const dependency of dependencies) {
            const parsed = parseRequirementLine(dependency);
            if (!parsed)
                continue;
            nodes.push(createNode({
                ecosystem: "pypi",
                name: parsed.name,
                version: parsed.version,
                direct: true,
                dev,
                optional: true,
                requestedRange: parsed.range,
                manifestPath: pyprojectPath,
                installScripts: []
            }));
        }
    }
    return nodes;
}
async function parsePipfileLock(root) {
    const lockfilePath = path.join(root, "Pipfile.lock");
    if (!(await exists(lockfilePath)))
        return [];
    const lock = await readJson(lockfilePath);
    const nodes = [];
    for (const [name, spec] of Object.entries(lock.default ?? {})) {
        nodes.push(createPythonNode(name, spec.version ?? "unknown", false, lockfilePath, lockfilePath));
    }
    for (const [name, spec] of Object.entries(lock.develop ?? {})) {
        nodes.push(createPythonNode(name, spec.version ?? "unknown", true, lockfilePath, lockfilePath));
    }
    return nodes;
}
export async function detectSupportedFiles(rootPath, excludedNames) {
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
function createPythonNode(name, range, dev, manifestPath, lockfilePath, lockVersions = new Map()) {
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
function createNode(input) {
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
function collectRanges(manifest) {
    const ranges = new Map();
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
function packageNameFromNodeModulesPath(entryPath) {
    const parts = entryPath.replace(/^node_modules\//, "").split("/node_modules/").at(-1)?.split("/") ?? [];
    if (parts[0]?.startsWith("@"))
        return `${parts[0]}/${parts[1]}`;
    return parts[0] ?? entryPath;
}
function nameFromYarnSpec(spec) {
    if (spec.startsWith("@")) {
        const atIndex = spec.indexOf("@", 1);
        return normalizeName(atIndex === -1 ? spec : spec.slice(0, atIndex));
    }
    return normalizeName(spec.split("@")[0] ?? spec);
}
function normalizePnpmVersion(version) {
    return version.replace(/\(.+$/, "").replace(/^.*@(?=\d)/, "");
}
function parseRequirementLine(line) {
    const cleaned = line.replace(/#.*/, "").trim();
    if (!cleaned || cleaned.startsWith("-"))
        return undefined;
    const withoutExtras = cleaned.replace(/\[[^\]]+\]/, "");
    const match = withoutExtras.match(/^([A-Za-z0-9_.-]+)\s*([<>=!~]=?.*)?$/);
    if (!match?.[1])
        return undefined;
    const range = match[2]?.trim() ?? "unknown";
    return {
        name: match[1],
        version: versionFromPythonRange(range),
        range
    };
}
function versionFromPythonRange(range) {
    const pinned = range.match(/^==\s*([A-Za-z0-9_.!+-]+)/);
    return pinned?.[1] ?? "unknown";
}
function mergeNodes(nodes) {
    const merged = new Map();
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
//# sourceMappingURL=parsers.js.map