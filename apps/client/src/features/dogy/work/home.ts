// Início: what the person does now, over all of their spaces.
import dayjs from "dayjs";
import type { Meeting, Project, SpacePerson, WorkItem } from "../dogy-api";
import { nameKey } from "./people";
import { PRIORITY_RANK } from "./work-filters";

/** Work in progress with no change for this many days is "parada". */
export const STALLED_DAYS = 7;
const WEEK_DAYS = 7;

export type HomeScope = "minhas" | "todas";
export type NeedKind = "atrasada" | "hoje" | "parada";

export interface Need {
  kind: NeedKind;
  label: string;
}

const dayOf = (moment: string) => dayjs(moment).format("YYYY-MM-DD");
const daysBetween = (from: string, to: string) =>
  dayjs(to).startOf("day").diff(dayjs(from).startOf("day"), "day");
const countDays = (days: number) => (days === 1 ? "1 dia" : `${days} dias`);

const isOpen = (item: WorkItem) => item.status !== "feito";
export const isUnassigned = (item: WorkItem) => !nameKey(item.assigneeName);
/** The person in charge is free text, so the name decides. */
export const isAssignedTo = (item: WorkItem, name: string) =>
  !isUnassigned(item) && nameKey(item.assigneeName) === nameKey(name);

/** Why a task needs someone today. Null when it can wait. */
export function needOf(item: WorkItem, today: string): Need | null {
  if (!isOpen(item)) return null;
  if (item.dueDate && item.dueDate < today) {
    const days = countDays(daysBetween(item.dueDate, today));
    return { kind: "atrasada", label: `Atrasada há ${days}` };
  }
  if (item.dueDate === today) return { kind: "hoje", label: "Vence hoje" };
  if (item.status === "a_fazer") {
    if (!item.plannedDate || item.plannedDate > today) return null;
    const label =
      item.plannedDate === today
        ? "Planejada para hoje"
        : `Planejada para ${dayjs(item.plannedDate).format("DD/MM")}`;
    return { kind: "hoje", label };
  }
  const still = item.updatedAt ? daysBetween(item.updatedAt, today) : 0;
  return still >= STALLED_DAYS
    ? { kind: "parada", label: `Parada há ${countDays(still)}` }
    : null;
}

const KIND_RANK: Record<NeedKind, number> = { atrasada: 0, hoje: 1, parada: 2 };

const compareWork = (today: string) => (a: WorkItem, b: WorkItem) => {
  const rank = (item: WorkItem) => KIND_RANK[needOf(item, today)?.kind] ?? 3;
  return (
    rank(a) - rank(b) ||
    PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority] ||
    (a.dueDate ?? "9").localeCompare(b.dueDate ?? "9") ||
    a.number - b.number
  );
};

export interface WeekDay {
  date: string;
  meetings: Meeting[];
  items: WorkItem[];
}

export interface HomeProject {
  project: Project;
  late: number;
  stalled: number;
  nextDue: string | null;
  isDone: boolean;
}

interface HomeInput {
  items: WorkItem[];
  meetings: Meeting[];
  projects: Project[];
  /** Where the person can change things. */
  editable: Set<string>;
  /** Who has access to each space. Not there yet: nobody counts as from outside. */
  people?: SpacePerson[];
  scope: HomeScope;
  userName: string;
  today: string;
}

export function summarizeHome({
  items,
  meetings,
  projects,
  editable,
  people,
  scope,
  userName,
  today,
}: HomeInput) {
  const open = items.filter(isOpen).sort(compareWork(today));
  // Someone has to take these, so they show in both scopes, in their own list.
  const unassigned = open.filter(
    (item) => isUnassigned(item) && editable.has(item.spaceId),
  );
  const waiting = new Set(unassigned);
  const inScope = open.filter(
    (item) => scope === "todas" || isAssignedTo(item, userName),
  );
  const needs = inScope.filter(
    (item) => !waiting.has(item) && needOf(item, today),
  );
  /** With "Minhas" clear, the work of other people that still needs a look. */
  const others =
    scope === "todas"
      ? []
      : open.filter(
          (item) =>
            !waiting.has(item) &&
            !isAssignedTo(item, userName) &&
            needOf(item, today),
        );
  const personIn = (spaceId: string, name: string) => `${spaceId} ${nameKey(name)}`;
  const members = new Set(
    people?.map(({ spaceId, name }) => personIn(spaceId, name)),
  );
  /** No user finds these in "Minhas": the name is of nobody in the space. */
  const outsideNeed = others.filter(
    (item) =>
      !!people &&
      !isUnassigned(item) &&
      !members.has(personIn(item.spaceId, item.assigneeName)),
  ).length;

  /** Work of the person that no other list of the page shows. */
  const weekEnd = dayjs(today).add(WEEK_DAYS - 1, "day").format("YYYY-MM-DD");
  const later = open.filter(
    (item) =>
      isAssignedTo(item, userName) &&
      !needOf(item, today) &&
      (!item.dueDate || item.dueDate > weekEnd),
  );

  const dated = open
    .filter(
      (item) =>
        item.dueDate >= today &&
        (scope === "todas" || isUnassigned(item) || isAssignedTo(item, userName)),
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  const week: WeekDay[] = Array.from({ length: WEEK_DAYS }, (_, index) => {
    const date = dayjs(today).add(index, "day").format("YYYY-MM-DD");
    return {
      date,
      meetings: meetings
        .filter(({ startsAt }) => dayOf(startsAt) === date)
        .sort((a, b) => Date.parse(a.startsAt) - Date.parse(b.startsAt)),
      items: dated.filter(({ dueDate }) => dueDate === date),
    };
  }).filter((day) => day.meetings.length + day.items.length > 0);

  const work = new Map<string, WorkItem[]>();
  for (const item of open) {
    if (!item.projectId) continue;
    work.set(item.projectId, [...(work.get(item.projectId) ?? []), item]);
  }
  const homeProjects = projects
    .map((project): HomeProject => {
      const own = work.get(project.id) ?? [];
      const kinds = own.map((item) => needOf(item, today)?.kind);
      return {
        project,
        late: kinds.filter((kind) => kind === "atrasada").length,
        stalled: kinds.filter((kind) => kind === "parada").length,
        nextDue:
          own
            .map(({ dueDate }) => dueDate)
            .filter((date) => date >= today)
            .sort()[0] ?? null,
        isDone: project.total > 0 && project.done === project.total,
      };
    })
    .sort(
      (a, b) =>
        Number(a.isDone) - Number(b.isDone) ||
        b.late - a.late ||
        b.stalled - a.stalled ||
        (a.nextDue ?? "9").localeCompare(b.nextDue ?? "9") ||
        a.project.name.localeCompare(b.project.name, "pt-BR"),
    );

  return {
    needs,
    unassigned,
    othersNeed: others.length - outsideNeed,
    outsideNeed,
    later,
    openCount: inScope.length,
    /** Summaries that the program wrote and only this person can accept. */
    reviews: meetings.filter(
      ({ suggestedTasks, spaceId }) =>
        typeof suggestedTasks === "number" && editable.has(spaceId),
    ),
    week,
    nextDue: dated[0] ?? null,
    projects: homeProjects,
  };
}
