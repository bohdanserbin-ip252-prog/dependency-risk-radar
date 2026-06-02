import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { PackageMetadata } from "./types.js";

export type DiskMetadataCacheOptions = {
  cacheDir: string;
  ttlMs?: number;
  now?: () => Date;
};

type CacheEnvelope = {
  writtenAt: string;
  value: PackageMetadata;
};

export class DiskMetadataCache {
  private readonly cacheDir: string;
  private readonly ttlMs: number;
  private readonly now: () => Date;

  constructor(options: DiskMetadataCacheOptions) {
    this.cacheDir = options.cacheDir;
    this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
    this.now = options.now ?? (() => new Date());
  }

  async get(key: string): Promise<PackageMetadata | undefined> {
    try {
      const envelope = JSON.parse(await readFile(this.fileFor(key), "utf8")) as CacheEnvelope;
      const age = this.now().getTime() - new Date(envelope.writtenAt).getTime();
      if (age > this.ttlMs) return undefined;
      return envelope.value;
    } catch {
      return undefined;
    }
  }

  async set(key: string, value: PackageMetadata): Promise<void> {
    await mkdir(this.cacheDir, { recursive: true });
    const envelope: CacheEnvelope = {
      writtenAt: this.now().toISOString(),
      value
    };
    await writeFile(this.fileFor(key), `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
  }

  private fileFor(key: string): string {
    const encoded = Buffer.from(key).toString("base64url");
    return path.join(this.cacheDir, `${encoded}.json`);
  }
}
