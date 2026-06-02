import path from "node:path";
import { loadConfig, loadConfigFile } from "./config.js";
import { DiskMetadataCache } from "./cache.js";
import {
  CachedMetadataProvider,
  collectMetadata,
  loadLocalMetadataProvider,
  NullMetadataProvider,
  RegistryMetadataProvider
} from "./metadata.js";
import { parseProjectDependencies } from "./parsers.js";
import { buildDependencyGraph } from "./graph.js";
import { evaluatePolicy } from "./policy.js";
import { calculateRepositoryRisk, scoreDependencies } from "./risk.js";
import type { DependencyRiskConfig, Ecosystem, ScanOptions, ScanReport } from "./types.js";
import { exists, unique } from "./utils.js";

export async function scanProject(options: ScanOptions = {}): Promise<ScanReport> {
  const rootPath = path.resolve(options.rootPath ?? ".");
  const config = await resolveConfig(options);
  const ecosystems = resolveEcosystems(config, options.ecosystems);
  const now = options.now ?? new Date();
  const nodes = await parseProjectDependencies({
    rootPath,
    excludedNames: config.scan.exclude,
    ecosystems
  });
  const graph = buildDependencyGraph(nodes);

  const providers = [];
  const localProvider = await loadLocalMetadataProvider(rootPath);
  if (localProvider) providers.push(localProvider);
  const cacheDir = options.cacheDir ?? path.join(rootPath, ".cache", "dep-risk");
  if (!options.offline) {
    providers.push(
      new CachedMetadataProvider(
        new RegistryMetadataProvider(),
        new DiskMetadataCache({ cacheDir, now: () => now }),
        false
      )
    );
  }
  providers.push(
    new CachedMetadataProvider(
      new NullMetadataProvider(),
      new DiskMetadataCache({ cacheDir, now: () => now }),
      Boolean(options.offline)
    )
  );
  const metadata = await collectMetadata(nodes, providers);
  const scores = scoreDependencies(nodes, metadata.metadataByPackageId, config);
  const prePolicy = evaluatePolicy({ scores }, config, now);
  let repository = calculateRepositoryRisk(scores, prePolicy.status === "fail");
  const finalPolicy = evaluatePolicy({ scores, repository }, config, now);
  repository = calculateRepositoryRisk(scores, finalPolicy.status === "fail");

  return {
    generatedAt: now.toISOString(),
    rootPath,
    ecosystems: unique(nodes.map((node) => node.package.ecosystem)),
    dependencies: nodes,
    graph: {
      edges: graph.edges,
      directDependencyIds: graph.directDependencyIds,
      transitiveDependencyIds: graph.transitiveDependencyIds
    },
    scores,
    repository,
    policy: finalPolicy,
    config,
    metadataSources: metadata.sources
  };
}

async function resolveConfig(options: ScanOptions): Promise<DependencyRiskConfig> {
  if (options.config) return options.config;
  if (options.configPath && (await exists(options.configPath))) return loadConfigFile(options.configPath);
  const defaultPath = path.join(path.resolve(options.rootPath ?? "."), "dep-risk.config.yaml");
  if (await exists(defaultPath)) return loadConfigFile(defaultPath);
  return loadConfig();
}

function resolveEcosystems(config: DependencyRiskConfig, override?: Ecosystem[]): Ecosystem[] {
  if (override?.length) return override;
  const ecosystems: Ecosystem[] = [];
  if (config.ecosystems.npm) ecosystems.push("npm");
  if (config.ecosystems.python) ecosystems.push("pypi");
  return ecosystems;
}
