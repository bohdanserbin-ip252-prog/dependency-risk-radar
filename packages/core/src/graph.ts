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

export function buildDependencyGraph(nodes: DependencyNode[]): DependencyGraph {
  const nodeByName = new Map(nodes.map((node) => [node.package.name, node]));
  const edges: DependencyGraphEdge[] = [];

  for (const node of nodes) {
    for (const dependencyPath of node.paths) {
      for (let index = 0; index < dependencyPath.length - 1; index += 1) {
        const fromName = dependencyPath[index];
        const toName = dependencyPath[index + 1];
        const from = fromName ? nodeByName.get(fromName) : undefined;
        const to = toName ? nodeByName.get(toName) : undefined;
        if (from && to) edges.push({ from: from.id, to: to.id });
      }
    }
  }

  return {
    nodes,
    edges: dedupeEdges(edges),
    directDependencyIds: nodes.filter((node) => node.direct).map((node) => node.id),
    transitiveDependencyIds: nodes.filter((node) => !node.direct).map((node) => node.id)
  };
}

function dedupeEdges(edges: DependencyGraphEdge[]): DependencyGraphEdge[] {
  const seen = new Set<string>();
  return edges.filter((edge) => {
    const key = `${edge.from}->${edge.to}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
