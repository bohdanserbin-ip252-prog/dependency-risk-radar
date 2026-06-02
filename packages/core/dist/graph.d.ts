import type { DependencyNode } from "./types.js";
export type DependencyGraphEdge = {
    from: string;
    to: string;
};
export type DependencyGraph = {
    nodes: DependencyNode[];
    edges: DependencyGraphEdge[];
    directDependencyIds: string[];
    transitiveDependencyIds: string[];
};
export declare function buildDependencyGraph(nodes: DependencyNode[]): DependencyGraph;
//# sourceMappingURL=graph.d.ts.map