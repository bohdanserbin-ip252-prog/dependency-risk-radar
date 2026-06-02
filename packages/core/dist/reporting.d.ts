import type { ReportFormat, ScanReport } from "./types.js";
export declare function renderReport(report: ScanReport, format: ReportFormat): string;
export declare function renderMarkdown(report: ScanReport): string;
export declare function renderTable(report: ScanReport): string;
export declare function renderSarif(report: ScanReport): unknown;
export declare function renderCycloneDx(report: ScanReport): unknown;
//# sourceMappingURL=reporting.d.ts.map