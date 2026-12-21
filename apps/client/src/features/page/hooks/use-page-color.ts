import { useMemo } from "react";
import { useAtomValue } from "jotai";
import { treeDataAtom } from "@/features/page/tree/atoms/tree-data-atom.ts";
import { findBreadcrumbPath } from "@/features/page/tree/utils/utils.ts";
import {
  type ResolvedPageColor,
  resolvePageColor,
} from "@/features/page/page-color";
import type { IPage } from "@/features/page/types/page.types";

type ColorPage = Pick<IPage, "id" | "color" | "inheritedColor" | "hasChildren">;

/**
 * Dogy: the color of an open page. Uses the sidebar tree when the page is in
 * it, so a new color on a parent shows at once; else what the server sent.
 */
export function usePageColor(page?: ColorPage | null): ResolvedPageColor | null {
  const tree = useAtomValue(treeDataAtom);

  return useMemo(() => {
    if (!page) return null;
    const path = findBreadcrumbPath(tree, page.id);
    if (path?.length) {
      let inherited: string | null = null;
      for (const node of path.slice(0, -1)) {
        inherited = resolvePageColor({
          color: node.color,
          inheritedColor: inherited,
        }).passDown;
      }
      const self = path[path.length - 1];
      return resolvePageColor({
        color: self.color,
        inheritedColor: inherited,
        hasChildren: self.hasChildren || self.children?.length > 0,
      });
    }
    return resolvePageColor(page);
  }, [tree, page?.id, page?.color, page?.inheritedColor, page?.hasChildren]);
}
