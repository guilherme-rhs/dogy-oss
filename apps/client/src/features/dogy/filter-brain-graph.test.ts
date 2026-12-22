import { describe, expect, it } from "vitest";
import type { Graph, GraphNode } from "./dogy-api";
import { filterBrainGraph } from "./filter-brain-graph";

const node = (
  id: string,
  type: GraphNode["type"],
  projectId?: string,
): GraphNode => ({
  id,
  type,
  projectId,
  label: id,
  url: "/",
  isExample: false,
  spaceId: "space",
  spaceSlug: "space",
  spaceName: "Space",
});

const graph: Graph = {
  nodes: [
    node("doc", "doc", "a"),
    node("task", "task", "a"),
    node("other", "doc", "b"),
    node("meeting", "meeting"),
  ],
  edges: [
    { sourceId: "doc", targetId: "task", kind: "ligacao" },
    { sourceId: "doc", targetId: "other", kind: "ligacao" },
  ],
  spaces: [],
};

describe("filterBrainGraph", () => {
  const types = ["doc", "task", "meeting"];

  it("keeps only nodes from the selected project and their internal links", () => {
    const result = filterBrainGraph(graph, types, "a");
    expect(result.nodes.map(({ id }) => id)).toEqual(["doc", "task"]);
    expect(result.edges).toEqual([graph.edges[0]]);
  });

  it("combines project and type filters and can clear the project", () => {
    expect(filterBrainGraph(graph, ["doc"], "a").edges).toEqual([]);
    expect(filterBrainGraph(graph, types, null).nodes).toEqual(graph.nodes);
    expect(filterBrainGraph(graph, types, "missing").nodes).toEqual([]);
  });
});
