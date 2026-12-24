import dayjs from "dayjs";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Project, WorkItem } from "../dogy-api";
import { cumulativeSeries, matchesOverviewMetric, periodStart, summarizeOverview } from "./overview";

const item = (fields: Partial<WorkItem>): WorkItem => ({
  id: "task", number: 1, title: "Trabalho", description: null, position: 0,
  spaceId: "space", spaceSlug: "space", spaceName: "Espaço", isExample: false,
  status: "a_fazer", priority: "media", type: "tarefa", dueDate: null,
  assigneeName: "Ana", plannedDate: null, startDate: null, projectId: "p", featureId: null,
  ...fields,
});
const projects = [{ id: "p", name: "Produto" }] as Project[];
const since = Date.parse("2026-12-01T00:00:00Z");
const today = "2026-12-22";

describe("Visão geral", () => {
  it("applies the same date rules to indicators and Gestão", () => {
    const written = item({ createdAt: "2026-12-01T01:00:00Z", updatedAt: "2026-12-02T01:00:00Z", dueDate: "2026-12-29" });
    expect(matchesOverviewMetric(written, "updated", since, today)).toBe(true);
    expect(matchesOverviewMetric(written, "upcoming", since, today)).toBe(true);
    expect(matchesOverviewMetric({ ...written, status: "feito" }, "upcoming", since, today)).toBe(false);
    const first = dayjs(written.createdAt).startOf("day").valueOf();
    expect(cumulativeSeries([written], "createdAt", first, 3)).toEqual([1, 1, 1]);
  });

  describe("the last point is today, where the person is", () => {
    afterEach(() => vi.useRealTimers());
    const at = (text: string) => new Date(text).toISOString();

    it.each(["2026-12-23T00:00:30", "2026-12-23T12:00:00", "2026-12-23T23:59:30"])("at %s", (now) => {
      vi.useFakeTimers({ now: new Date(now) });
      const start = periodStart(7);
      expect(dayjs(start).format("YYYY-MM-DD HH:mm")).toBe("2026-12-17 00:00");
      expect(dayjs(start).add(6, "day").format("DD/MM")).toBe("23/12");
      const created = [
        "2026-12-23T00:00:00", // today, by one second
        "2026-12-22T23:59:59", // yesterday, by one second
        "2026-12-17T00:00:00", // the first day
        "2026-12-16T23:59:59", // before the period
      ].map((moment) => item({ createdAt: at(moment) }));
      expect(cumulativeSeries(created, "createdAt", start, 7)).toEqual([1, 1, 1, 1, 1, 2, 3]);
      // The card at the top and the chart count the same tasks.
      expect(created.filter((one) => matchesOverviewMetric(one, "created", start, "2026-12-23"))).toHaveLength(3);
      // The period before ends right where this one starts.
      expect(cumulativeSeries(created, "createdAt", dayjs(start).subtract(7, "day").valueOf(), 7)).toEqual([0, 0, 0, 0, 0, 0, 1]);
    });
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
