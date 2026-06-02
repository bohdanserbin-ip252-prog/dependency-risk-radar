import path from "node:path";
import { exists, readJson } from "./utils.js";
export class LocalMetadataProvider {
    name = "local-fixture-metadata";
    metadata;
    constructor(metadata) {
        this.metadata = metadata;
    }
    async getMetadata(node) {
        return this.metadata[node.package.purl];
    }
}
export class CachedMetadataProvider {
    name;
    cache;
    provider;
    offline;
    constructor(provider, cache, offline) {
        this.name = `cache+${provider.name}`;
        this.provider = provider;
        this.cache = cache;
        this.offline = offline;
    }
    async getMetadata(node) {
        const cached = await this.cache.get(node.package.purl);
        if (cached)
            return cached;
        if (this.offline)
            return undefined;
        const fresh = await this.provider.getMetadata(node);
        if (fresh)
            await this.cache.set(node.package.purl, fresh);
        return fresh;
    }
}
export class NullMetadataProvider {
    name = "none";
    async getMetadata() {
        return undefined;
    }
}
export class RegistryMetadataProvider {
    name = "registry+osv";
    timeoutMs;
    constructor(options = {}) {
        this.timeoutMs = options.timeoutMs ?? 5000;
    }
    async getMetadata(node) {
        const [registry, advisories] = await Promise.all([
            this.fetchRegistryMetadata(node).catch(() => undefined),
            this.fetchOsvAdvisories(node).catch(() => [])
        ]);
        if (!registry && advisories.length === 0)
            return undefined;
        return {
            ...(registry ?? {}),
            ...(advisories.length > 0 ? { advisories } : {})
        };
    }
    async fetchRegistryMetadata(node) {
        if (node.package.ecosystem === "npm")
            return this.fetchNpmMetadata(node);
        return this.fetchPypiMetadata(node);
    }
    async fetchNpmMetadata(node) {
        const url = `https://registry.npmjs.org/${encodeURIComponent(node.package.name)}`;
        const data = (await this.fetchJson(url));
        const versionData = data.versions?.[node.package.version];
        const latestVersion = data["dist-tags"]?.latest;
        const releaseDate = data.time?.[node.package.version];
        const installScripts = Object.keys(versionData?.scripts ?? {}).filter((script) => ["preinstall", "install", "postinstall"].includes(script));
        return {
            ...(versionData?.license ? { license: versionData.license } : {}),
            ...(latestVersion ? { latestVersion } : {}),
            ...(releaseDate ? { daysSinceRelease: daysBetween(new Date(releaseDate), new Date()) } : {}),
            ...(versionData?.maintainers ? { maintainers: versionData.maintainers.length } : {}),
            ...(versionData?.deprecated ? { deprecated: versionData.deprecated } : {}),
            ...(installScripts.length > 0 ? { installScripts } : {})
        };
    }
    async fetchPypiMetadata(node) {
        const versionSegment = node.package.version === "unknown" ? "" : `/${encodeURIComponent(node.package.version)}`;
        const data = (await this.fetchJson(`https://pypi.org/pypi/${encodeURIComponent(node.package.name)}${versionSegment}/json`));
        const version = node.package.version === "unknown" ? data.info?.version : node.package.version;
        const release = version ? data.releases?.[version]?.[0]?.upload_time_iso_8601 : undefined;
        return {
            license: data.info?.license || "Unknown",
            ...(data.info?.version ? { latestVersion: data.info.version } : {}),
            ...(release ? { daysSinceRelease: daysBetween(new Date(release), new Date()) } : {}),
            ...(data.info?.project_urls?.Repository || data.info?.project_urls?.Homepage
                ? { repositoryUrl: data.info.project_urls.Repository ?? data.info.project_urls.Homepage }
                : {})
        };
    }
    async fetchOsvAdvisories(node) {
        if (node.package.version === "unknown")
            return [];
        const ecosystem = node.package.ecosystem === "npm" ? "npm" : "PyPI";
        const data = (await this.fetchJson("https://api.osv.dev/v1/query", {
            method: "POST",
            body: JSON.stringify({
                package: { name: node.package.name, ecosystem },
                version: node.package.version
            }),
            headers: { "Content-Type": "application/json" }
        }));
        return (data.vulns ?? []).map((vuln) => {
            const fixedVersion = vuln.affected
                ?.flatMap((affected) => affected.ranges ?? [])
                .flatMap((range) => range.events ?? [])
                .find((event) => event.fixed)?.fixed;
            return {
                id: vuln.id,
                severity: normalizeOsvSeverity(vuln.database_specific?.severity),
                title: vuln.summary ?? vuln.id,
                ...(fixedVersion ? { fixedVersion } : {})
            };
        });
    }
    async fetchJson(url, init = {}) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
        try {
            const response = await fetch(url, {
                ...init,
                signal: controller.signal
            });
            if (!response.ok)
                throw new Error(`Metadata request failed with ${response.status}`);
            return response.json();
        }
        finally {
            clearTimeout(timeout);
        }
    }
}
export async function loadLocalMetadataProvider(rootPath) {
    const metadataPath = path.join(rootPath, "dep-risk.metadata.json");
    if (!(await exists(metadataPath)))
        return undefined;
    const file = await readJson(metadataPath);
    return new LocalMetadataProvider(file.packages ?? {});
}
function daysBetween(start, end) {
    return Math.max(0, Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)));
}
function normalizeOsvSeverity(value) {
    const normalized = value?.toLowerCase();
    if (normalized === "critical" || normalized === "high" || normalized === "medium" || normalized === "low") {
        return normalized;
    }
    return "medium";
}
export async function collectMetadata(nodes, providers) {
    const metadataByPackageId = new Map();
    const usedSources = new Set();
    for (const node of nodes) {
        for (const provider of providers) {
            const metadata = await provider.getMetadata(node);
            if (metadata) {
                metadataByPackageId.set(node.id, metadata);
                usedSources.add(provider.name);
                break;
            }
        }
    }
    return {
        metadataByPackageId,
        sources: [...usedSources]
    };
}
//# sourceMappingURL=metadata.js.map