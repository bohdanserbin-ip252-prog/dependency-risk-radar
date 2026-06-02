import type { DependencyRiskConfig, ReportFormat, Severity } from "./types.js";
export declare function loadConfig(input?: string | Partial<DependencyRiskConfig>): DependencyRiskConfig;
export declare function loadConfigFile(configPath: string): Promise<DependencyRiskConfig>;
export declare function defaultConfigYaml(): string;
export declare function parseReportFormats(value: string | undefined, fallback: ReportFormat[]): ReportFormat[];
export declare function parseSeverities(value: string[]): Severity[];
//# sourceMappingURL=config.d.ts.map