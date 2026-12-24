import dayjs from "dayjs";
import type { WorkItem } from "../dogy-api";

type Dates = Pick<WorkItem, "startDate" | "plannedDate" | "dueDate">;

/** How many months the timeline can show at once. */
export const GANTT_PERIODS = [1, 2, 3, 6];

const ISO = "YYYY-MM-DD";

export function ganttDates({ startDate, plannedDate, dueDate }: Dates) {
  if (startDate) return { first: startDate, last: dueDate ?? startDate };
  const first = plannedDate ?? dueDate;
  const last = dueDate ?? plannedDate;
  if (!first || !last) return null;

  // Older items can have a deadline before their planned date. Show the
  // deadline as a milestone instead of drawing a backwards interval.
  return first > last ? { first: last, last } : { first, last };
}

interface Span {
  /** The first day of the span, counted from 1, and how many days it has. */
  start: number;
  size: number;
  date: string;
}

/**
 * The days from the first of a month on, one grid column each. From 3 months
 * on a day is too narrow for its number, so the header counts weeks.
 */
export function ganttRange(month: string, count: number) {
  const first = dayjs(month + "-01");
  const spans = (dates: dayjs.Dayjs[]): Span[] =>
    dates.map((date, index) => {
      const next = dates[index + 1] ?? first.add(count, "month");
      return {
        start: date.diff(first, "day") + 1,
        size: next.diff(date, "day"),
        date: date.format(ISO),
      };
    });
  const months = Array.from({ length: count }, (_, i) => first.add(i, "month"));
  const days = first.add(count, "month").diff(first, "day");
  const byWeek = count > 2;
  const ticks = Array.from({ length: days }, (_, i) => first.add(i, "day"))
    // Weeks start on Monday. The first can be cut by the start of the month.
    .filter((date, i) => !byWeek || i === 0 || date.day() === 1);
  return {
    firstDay: first.format(ISO),
    lastDay: first.add(days - 1, "day").format(ISO),
    days,
    byWeek,
    months: spans(months),
    ticks: spans(ticks),
  };
}

export type GanttRange = ReturnType<typeof ganttRange>;

/** The column of a day, or null when it is outside the range. */
export const dayColumn = ({ firstDay, lastDay }: GanttRange, date: string) =>
  date < firstDay || date > lastDay
    ? null
    : dayjs(date).diff(firstDay, "day") + 1;

export function ganttPlacement(
  { first, last }: NonNullable<ReturnType<typeof ganttDates>>,
  range: GanttRange,
) {
  if (last < range.firstDay || first > range.lastDay) return null;
  return {
    start: dayColumn(range, first) ?? 1,
    end: dayColumn(range, last) ?? range.days,
    milestone: first === last,
    /** The bar goes on outside the range, on that side. */
    before: first < range.firstDay,
    after: last > range.lastDay,
  };
}
