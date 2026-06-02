import { type ScanReport } from "@dependency-risk-radar/core";
export type ActionAnnotation = {
    level: "notice" | "warning" | "error";
    title: string;
    message: string;
};
export declare function buildActionSummary(report: ScanReport): string;
export declare function createAnnotations(report: ScanReport): ActionAnnotation[];
export declare function runAction(): Promise<void>;
