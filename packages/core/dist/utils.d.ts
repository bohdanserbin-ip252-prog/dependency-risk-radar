import type { Ecosystem } from "./types.js";
export declare function clamp(value: number, min?: number, max?: number): number;
export declare function exists(filePath: string): Promise<boolean>;
export declare function readJson<T>(filePath: string): Promise<T>;
export declare function writeJson(filePath: string, value: unknown): Promise<void>;
export declare function normalizeName(name: string): string;
export declare function buildPurl(ecosystem: Ecosystem, name: string, version: string): string;
export declare function severityRank(severity: string): number;
export declare function severityToSarifLevel(severity: string): "note" | "warning" | "error";
export declare function maskSecrets(input: string): string;
export declare function isPinnedRange(ecosystem: Ecosystem, range: string | undefined): boolean;
export declare function walkFiles(rootPath: string, excludedNames: string[]): Promise<string[]>;
export declare function unique<T>(items: T[]): T[];
export declare function toPosixPath(filePath: string): string;
export declare function stableId(...parts: string[]): string;
//# sourceMappingURL=utils.d.ts.map