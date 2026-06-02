import { access, mkdir, readFile, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";
export function clamp(value, min = 0, max = 100) {
    return Math.max(min, Math.min(max, Math.round(value)));
}
export async function exists(filePath) {
    try {
        await access(filePath);
        return true;
    }
    catch {
        return false;
    }
}
export async function readJson(filePath) {
    return JSON.parse(await readFile(filePath, "utf8"));
}
export async function writeJson(filePath, value) {
    await mkdir(path.dirname(filePath), { recursive: true });
    await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}
export function normalizeName(name) {
    return name.trim().toLowerCase();
}
export function buildPurl(ecosystem, name, version) {
    const encodedName = encodeURIComponent(normalizeName(name)).replace(/%2F/g, "/");
    return `pkg:${ecosystem}/${encodedName}@${version || "unknown"}`;
}
export function severityRank(severity) {
    return {
        info: 0,
        low: 1,
        medium: 2,
        high: 3,
        critical: 4
    }[severity] ?? 0;
}
export function severityToSarifLevel(severity) {
    if (severity === "critical" || severity === "high")
        return "error";
    if (severity === "medium" || severity === "low")
        return "warning";
    return "note";
}
export function maskSecrets(input) {
    return input.replace(/https?:\/\/([^/@:]+):([^/@]+)@/g, (prefix) => {
        const protocol = prefix.startsWith("https://") ? "https://" : "http://";
        return `${protocol}[redacted]@`;
    });
}
export function isPinnedRange(ecosystem, range) {
    if (!range)
        return false;
    const trimmed = range.trim();
    if (ecosystem === "pypi")
        return trimmed.startsWith("==");
    return /^\d+\.\d+\.\d+/.test(trimmed) || trimmed.startsWith("file:") || trimmed.startsWith("workspace:");
}
export async function walkFiles(rootPath, excludedNames) {
    const results = [];
    const excluded = new Set(excludedNames);
    async function visit(current) {
        const currentStat = await stat(current);
        if (currentStat.isDirectory()) {
            if (excluded.has(path.basename(current)))
                return;
            const entries = await readdir(current);
            await Promise.all(entries.map((entry) => visit(path.join(current, entry))));
            return;
        }
        results.push(current);
    }
    await visit(rootPath);
    return results;
}
export function unique(items) {
    return [...new Set(items)];
}
export function toPosixPath(filePath) {
    return filePath.split(path.sep).join("/");
}
export function stableId(...parts) {
    return parts.filter(Boolean).join(":").replace(/\s+/g, "-").toLowerCase();
}
//# sourceMappingURL=utils.js.map