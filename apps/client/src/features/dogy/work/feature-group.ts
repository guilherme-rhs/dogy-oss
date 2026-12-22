import type { Feature, WorkItem } from "../dogy-api";

export const FEATURE_GROUPS = [
  { id: "active", label: "Em andamento" },
  { id: "planned", label: "Planejados" },
  { id: "done", label: "Concluídos" },
] as const;

export function featureGroup(
  feature: Pick<Feature, "total" | "done">,
  items: Pick<WorkItem, "status">[],
): (typeof FEATURE_GROUPS)[number]["id"] {
  if (feature.total > 0 && feature.done === feature.total) return "done";
  if (items.some(({ status }) => status !== "a_fazer")) return "active";
  return "planned";
}
