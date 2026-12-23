import type { Project, WorkItem } from "../dogy-api";
import { BOARD_COLUMNS, columnOf } from "./board-columns";
import dayjs from "dayjs";

export const overviewMetrics = {
  completed: "Finalizadas",
  updated: "Atualizadas",
  created: "Criadas",
  upcoming: "Vencem nos próximos 7 dias",
  overdue: "Atrasadas",
} as const;

export function matchesOverviewMetric(item: WorkItem, metric: string, since: number, today: string) {
  switch (metric) {
    case "completed": return !!item.completedAt && Date.parse(item.completedAt) >= since;
    case "updated": return !!item.updatedAt && item.updatedAt !== item.createdAt && Date.parse(item.updatedAt) >= since;
    case "created": return !!item.createdAt && Date.parse(item.createdAt) >= since;
    case "upcoming": return item.status !== "feito" && !!item.dueDate &&
      item.dueDate >= today && item.dueDate <= dayjs(today).add(7, "day").format("YYYY-MM-DD");
    case "overdue": return item.status !== "feito" && !!item.dueDate && item.dueDate < today;
    default: return true;
  }
}

/** Midnight, here, of the first day of a period that ends today. */
export const periodStart = (days: number) =>
  dayjs().startOf("day").subtract(days - 1, "day").valueOf();

/** One value per calendar day, from the day of `start`. */
export function cumulativeSeries(items: WorkItem[], field: "createdAt" | "completedAt", start: number, days: number) {
  const first = dayjs(start).startOf("day");
  const counts = Array<number>(days).fill(0);
  for (const item of items) {
    const stamp = item[field];
    if (!stamp) continue;
    const index = dayjs(stamp).startOf("day").diff(first, "day");
    if (index >= 0 && index < days) counts[index]++;
  }
  let sum = 0;
  return counts.map((count) => (sum += count));
}

export function summarizeOverview(
  items: WorkItem[],
  projects: Project[],
  activity: { name: string; count: number }[],
  projectId: string,
  since: number,
  today: string,
) {
  const totals = BOARD_COLUMNS.map(({ value, label }) => ({ value, label, count: 0 }));
  const people = new Map<string, {
    name: string; open: number; active: number; done: number; activity: number; count: number;
  }>();
  const byProject = new Map<string, { name: string; count: number }>();
  const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
  const person = (name: string | null) => {
    const key = name?.trim().toLocaleLowerCase("pt-BR") || "";
    if (!people.has(key)) {
      people.set(key, { name: name || "Sem responsável", open: 0, active: 0, done: 0, activity: 0, count: 0 });
    }
    return people.get(key)!;
  };
  let late = 0;
  for (const item of items) {
    if (projectId && item.projectId !== projectId) continue;
    const column = columnOf(item);
    const complete = column === "feito";
    totals.find(({ value }) => value === column)!.count++;
    if (!complete && item.dueDate && item.dueDate < today) late++;
    if (complete && !(item.completedAt && Date.parse(item.completedAt) >= since)) continue;

    const row = person(item.assigneeName);
    row.count++;
    if (complete) row.done++;
    else {
      row.open++;
      if (column === "fazendo") row.active++;
    }
    const key = item.projectId ?? "";
    const project = byProject.get(key) ?? {
      name: projectNames.get(key) ?? "Sem projeto",
      count: 0,
    };
    project.count++;
    byProject.set(key, project);
  }
  for (const event of activity) person(event.name).activity += event.count;
  const sortRows = (a: { name: string; count: number }, b: typeof a) =>
    b.count - a.count || a.name.localeCompare(b.name, "pt-BR");
  return {
    totals, late,
    people: [...people.values()].sort(sortRows),
    projects: [...byProject.values()].sort(sortRows),
  };
}
