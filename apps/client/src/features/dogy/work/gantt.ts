import dayjs from "dayjs";
import type { WorkItem } from "../dogy-api";

type Dates = Pick<WorkItem, "plannedDate" | "dueDate">;

export function ganttDates({ plannedDate, dueDate }: Dates) {
  const first = plannedDate ?? dueDate;
  const last = dueDate ?? plannedDate;
  if (!first || !last) return null;

  // Older items can have a deadline before their planned date. Show the
  // deadline as a milestone instead of drawing a backwards interval.
  return first > last ? { first: last, last } : { first, last };
}

export function ganttPlacement(
  dates: NonNullable<ReturnType<typeof ganttDates>>,
  month: string,
) {
  const start = dayjs(month + "-01");
  const firstDay = start.format("YYYY-MM-DD");
  const lastDay = start.endOf("month").format("YYYY-MM-DD");
  if (dates.last < firstDay || dates.first > lastDay) return null;

  return {
    start: dates.first < firstDay ? 1 : Number(dates.first.slice(8, 10)),
    end:
      dates.last > lastDay
        ? start.daysInMonth()
        : Number(dates.last.slice(8, 10)),
    milestone: dates.first === dates.last,
  };
}
