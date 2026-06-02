export function buildDependencyGraph(nodes) {
    const nodeByName = new Map(nodes.map((node) => [node.package.name, node]));
    const edges = [];
    for (const node of nodes) {
        for (const dependencyPath of node.paths) {
            for (let index = 0; index < dependencyPath.length - 1; index += 1) {
                const fromName = dependencyPath[index];
                const toName = dependencyPath[index + 1];
                const from = fromName ? nodeByName.get(fromName) : undefined;
                const to = toName ? nodeByName.get(toName) : undefined;
                if (from && to)
                    edges.push({ from: from.id, to: to.id });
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
function dedupeEdges(edges) {
    const seen = new Set();
    return edges.filter((edge) => {
        const key = `${edge.from}->${edge.to}`;
        if (seen.has(key))
            return false;
        seen.add(key);
        return true;
    });
}
//# sourceMappingURL=graph.js.map