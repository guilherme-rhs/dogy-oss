import { useQueryClient } from "@tanstack/react-query";
import { useQueryEmit } from "@/features/websocket/use-query-emit.ts";

/**
 * Shows pages made by a project or a feature in the sidebar, here and on the
 * screens of the other people in the space.
 */
export function useRefreshPageTree(spaceId: string) {
  const queryClient = useQueryClient();
  const emit = useQueryEmit();
  return () => {
    queryClient.refetchQueries({ queryKey: ["root-sidebar-pages", spaceId] });
    queryClient.invalidateQueries({ queryKey: ["sidebar-pages"] });
    queryClient.invalidateQueries({ queryKey: ["recent-changes", spaceId] });
    setTimeout(() => emit({ operation: "refetchRootTreeNodeEvent", spaceId }), 50);
  };
}
