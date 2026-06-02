import type { DependencyNode, PackageMetadata } from "./types.js";
import type { DiskMetadataCache } from "./cache.js";
export type MetadataProvider = {
    name: string;
    getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined>;
};
export declare class LocalMetadataProvider implements MetadataProvider {
    name: string;
    private readonly metadata;
    constructor(metadata: Record<string, PackageMetadata>);
    getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined>;
}
export declare class CachedMetadataProvider implements MetadataProvider {
    name: string;
    private readonly cache;
    private readonly provider;
    private readonly offline;
    constructor(provider: MetadataProvider, cache: DiskMetadataCache, offline: boolean);
    getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined>;
}
export declare class NullMetadataProvider implements MetadataProvider {
    name: string;
    getMetadata(): Promise<PackageMetadata | undefined>;
}
export declare class RegistryMetadataProvider implements MetadataProvider {
    name: string;
    private readonly timeoutMs;
    constructor(options?: {
        timeoutMs?: number;
    });
    getMetadata(node: DependencyNode): Promise<PackageMetadata | undefined>;
    private fetchRegistryMetadata;
    private fetchNpmMetadata;
    private fetchPypiMetadata;
    private fetchOsvAdvisories;
    private fetchJson;
}
export declare function loadLocalMetadataProvider(rootPath: string): Promise<LocalMetadataProvider | undefined>;
export declare function collectMetadata(nodes: DependencyNode[], providers: MetadataProvider[]): Promise<{
    metadataByPackageId: Map<string, PackageMetadata>;
    sources: string[];
}>;
//# sourceMappingURL=metadata.d.ts.map