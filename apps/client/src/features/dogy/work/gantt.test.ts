import { describe, expect, it } from "vitest";
import { ganttDates, ganttPlacement } from "./gantt";

describe("Gantt", () => {
  it("keeps items with no dates outside the timeline", () => {
    expect(ganttDates({ plannedDate: null, dueDate: null })).toBeNull();
  });

  it("places a deadline without a planned date on one day", () => {
    const dates = ganttDates({ plannedDate: null, dueDate: "2028-02-29" })!;
    expect(ganttPlacement(dates, "2028-02")).toEqual({
      start: 29,
      end: 29,
      milestone: true,
    });
    expect(ganttPlacement(dates, "2028-03")).toBeNull();
  });

  it("clips a spanning task to the calendar month", () => {
    const dates = ganttDates({
      plannedDate: "2028-01-30",
      dueDate: "2028-03-05",
    })!;
    expect(ganttPlacement(dates, "2028-02")).toEqual({
      start: 1,
      end: 29,
      milestone: false,
    });
  });

  it("shows a reversed range as a deadline milestone", () => {
    expect(
      ganttDates({ plannedDate: "2028-03-03", dueDate: "2028-03-02" }),
    ).toEqual({
      first: "2028-03-02",
      last: "2028-03-02",
    });
  });
});
