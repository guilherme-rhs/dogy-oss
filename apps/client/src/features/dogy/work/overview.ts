import type { Project, WorkItem } from "../dogy-api";
import { BOARD_COLUMNS, columnOf } from "./board-columns";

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
