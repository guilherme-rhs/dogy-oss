import { describe, expect, it } from "vitest";
import type { Project, WorkItem } from "../dogy-api";
import { cumulativeSeries, matchesOverviewMetric, summarizeOverview } from "./overview";

const item = (fields: Partial<WorkItem>): WorkItem => ({
  id: "task", number: 1, title: "Trabalho", description: null, position: 0,
  spaceId: "space", spaceSlug: "space", spaceName: "Espaço", isExample: false,
  status: "a_fazer", priority: "media", type: "tarefa", dueDate: null,
  assigneeName: "Ana", plannedDate: null, projectId: "p", featureId: null,
  ...fields,
});
const projects = [{ id: "p", name: "Produto" }] as Project[];
const since = Date.parse("2026-12-01");
const today = "2026-12-22";

describe("Visão geral", () => {
  it("applies the same date rules to indicators and Gestão", () => {
    const written = item({ createdAt: "2026-12-01T01:00:00Z", updatedAt: "2026-12-02T01:00:00Z", dueDate: "2026-12-29" });
    expect(matchesOverviewMetric(written, "updated", since, today)).toBe(true);
    expect(matchesOverviewMetric(written, "upcoming", since, today)).toBe(true);
    expect(matchesOverviewMetric({ ...written, status: "feito" }, "upcoming", since, today)).toBe(false);
    expect(cumulativeSeries([written], "createdAt", since, 3)).toEqual([1, 1, 1]);
  });
  it("counts current columns and overdue cards with the project filter", () => {
    const result = summarizeOverview([
      item({ dueDate: "2026-12-21" }),
      item({ plannedDate: today, dueDate: today }),
      item({ status: "feito", dueDate: "2026-12-01" }),
      item({ status: "fazendo", projectId: "other" }),
    ], projects, [], "p", since, today);
    expect(result.totals.map(({ count }) => count)).toEqual([1, 1, 0, 0, 1]);
    expect(result.late).toBe(1);
    expect(result.projects).toEqual([{ name: "Produto", count: 2 }]);
  });

  it("counts only recorded completions in the period and includes activity-only people", () => {
    const result = summarizeOverview([
      item({ status: "feito", completedAt: "2026-12-01T00:00:00Z" }),
      item({ status: "feito", completedAt: "2026-11-30T23:59:59Z" }),
      item({ status: "feito" }),
      item({ status: "fazendo", assigneeName: null, projectId: null }),
    ], projects, [{ name: "ana", count: 2 }, { name: "Bia", count: 1 }], "", since, today);
    expect(result.people).toEqual([
      { name: "Ana", open: 0, active: 0, done: 1, activity: 2, count: 1 },
      { name: "Sem responsável", open: 1, active: 1, done: 0, activity: 0, count: 1 },
      { name: "Bia", open: 0, active: 0, done: 0, activity: 1, count: 0 },
    ]);
  });
});
