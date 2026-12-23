import { useState } from "react";
import {
  ActionIcon,
  Button,
  Group,
  Stack,
  Text,
  UnstyledButton,
} from "@mantine/core";
import { IconChevronLeft, IconChevronRight } from "@tabler/icons-react";
import dayjs from "dayjs";
import type { WorkItem } from "../dogy-api";
import { formatDay, isLate } from "../dogy-labels";
import { columnLabel } from "../work/board-columns";
import { ganttDates, ganttPlacement } from "../work/gantt";
import classes from "./work-gantt.module.css";

interface WorkGanttProps {
  items: WorkItem[];
  onOpen: (item: WorkItem) => void;
}

export function WorkGantt({ items, onOpen }: WorkGanttProps) {
  const currentMonth = dayjs().format("YYYY-MM");
  const [month, setMonth] = useState(currentMonth);
  const start = dayjs(month + "-01");
  const days = start.daysInMonth();
  const today = month === currentMonth ? dayjs().date() : null;
  const monthLabel = new Intl.DateTimeFormat("pt-BR", {
    month: "long",
    year: "numeric",
  }).format(start.toDate());
  const dated = items
    .flatMap((item) => {
      const dates = ganttDates(item);
      return dates ? [{ item, dates }] : [];
    })
    .sort((a, b) => a.dates.first.localeCompare(b.dates.first));
  const rows = dated.flatMap(({ item, dates }) => {
    const placement = ganttPlacement(dates, month);
    return placement ? [{ item, placement }] : [];
  });
  const undated = items.filter((item) => !ganttDates(item));
  const nextWithItems = dated
    .find(({ dates }) => dates.first.slice(0, 7) > month)
    ?.dates.first.slice(0, 7);
  const previousWithItems = dated
    .map(({ dates }) => dates.last.slice(0, 7))
    .filter((end) => end < month)
    .sort()
    .at(-1);
  const changeMonth = (offset: number) =>
    setMonth(start.add(offset, "month").format("YYYY-MM"));
  const grid = { gridTemplateColumns: `repeat(${days}, minmax(23px, 1fr))` };

  if (!items.length)
    return <Text c="dimmed">Nenhum item para mostrar no Gantt.</Text>;

  return (
    <Stack gap="sm">
      <Group justify="space-between">
        <Group gap="xs">
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Mês anterior"
            onClick={() => changeMonth(-1)}
          >
            <IconChevronLeft size={17} />
          </ActionIcon>
          <Text w={155} ta="center" fw={600} aria-live="polite">
            {monthLabel}
          </Text>
          <ActionIcon
            variant="default"
            size="lg"
            aria-label="Próximo mês"
            onClick={() => changeMonth(1)}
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
        <Text size="xs" c="dimmed">
          Barra: data planejada até o prazo. Losango: data única.
        </Text>
      </Group>

      {rows.length > 0 ? (
        <div
          className={classes.scroll}
          tabIndex={0}
          role="region"
          aria-label={`Cronograma de ${monthLabel}`}
        >
          <table className={classes.table}>
            <thead>
              <tr>
                <th scope="col" className={classes.item}>
                  Trabalho
                </th>
                <th scope="col" aria-label={monthLabel}>
                  <div className={classes.days} style={grid} aria-hidden="true">
                    {Array.from({ length: days }, (_, index) => (
                      <span
                        key={index}
                        data-today={today === index + 1 || undefined}
                      >
                        {index + 1}
                      </span>
                    ))}
                  </div>
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map(({ item, placement }) => {
                const details = [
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
                        {today && (
                          <span
                            className={classes.today}
                            style={{ gridColumn: today }}
                            aria-hidden="true"
                          />
                        )}
                        <UnstyledButton
                          className={classes.bar}
                          data-milestone={placement.milestone || undefined}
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
            ? "Nenhum trabalho agendado neste mês."
            : "Nenhum trabalho tem data planejada ou prazo."}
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
          <summary>Sem data planejada ou prazo ({undated.length})</summary>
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
