import { ActionIcon, Button, Menu, Text, Tooltip } from "@mantine/core";
import {
  IconCheck,
  IconChevronDown,
  IconCircle,
  IconCircleCheck,
} from "@tabler/icons-react";
import clsx from "clsx";
import { Link } from "react-router-dom";
import type { WorkItem } from "../dogy-api";
import { formatShortDay } from "../dogy-labels";
import { EntityIcon, ExampleBadge } from "../components/small-parts";
import {
  BOARD_COLUMNS,
  BoardColumnId,
  columnLabel,
  columnOf,
} from "../work/board-columns";
import { needOf } from "../work/home";
import { spaceModuleUrl } from "../space-modules";
import board from "../dogy.module.css";
import classes from "./home.module.css";

export const taskUrl = (item: WorkItem) =>
  `${spaceModuleUrl(item.spaceSlug, "gestao")}?item=${item.id}`;

interface Props {
  item: WorkItem;
  projectName?: string;
  today: string;
  canEdit: boolean;
  onMove: (item: WorkItem, column: BoardColumnId) => void;
  /** Set on tasks that nobody has. */
  onTake?: (item: WorkItem) => void;
  /** Set where the tasks of other people show too. */
  showPerson?: boolean;
}

export function TaskRow({
  item,
  projectName,
  today,
  canEdit,
  onMove,
  onTake,
  showPerson,
}: Props) {
  const need = needOf(item, today);
  const current = columnOf(item);
  const reason =
    need?.label ??
    (item.dueDate
      ? `Prazo ${formatShortDay(item.dueDate)}`
      : item.status === "a_fazer" && item.plannedDate
        ? `Planejada para ${formatShortDay(item.plannedDate)}`
        : "");
  const canTake = !!onTake && canEdit;
  return (
    <li className={clsx(classes.row, classes.task, canTake && classes.free)}>
      {canEdit ? (
        <Tooltip label="Concluir" openDelay={300}>
          <ActionIcon
            className={classes.done}
            variant="subtle"
            color="gray"
            aria-label={`Concluir ${item.title}`}
            onClick={() => onMove(item, "feito")}
          >
            <IconCircle size={20} />
          </ActionIcon>
        </Tooltip>
      ) : (
        <span className={classes.lead}>
          <EntityIcon type="task" />
        </span>
      )}
      <div className={classes.main}>
        <Link to={taskUrl(item)} className={classes.link}>
          {item.title}
        </Link>{" "}
        <ExampleBadge show={item.isExample} />
        <Text size="xs" c="dimmed">
          {[
            item.spaceName,
            projectName,
            showPerson && (item.assigneeName?.trim() || "Sem responsável"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </div>
      <div className={classes.side}>
        <span
          className={classes.reason}
          data-alert={need?.kind === "atrasada" || undefined}
        >
          {reason}
        </span>
        {canTake && (
          <Button
            className={classes.take}
            size="xs"
            variant="default"
            aria-label={`Assumir ${item.title}`}
            onClick={() => onTake(item)}
          >
            Assumir
          </Button>
        )}
        {canEdit ? (
          <Menu position="bottom-end" withinPortal shadow="md" width={200}>
            <Menu.Target>
              <Button
                size="xs"
                variant="subtle"
                color="gray"
                justify="space-between"
                className={classes.columnButton}
                rightSection={<IconChevronDown size={14} />}
                aria-label={`Mudar coluna de ${item.title}. Agora: ${columnLabel(item)}`}
              >
                {columnLabel(item)}
              </Button>
            </Menu.Target>
            <Menu.Dropdown>
              {BOARD_COLUMNS.map(({ value, label, color }) => (
                <Menu.Item
                  key={value}
                  disabled={value === current}
                  leftSection={
                    value === "feito" ? (
                      <IconCircleCheck size={14} />
                    ) : (
                      <span
                        className={board.dot}
                        style={{
                          display: "block",
                          background: `var(--mantine-color-${color}-5)`,
                        }}
                      />
                    )
                  }
                  rightSection={value === current && <IconCheck size={16} />}
                  onClick={() => onMove(item, value)}
                >
                  {label}
                </Menu.Item>
              ))}
            </Menu.Dropdown>
          </Menu>
        ) : (
          <Text size="xs" c="dimmed" className={classes.columnText}>
            {columnLabel(item)}
          </Text>
        )}
      </div>
    </li>
  );
}
