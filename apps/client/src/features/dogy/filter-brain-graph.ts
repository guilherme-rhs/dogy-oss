import type { Graph } from "./dogy-api";

export function filterBrainGraph(
  graph: Graph,
  types: string[],
  projectId: string | null,
) {
  const nodes = graph.nodes.filter(
    (node) =>
      types.includes(node.type) && (!projectId || node.projectId === projectId),
  );
  const ids = new Set(nodes.map(({ id }) => id));
  const edges = graph.edges.filter(
    ({ sourceId, targetId }) => ids.has(sourceId) && ids.has(targetId),
  );
  return { nodes, edges };
}
