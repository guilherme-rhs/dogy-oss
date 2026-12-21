import { describe, expect, it } from "vitest";
import type { ProjectDoc } from "../dogy-api";
import { buildDocTree } from "./doc-tree";

const doc = (id: string, parentPageId: string | null, isRoot = false): ProjectDoc => ({
  id,
  slugId: `s-${id}`,
  title: id,
  icon: null,
  parentPageId,
  isRoot,
});

describe("buildDocTree", () => {
  it("nests the pages under the project page, in order", () => {
    const tree = buildDocTree([
      doc("root", null, true),
      doc("a", "root"),
      doc("a1", "a"),
      doc("b", "root"),
    ]);
    expect(tree?.id).toBe("root");
    expect(tree?.children.map((c) => c.id)).toEqual(["a", "b"]);
    expect(tree?.children[0].children.map((c) => c.id)).toEqual(["a1"]);
  });

  it("hangs a page whose parent is hidden from the root", () => {
    const tree = buildDocTree([doc("root", null, true), doc("x", "hidden")]);
    expect(tree?.children.map((c) => c.id)).toEqual(["x"]);
  });

  it("has no tree without the root page", () => {
    expect(buildDocTree([doc("a", "root")])).toBeNull();
  });
});
