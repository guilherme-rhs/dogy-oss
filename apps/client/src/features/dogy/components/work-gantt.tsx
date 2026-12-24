import { useEffect, useRef, useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  SegmentedControl,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import dayjs from "dayjs";
import type { WorkItem } from "../dogy-api";
import { formatDay, isLate } from "../dogy-labels";
import { columnLabel } from "../work/board-columns";
import {
  dayColumn,
  GANTT_PERIODS,
  ganttDates,
  ganttPlacement,
  ganttRange,
} from "../work/gantt";
import classes from "./work-gantt.module.css";

interface WorkGanttProps {
  items: WorkItem[];
  onOpen: (item: WorkItem) => void;
}

/** The narrowest day, in pixels, for each period. */
const DAY_WIDTH: Record<number, number> = { 1: 23, 2: 20, 3: 8, 6: 4 };

const monthName = (date: string, month: "long" | "short", year = true) =>
  new Intl.DateTimeFormat("pt-BR", {
    month,
    year: year ? "numeric" : undefined,
  }).format(dayjs(date).toDate());

export function WorkGantt({ items, onOpen }: WorkGanttProps) {
  const today = dayjs().format("YYYY-MM-DD");
  const currentMonth = today.slice(0, 7);
  const [month, setMonth] = useState(currentMonth);
  const [savedPeriod, setPeriod] = useLocalStorage({
    key: "dogyGanttMeses",
    defaultValue: 1,
    getInitialValueInEffect: false,
  });
  const period = GANTT_PERIODS.includes(savedPeriod) ? savedPeriod : 1;
  const range = ganttRange(month, period);
  const todayColumn = dayColumn(range, today);
  const isOneYear = range.firstDay.slice(0, 4) === range.lastDay.slice(0, 4);
  const rangeLabel =
    period === 1
      ? monthName(range.firstDay, "long")
      : `${monthName(range.firstDay, "short", !isOneYear)} a ${monthName(range.lastDay, "short")}`;
  const dated = items
    .flatMap((item) => {
      const dates = ganttDates(item);
      return dates ? [{ item, dates }] : [];
    })
    .sort((a, b) => a.dates.first.localeCompare(b.dates.first));
  const rows = dated.flatMap(({ item, dates }) => {
    const placement = ganttPlacement(dates, range);
    return placement ? [{ item, placement }] : [];
  });
  const undated = items.filter((item) => !ganttDates(item));
  const nextWithItems = dated
    .find(({ dates }) => dates.first > range.lastDay)
    ?.dates.first.slice(0, 7);
  const previousWithItems = dated
    .map(({ dates }) => dates.last)
    .filter((end) => end < range.firstDay)
    .sort()
    .at(-1)
    ?.slice(0, 7);
  const movePeriod = (direction: number) =>
    setMonth(
      dayjs(range.firstDay)
        .add(direction * period, "month")
        .format("YYYY-MM"),
    );
  const grid = {
    gridTemplateColumns: `repeat(${range.days}, minmax(${DAY_WIDTH[period]}px, 1fr))`,
  };

  // When the days do not fit, start with today in view, or at the first day.
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasRows = rows.length > 0;
  useEffect(() => {
    const scroll = scrollRef.current;
    const track = scroll?.querySelector("thead th:last-child");
    if (!scroll || !track) return;
    const room = scroll.clientWidth - (scroll.scrollWidth - track.clientWidth);
    const day = track.clientWidth / range.days;
    scroll.scrollLeft = todayColumn ? todayColumn * day - room / 2 : 0;
  }, [month, period, hasRows, range.days, todayColumn]);

  if (!items.length)
    return <Text c="dimmed">Nenhum item para mostrar no Gantt.</Text>;

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Group gap="xs">
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Período anterior"
            onClick={() => movePeriod(-1)}
          >
            <IconChevronLeft size={17} />
          </ActionIcon>
          <Text
            className={classes.range}
            ta="center"
            fw={600}
            aria-live="polite"
          >
            {rangeLabel}
          </Text>
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Próximo período"
            onClick={() => movePeriod(1)}
          >
            <IconChevronRight size={17} />
          </ActionIcon>
          <Button
            variant="default"
            size="xs"
            onClick={() => setMonth(currentMonth)}
          >
            Hoje
          </Button>
        </Group>
        <SegmentedControl
          size="xs"
          className={classes.periods}
          aria-label="Período do Gantt"
          value={String(period)}
          onChange={(value) => setPeriod(Number(value))}
          data={GANTT_PERIODS.map((count) => ({
            value: String(count),
            label: count === 1 ? "1 mês" : `${count} meses`,
          }))}
        />
      </Group>
      <Text size="xs" c="dimmed">
        Barra: do início planejado até o prazo. Sem início, começa na data
        planejada. Losango: data única.
      </Text>

      {hasRows ? (
        <div
          ref={scrollRef}
          className={classes.scroll}
          tabIndex={0}
          role="region"
          aria-label={`Cronograma de ${rangeLabel}`}
        >
          <table className={classes.table}>
            <thead>
              <tr>
                <th scope="col" className={classes.item}>
                  Trabalho
                </th>
                <th scope="col" aria-label={rangeLabel}>
                  <div className={classes.days} style={grid} aria-hidden="true">
                    {range.months.map(({ start, size, date }) => (
                      <span
                        key={date}
                        className={classes.month}
                        style={{ gridColumn: `${start} / span ${size}` }}
                      >
                        <span>{monthName(date, "short")}</span>
                      </span>
                    ))}
                    {range.ticks.map(({ start, size, date }) => (
                      <span
                        key={date}
                        className={classes.tick}
                        style={{ gridColumn: `${start} / span ${size}` }}
                        data-today={
                          (todayColumn !== null &&
                            todayColumn >= start &&
                            todayColumn < start + size) ||
                          undefined
                        }
                      >
                        {/* A week cut by the period has no room for a number. */}
                        {(!range.byWeek || size > 3) && Number(date.slice(8))}
                      </span>
                    ))}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, placement }) => {
                const details = [
                  item.startDate && `Início em ${formatDay(item.startDate)}`,
                  item.plannedDate &&
                    `Planejado em ${formatDay(item.plannedDate)}`,
                  item.dueDate && `Prazo em ${formatDay(item.dueDate)}`,
                  isLate(item) && "Atrasado",
                ]
                  .filter(Boolean)
                  .join(" · ");
                return (
                  <tr key={item.id}>
                    <th scope="row" className={classes.item}>
                      <UnstyledButton
                        className={classes.itemButton}
                        onClick={() => onOpen(item)}
                      >
                        <Text size="sm" fw={600} truncate>
                          {item.title}
                        </Text>
                        <Text size="xs" c="dimmed" truncate>
                          {[columnLabel(item), item.assigneeName]
                            .filter(Boolean)
                            .join(" · ")}
                        </Text>
                      </UnstyledButton>
                    </th>
                    <td>
                      <div className={classes.track} style={grid}>
                        {range.months.slice(1).map(({ start }) => (
                          <span
                            key={start}
                            className={classes.monthLine}
                            style={{ gridColumn: start }}
                            aria-hidden="true"
                          />
                        ))}
                        {todayColumn && (
                          <span
                            className={classes.today}
                            style={{ gridColumn: todayColumn }}
                            aria-hidden="true"
                          />
                        )}
                        <UnstyledButton
                          className={classes.bar}
                          data-milestone={placement.milestone || undefined}
                          data-before={placement.before || undefined}
                          data-after={placement.after || undefined}
                          title={details}
                          aria-label={`${item.title} · ${details}`}
                          style={{
                            gridColumn: `${placement.start} / ${placement.end + 1}`,
                          }}
                          onClick={() => onOpen(item)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <Text size="sm" c="dimmed">
          {dated.length
            ? "Nenhum trabalho agendado neste período."
            : "Nenhum trabalho tem data."}
        </Text>
      )}

      <Group gap="xs">
        {previousWithItems && (
          <Button
            size="xs"
            variant="default"
            onClick={() => setMonth(previousWithItems)}
          >
            Ver trabalhos anteriores
          </Button>
        )}
        {nextWithItems && (
          <Button
            size="xs"
            variant="default"
            onClick={() => setMonth(nextWithItems)}
          >
            Ver próximos trabalhos
          </Button>
        )}
      </Group>

      {undated.length > 0 && (
        <details className={classes.undated}>
          <summary>Sem datas ({undated.length})</summary>
          {undated.map((item) => (
            <Button
              key={item.id}
              variant="subtle"
              color="gray"
              onClick={() => onOpen(item)}
            >
              {item.title}
            </Button>
          ))}
        </details>
      )}
    </Stack>
  );
}
