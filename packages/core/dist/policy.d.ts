import type { DependencyRiskConfig, DependencyRiskScore, PolicyEvaluation, RepositoryRisk } from "./types.js";
type PolicyInput = {
    scores: DependencyRiskScore[];
    repository?: RepositoryRisk;
};
export declare function evaluatePolicy(input: PolicyInput, config: DependencyRiskConfig, now?: Date): PolicyEvaluation;
export {};
//# sourceMappingURL=policy.d.ts.map