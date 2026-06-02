import path from "node:path";
import type { AdvisoryMetadata, DependencyNode, PackageMetadata, Severity } from "./types.js";
import { exists, readJson } from "./utils.js";
import type { DiskMetadataCache } from "./cache.js";

export type MetadataProvider = {
  name: string;
  getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined>;
};

type FixtureMetadataFile = {
  packages?: Record<string, PackageMetadata>;
};

export class LocalMetadataProvider implements MetadataProvider {
  name = "local-fixture-metadata";
  private readonly metadata: Record<string, PackageMetadata>;

  constructor(metadata: Record<string, PackageMetadata>) {
    this.metadata = metadata;
  }

  async getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    return this.metadata[node.package.purl];
  }
}

export class CachedMetadataProvider implements MetadataProvider {
  name: string;
  private readonly cache: DiskMetadataCache;
  private readonly provider: MetadataProvider;
  private readonly offline: boolean;

  constructor(provider: MetadataProvider, cache: DiskMetadataCache, offline: boolean) {
    this.name = `cache+${provider.name}`;
    this.provider = provider;
    this.cache = cache;
    this.offline = offline;
  }

  async getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    const cached = await this.cache.get(node.package.purl);
    if (cached) return cached;
    if (this.offline) return undefined;
    const fresh = await this.provider.getMetadata(node);
    if (fresh) await this.cache.set(node.package.purl, fresh);
    return fresh;
  }
}

export class NullMetadataProvider implements MetadataProvider {
  name = "none";

  async getMetadata(): Promise<PackageMetadata | undefined> {
    return undefined;
  }
}

export class RegistryMetadataProvider implements MetadataProvider {
  name = "registry+osv";
  private readonly timeoutMs: number;

  constructor(options: { timeoutMs?: number } = {}) {
    this.timeoutMs = options.timeoutMs ?? 5000;
  }

  async getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    const [registry, advisories] = await Promise.all([
      this.fetchRegistryMetadata(node).catch(() => undefined),
      this.fetchOsvAdvisories(node).catch(() => [])
    ]);
    if (!registry && advisories.length === 0) return undefined;
    return {
      ...(registry ?? {}),
      ...(advisories.length > 0 ? { advisories } : {})
    };
  }

  private async fetchRegistryMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    if (node.package.ecosystem === "npm") return this.fetchNpmMetadata(node);
    return this.fetchPypiMetadata(node);
  }

  private async fetchNpmMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    const url = `https://registry.npmjs.org/${encodeURIComponent(node.package.name)}`;
    const data = (await this.fetchJson(url)) as {
      versions?: Record<
        string,
        {
          license?: string;
          deprecated?: string;
          maintainers?: unknown[];
          scripts?: Record<string, string>;
        }
      >;
      time?: Record<string, string>;
      "dist-tags"?: { latest?: string };
    };
    const versionData = data.versions?.[node.package.version];
    const latestVersion = data["dist-tags"]?.latest;
    const releaseDate = data.time?.[node.package.version];
    const installScripts = Object.keys(versionData?.scripts ?? {}).filter((script) =>
        ["preinstall", "install", "postinstall"].includes(script)
      );
    return {
      ...(versionData?.license ? { license: versionData.license } : {}),
      ...(latestVersion ? { latestVersion } : {}),
      ...(releaseDate ? { daysSinceRelease: daysBetween(new Date(releaseDate), new Date()) } : {}),
      ...(versionData?.maintainers ? { maintainers: versionData.maintainers.length } : {}),
      ...(versionData?.deprecated ? { deprecated: versionData.deprecated } : {}),
      ...(installScripts.length > 0 ? { installScripts } : {})
    };
  }

  private async fetchPypiMetadata(node: DependencyNode): Promise<PackageMetadata | undefined> {
    const versionSegment = node.package.version === "unknown" ? "" : `/${encodeURIComponent(node.package.version)}`;
    const data = (await this.fetchJson(
      `https://pypi.org/pypi/${encodeURIComponent(node.package.name)}${versionSegment}/json`
    )) as {
      info?: {
        license?: string;
        version?: string;
        project_urls?: Record<string, string>;
      };
      releases?: Record<string, Array<{ upload_time_iso_8601?: string }>>;
    };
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

  private async fetchOsvAdvisories(node: DependencyNode): Promise<AdvisoryMetadata[]> {
    if (node.package.version === "unknown") return [];
    const ecosystem = node.package.ecosystem === "npm" ? "npm" : "PyPI";
    const data = (await this.fetchJson("https://api.osv.dev/v1/query", {
      method: "POST",
      body: JSON.stringify({
        package: { name: node.package.name, ecosystem },
        version: node.package.version
      }),
      headers: { "Content-Type": "application/json" }
    })) as {
      vulns?: Array<{
        id: string;
        summary?: string;
        severity?: Array<{ type: string; score: string }>;
        database_specific?: { severity?: string };
        affected?: Array<{ ranges?: Array<{ events?: Array<{ fixed?: string }> }> }>;
      }>;
    };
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

  private async fetchJson(url: string, init: RequestInit = {}): Promise<unknown> {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.timeoutMs);
    try {
      const response = await fetch(url, {
        ...init,
        signal: controller.signal
      });
      if (!response.ok) throw new Error(`Metadata request failed with ${response.status}`);
      return response.json();
    } finally {
      clearTimeout(timeout);
    }
  }
}

export async function loadLocalMetadataProvider(rootPath: string): Promise<LocalMetadataProvider | undefined> {
  const metadataPath = path.join(rootPath, "dep-risk.metadata.json");
  if (!(await exists(metadataPath))) return undefined;
  const file = await readJson<FixtureMetadataFile>(metadataPath);
  return new LocalMetadataProvider(file.packages ?? {});
}

function daysBetween(start: Date, end: Date): number {
  return Math.max(0, Math.floor((end.getTime() - start.getTime()) / (24 * 60 * 60 * 1000)));
}

function normalizeOsvSeverity(value: string | undefined): Severity {
  const normalized = value?.toLowerCase();
  if (normalized === "critical" || normalized === "high" || normalized === "medium" || normalized === "low") {
    return normalized;
  }
  return "medium";
}

export async function collectMetadata(
  nodes: DependencyNode[],
  providers: MetadataProvider[]
): Promise<{
  metadataByPackageId: Map<string, PackageMetadata>;
  sources: string[];
}> {
  const metadataByPackageId = new Map<string, PackageMetadata>();
  const usedSources = new Set<string>();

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
