import type { PackageMetadata } from "./types.js";
export type DiskMetadataCacheOptions = {
    cacheDir: string;
    ttlMs?: number;
    now?: () => Date;
};
export declare class DiskMetadataCache {
    private readonly cacheDir;
    private readonly ttlMs;
    private readonly now;
    constructor(options: DiskMetadataCacheOptions);
    get(key: string): Promise<PackageMetadata | undefined>;
    set(key: string, value: PackageMetadata): Promise<void>;
    private fileFor;
}
//# sourceMappingURL=cache.d.ts.map