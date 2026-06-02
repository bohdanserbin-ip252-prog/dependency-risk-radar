import type { DependencyNode, Ecosystem } from "./types.js";
type ParserOptions = {
    rootPath: string;
    excludedNames: string[];
    ecosystems: Ecosystem[];
};
export declare function parseProjectDependencies(options: ParserOptions): Promise<DependencyNode[]>;
export declare function detectSupportedFiles(rootPath: string, excludedNames: string[]): Promise<string[]>;
export {};
//# sourceMappingURL=parsers.d.ts.map