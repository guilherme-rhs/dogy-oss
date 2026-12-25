// Dogy Gestão: filters and order of the work items. The filters are kept on
// the screen, per space.
import type { ItemPriority, WorkItem } from "../dogy-api";
import { BOARD_COLUMNS, columnOf } from "./board-columns";

/** The person filter value for items with nobody responsible. */
export const NOBODY = "__ninguem__";

export type SortBy = "manual" | "priority" | "startDate" | "dueDate" | "status" | "assignee";

export interface WorkFilters {
  search: string;
  type: string | null;
  priorities: ItemPriority[];
  people: string[];
  projectId: string | null;
  featureId: string | null;
  sortBy: SortBy;
  descending: boolean;
}

export const DEFAULT_FILTERS: WorkFilters = {
  search: "",
  type: null,
  priorities: [],
  people: [],
  projectId: null,
  featureId: null,
  sortBy: "manual",
  descending: false,
};

/** Fills in what an older saved filter does not have. */
export const withDefaults = (
  saved: Partial<WorkFilters> | null | undefined,
): WorkFilters => {
  const filters = { ...DEFAULT_FILTERS, ...(saved ?? {}) };
  // The order by the old planned date is now by the planned start.
  return (filters.sortBy as string) === "plannedDate"
    ? { ...filters, sortBy: "startDate" }
    : filters;
};

export const PRIORITY_RANK: Record<ItemPriority, number> = {
  urgente: 0,
  alta: 1,
  media: 2,
  baixa: 3,
};

export function filterItems(items: WorkItem[], filters: WorkFilters) {
  const text = filters.search.trim().toLocaleLowerCase();
  return items.filter(
    (item) =>
      (!filters.type || item.type === filters.type) &&
      (filters.priorities.length === 0 ||
        filters.priorities.includes(item.priority)) &&
      (filters.people.length === 0 ||
        filters.people.includes(item.assigneeName?.trim() || NOBODY)) &&
      (!filters.projectId || item.projectId === filters.projectId) &&
      (!filters.featureId || item.featureId === filters.featureId) &&
      (!text ||
        `dog-${item.number} ${item.title} ${item.assigneeName ?? ""}`
          .toLocaleLowerCase()
          .includes(text)),
  );
}

const columnRank = (item: WorkItem) =>
  BOARD_COLUMNS.findIndex(({ value }) => value === columnOf(item));

/**
 * A copy of the items in the chosen order. Items with no value (no date, no
 * person) go last in both directions; ties keep the manual order.
 */
export function sortItems(
  items: WorkItem[],
  sortBy: SortBy,
  descending = false,
): WorkItem[] {
  const manual = [...items].sort((a, b) => a.position - b.position);
  if (sortBy === "manual") return descending ? manual.reverse() : manual;
  const valueOf = (item: WorkItem): string | number | null => {
    switch (sortBy) {
      case "priority":
        return PRIORITY_RANK[item.priority];
      case "startDate":
        return item.startDate;
      case "dueDate":
        return item.dueDate;
      case "status":
        return columnRank(item);
      case "assignee":
        return item.assigneeName?.trim().toLocaleLowerCase() || null;
    }
  };
  const sign = descending ? -1 : 1;
  return manual.sort((a, b) => {
    const x = valueOf(a);
    const y = valueOf(b);
    if (x === y) return 0;
    if (x === null) return 1;
    if (y === null) return -1;
    if (typeof x === "number" && typeof y === "number") return sign * (x - y);
    return sign * String(x).localeCompare(String(y), "pt-BR");
  });
}

/** Everyone responsible for some item, by name. */
export const peopleOf = (items: WorkItem[]) =>
  [...new Set(items.map((item) => item.assigneeName?.trim()).filter(Boolean))].sort(
    (a, b) => a.localeCompare(b, "pt-BR"),
  );
