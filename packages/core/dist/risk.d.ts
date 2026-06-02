import type { DependencyNode, DependencyRiskConfig, DependencyRiskScore, PackageMetadata, RepositoryRisk } from "./types.js";
export declare function scoreDependencies(nodes: DependencyNode[], metadataByPackageId: Map<string, PackageMetadata>, config: DependencyRiskConfig): DependencyRiskScore[];
export declare function calculateRepositoryRisk(scores: DependencyRiskScore[], policyFailed: boolean): RepositoryRisk;
//# sourceMappingURL=risk.d.ts.map