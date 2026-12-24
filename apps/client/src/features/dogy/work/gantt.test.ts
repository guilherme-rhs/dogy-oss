import { describe, expect, it } from "vitest";
import { dayColumn, ganttDates, ganttPlacement, ganttRange } from "./gantt";

const dates = (
  startDate: string | null,
  dueDate: string | null,
  plannedDate: string | null = null,
) => ganttDates({ startDate, plannedDate, dueDate });
const place = (value: ReturnType<typeof dates>, month: string, count = 1) =>
  ganttPlacement(value!, ganttRange(month, count));

describe("Gantt dates", () => {
  it("keeps items with no dates outside the timeline", () => {
    expect(dates(null, null)).toBeNull();
  });

  it("goes from the planned start to the deadline", () => {
    expect(dates("2026-12-10", "2027-02-03", "2026-12-20")).toEqual({
      first: "2026-12-10",
      last: "2027-02-03",
    });
  });

  it("shows one day with only a start, only a deadline, or both on one day", () => {
    const day = { first: "2028-02-29", last: "2028-02-29" };
    expect(dates("2028-02-29", null)).toEqual(day);
    expect(dates(null, "2028-02-29")).toEqual(day);
    expect(dates("2028-02-29", "2028-02-29")).toEqual(day);
    expect(place(day, "2028-02")).toMatchObject({
      start: 29,
      end: 29,
      milestone: true,
    });
    expect(place(day, "2028-03")).toBeNull();
  });

  it("with no start, begins at the planned date", () => {
    expect(dates(null, "2028-03-05", "2028-01-30")).toEqual({
      first: "2028-01-30",
      last: "2028-03-05",
    });
  });

  it("shows a reversed range as a deadline milestone", () => {
    expect(dates(null, "2028-03-02", "2028-03-03")).toEqual({
      first: "2028-03-02",
      last: "2028-03-02",
    });
  });
});

describe("Gantt range", () => {
  it("counts the days of each period, across years and leap years", () => {
    expect([1, 2, 3, 6].map((n) => ganttRange("2026-12", n).days)).toEqual([
      31, 62, 90, 182,
    ]);
    expect(ganttRange("2027-02", 1).days).toBe(28);
    expect(ganttRange("2028-02", 1).days).toBe(29);
    expect(ganttRange("2026-12", 3).lastDay).toBe("2027-02-28");
  });

  it("places the months one after the other", () => {
    expect(
      ganttRange("2026-12", 3).months.map(({ start, size }) => [start, size]),
    ).toEqual([
      [1, 31],
      [32, 31],
      [63, 28],
    ]);
  });

  it("counts days up to 2 months, and weeks from Monday after that", () => {
    expect(ganttRange("2026-12", 2).ticks).toHaveLength(62);
    const { ticks, days } = ganttRange("2026-12", 3);
    expect(ticks.slice(0, 2).map(({ date }) => date)).toEqual([
      "2026-12-01",
      "2026-12-07",
    ]);
    expect(ticks.reduce((sum, { size }) => sum + size, 0)).toBe(days);
  });

  it("finds the column of a day in another year", () => {
    const range = ganttRange("2026-12", 3);
    expect(dayColumn(range, "2027-01-01")).toBe(32);
    expect(dayColumn(range, "2027-03-01")).toBeNull();
  });

  it("clips a task that is longer than the whole period", () => {
    const long = dates("2026-11-15", "2027-08-10");
    for (const count of [1, 2, 3, 6]) {
      expect(place(long, "2026-12", count)).toEqual({
        start: 1,
        end: ganttRange("2026-12", count).days,
        milestone: false,
        before: true,
        after: true,
      });
    }
  });

  it("draws a task from December to February inside 3 months", () => {
    expect(place(dates("2026-12-20", "2027-02-05"), "2026-12", 3)).toEqual({
      start: 20,
      end: 67,
      milestone: false,
      before: false,
      after: false,
    });
  });
});
