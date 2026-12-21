// Dogy Projetos: the pages of a project as a tree, from its root page down.
import type { ProjectDoc } from "../dogy-api";

export interface DocNode extends ProjectDoc {
  children: DocNode[];
}

/** The tree of the docs, in the order they come. Orphans hang from the root. */
export function buildDocTree(docs: ProjectDoc[]): DocNode | null {
  const nodes = new Map<string, DocNode>(
    docs.map((doc) => [doc.id, { ...doc, children: [] }]),
  );
  const root = docs.find((doc) => doc.isRoot);
  if (!root) return null;
  for (const doc of docs) {
    if (doc.isRoot) continue;
    const parent = nodes.get(doc.parentPageId) ?? nodes.get(root.id);
    parent.children.push(nodes.get(doc.id));
  }
  return nodes.get(root.id);
}
