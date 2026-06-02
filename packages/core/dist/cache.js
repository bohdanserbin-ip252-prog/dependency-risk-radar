import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
export class DiskMetadataCache {
    cacheDir;
    ttlMs;
    now;
    constructor(options) {
        this.cacheDir = options.cacheDir;
        this.ttlMs = options.ttlMs ?? 24 * 60 * 60 * 1000;
        this.now = options.now ?? (() => new Date());
    }
    async get(key) {
        try {
            const envelope = JSON.parse(await readFile(this.fileFor(key), "utf8"));
            const age = this.now().getTime() - new Date(envelope.writtenAt).getTime();
            if (age > this.ttlMs)
                return undefined;
            return envelope.value;
        }
        catch {
            return undefined;
        }
    }
    async set(key, value) {
        await mkdir(this.cacheDir, { recursive: true });
        const envelope = {
            writtenAt: this.now().toISOString(),
            value
        };
        await writeFile(this.fileFor(key), `${JSON.stringify(envelope, null, 2)}\n`, "utf8");
    }
    fileFor(key) {
        const encoded = Buffer.from(key).toString("base64url");
        return path.join(this.cacheDir, `${encoded}.json`);
    }
}
//# sourceMappingURL=cache.js.map