import { describe, expect, it } from "vitest";
import type { Meeting, Project, SpacePerson, WorkItem } from "../dogy-api";
import { HomeScope, needOf, summarizeHome } from "./home";

const today = "2026-12-22";
let number = 0;
const item = (fields: Partial<WorkItem>): WorkItem => ({
  id: `task-${++number}`, number, title: "Trabalho", description: null, position: 0,
  spaceId: "space", spaceSlug: "space", spaceName: "Espaço", isExample: false,
  status: "a_fazer", priority: "media", type: "tarefa", dueDate: null,
  assigneeName: "Ana", plannedDate: null, startDate: null, projectId: null, featureId: null,
  updatedAt: "2026-12-21T12:00:00",
  ...fields,
});
const meeting = (fields: Partial<Meeting>) =>
  ({ id: "m", spaceId: "space", startsAt: "2026-12-23T10:00:00", suggestedTasks: null, ...fields }) as Meeting;
const project = (fields: Partial<Project>) =>
  ({ id: "p", name: "Produto", spaceId: "space", total: 4, done: 1, percent: 25, ...fields }) as Project;
const summarize = (
  items: WorkItem[],
  rest: { scope?: HomeScope; meetings?: Meeting[]; projects?: Project[]; userName?: string; people?: SpacePerson[] } = {},
) =>
  summarizeHome({
    items, meetings: [], projects: [], editable: new Set(["space"]),
    scope: "minhas", userName: "Ana", today, ...rest,
  });

describe("Início", () => {
  it("says why a task needs someone today", () => {
    expect(needOf(item({ dueDate: "2026-12-21" }), today)?.label).toBe("Atrasada há 1 dia");
    expect(needOf(item({ dueDate: today }), today)?.label).toBe("Vence hoje");
    expect(needOf(item({ plannedDate: today }), today)?.label).toBe("Planejada para hoje");
    expect(needOf(item({ plannedDate: "2026-12-20" }), today)?.label).toBe("Planejada para 20/12");
    expect(needOf(item({ status: "fazendo", updatedAt: "2026-12-15T23:00:00" }), today)?.label).toBe("Parada há 7 dias");
  });

  it("leaves out what can wait", () => {
    expect(needOf(item({}), today)).toBeNull();
    expect(needOf(item({ dueDate: "2026-12-23" }), today)).toBeNull();
    expect(needOf(item({ status: "fazendo", updatedAt: "2026-12-16T00:00:00" }), today)).toBeNull();
    expect(needOf(item({ updatedAt: "2026-01-01T00:00:00" }), today)).toBeNull();
    expect(needOf(item({ status: "feito", dueDate: "2026-12-01" }), today)).toBeNull();
  });

  it("splits the work of the person, of nobody and of the others", () => {
    const mine = item({ assigneeName: " ana ", dueDate: "2026-12-20" });
    const free = item({ assigneeName: " " });
    const other = item({ assigneeName: "Bia", dueDate: "2026-12-20" });
    const own = summarize([mine, free, other]);
    expect(own.needs).toEqual([mine]);
    expect(own.unassigned).toEqual([free]);
    expect(own.othersNeed).toBe(1);
    const all = summarize([mine, free, other], { scope: "todas" });
    expect(all.needs).toEqual([mine, other]);
    expect(all.othersNeed).toBe(0);
  });

  it("tells the tasks of who is not a user apart, and never guesses by the first name", () => {
    const people = [
      { spaceId: "space", name: "Ana Souza" },
      { spaceId: "space", name: "Bia" },
      { spaceId: "outro", name: "Fernanda" },
    ];
    const tasks = [
      item({ assigneeName: "Ana", dueDate: "2026-12-20" }),
      item({ assigneeName: "Fernanda", dueDate: "2026-12-20" }),
      item({ assigneeName: " BIA ", dueDate: "2026-12-20" }),
      item({ assigneeName: "Agência" }),
    ];
    const own = summarize(tasks, { userName: "Ana Souza", people });
    expect(own.needs).toEqual([]);
    expect([own.outsideNeed, own.othersNeed]).toEqual([2, 1]);
    // While the names load, nobody is called an outsider.
    const early = summarize(tasks, { userName: "Ana Souza" });
    expect([early.outsideNeed, early.othersNeed]).toEqual([0, 3]);
    expect(summarize(tasks, { userName: "Ana Souza", people, scope: "todas" }).outsideNeed).toBe(0);
  });

  it("keeps each open task of the person in some list", () => {
    const undated = item({});
    const planned = item({ plannedDate: "2026-12-30" });
    const week = item({ dueDate: "2026-12-28" });
    const far = item({ dueDate: "2026-12-29" });
    const late = item({ dueDate: "2026-12-20" });
    const tasks = [undated, planned, week, far, late, item({ status: "feito" }), item({ assigneeName: "Bia" })];
    for (const scope of ["minhas", "todas"] as const) {
      expect(summarize(tasks, { scope }).later).toEqual([far, undated, planned]);
    }
    expect(summarize(tasks).openCount).toBe(5);
    expect(summarize([item({ assigneeName: "Bia" })]).openCount).toBe(0);
  });

  it("does not offer a free task where the person can only read", () => {
    const free = item({ assigneeName: null, spaceId: "leitura", dueDate: "2026-12-20" });
    expect(summarize([free]).unassigned).toEqual([]);
    expect(summarize([free]).othersNeed).toBe(1);
    expect(summarize([free], { scope: "todas" }).needs).toEqual([free]);
  });

  it("puts late work first, then today, then stalled", () => {
    const stalled = item({ status: "revisao", updatedAt: "2026-12-01T00:00:00", priority: "alta" });
    const now = item({ dueDate: today });
    const late = item({ dueDate: "2026-12-21", priority: "baixa" });
    expect(summarize([stalled, now, late]).needs).toEqual([late, now, stalled]);
  });

  it("shows seven days from today, only the days with something", () => {
    const last = item({ dueDate: "2026-12-28" });
    const after = item({ dueDate: "2026-12-29" });
    const { week, nextDue } = summarize([after, last], {
      meetings: [meeting({}), meeting({ startsAt: "2026-12-21T10:00:00" })],
    });
    expect(week.map(({ date }) => date)).toEqual(["2026-12-23", "2026-12-28"]);
    expect(week[1].items).toEqual([last]);
    expect(nextDue).toBe(last);
  });

  it("keeps an empty draft to review, and hides the drafts without access", () => {
    const { reviews } = summarize([], {
      meetings: [
        meeting({ id: "a", suggestedTasks: 0 }),
        meeting({ id: "b", suggestedTasks: null }),
        meeting({ id: "c", suggestedTasks: 2, spaceId: "leitura" }),
      ],
    });
    expect(reviews.map(({ id }) => id)).toEqual(["a"]);
  });

  it("puts projects with problems first and finished ones last", () => {
    const { projects } = summarize(
      [
        item({ projectId: "tarde", dueDate: "2026-12-01", assigneeName: "Bia" }),
        item({ projectId: "logo", dueDate: "2026-12-24" }),
      ],
      {
        projects: [
          project({ id: "pronto", total: 2, done: 2 }),
          project({ id: "vazio", total: 0, done: 0 }),
          project({ id: "logo" }),
          project({ id: "tarde" }),
        ],
      },
    );
    expect(projects.map(({ project: { id } }) => id)).toEqual(["tarde", "logo", "vazio", "pronto"]);
    expect(projects[0].late).toBe(1);
    expect(projects[1].nextDue).toBe("2026-12-24");
    expect(projects[2].isDone).toBe(false);
  });
});
