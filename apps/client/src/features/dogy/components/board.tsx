import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Avatar, Group, Menu, Text } from "@mantine/core";
import {
  IconCalendar,
  IconCalendarEvent,
  IconCheck,
  IconDotsVertical,
  IconFlag,
  IconPlus,
} from "@tabler/icons-react";
import { initialsSource } from "@/components/ui/custom-avatar.tsx";
import dayjs from "dayjs";
import { combine } from "@atlaskit/pragmatic-drag-and-drop/combine";
import {
  draggable,
  dropTargetForElements,
  monitorForElements,
} from "@atlaskit/pragmatic-drag-and-drop/element/adapter";
import {
  attachClosestEdge,
  extractClosestEdge,
} from "@atlaskit/pragmatic-drag-and-drop-hitbox/closest-edge";
import clsx from "clsx";
import {
  GraphNode,
  Project,
  useGraph,
  useMoveItem,
  useProjects,
  WorkItem,
} from "../dogy-api";
import {
  ENTITIES,
  formatShortDay,
  isLate,
  PRIORITIES,
  TYPES,
} from "../dogy-labels";
import {
  BOARD_COLUMNS,
  BoardColumnId,
  columnOf,
  placeIn,
} from "../work/board-columns";
import { ProjectIcon } from "./project-icon";
import { ExampleBadge, ItemTypeIcon } from "./small-parts";
import classes from "../dogy.module.css";

interface Props {
  items: WorkItem[];
  readOnly?: boolean;
  onOpen: (item: WorkItem) => void;
  onAdd: (column: BoardColumnId) => void;
}

const today = () => dayjs().format("YYYY-MM-DD");

/** The position that puts a card before `nextIndex` in a column. */
export function positionAt(column: WorkItem[], nextIndex: number): number {
  const previous = column[nextIndex - 1]?.position;
  const next = column[nextIndex]?.position;
  if (previous === undefined && next === undefined) return 1000;
  if (previous === undefined) return next - 1000;
  if (next === undefined) return previous + 1000;
  return (previous + next) / 2;
}

export function Board({
  spaceId,
  items,
  readOnly,
  onOpen,
  onAdd,
}: Props & { spaceId: string }) {
  const { mutate: moveItem } = useMoveItem();
  const { data: graph } = useGraph(spaceId);
  const { data: projects = [] } = useProjects(spaceId);
  const projectById = useMemo(
    () => new Map(projects.map((project) => [project.id, project])),
    [projects],
  );

  // The first doc, meeting or context that each item is linked to.
  const linked = useMemo(() => {
    const nodes = new Map(graph?.nodes.map((node) => [node.id, node]));
    const map = new Map<string, GraphNode>();
    for (const { sourceId, targetId } of graph?.edges ?? []) {
      for (const [id, otherId] of [
        [sourceId, targetId],
        [targetId, sourceId],
      ]) {
        if (!map.has(id)) map.set(id, nodes.get(otherId));
      }
    }
    return map;
  }, [graph]);

  useEffect(
    () =>
      monitorForElements({
        canMonitor: ({ source }) => source.data.kind === "dogy-item",
        onDrop: ({ source, location }) => {
          const targets = location.current.dropTargets;
          const id = source.data.id as string;
          const moved = items.find((item) => item.id === id);
          const target = targets.find((target) => target.data.column)?.data
            .column as BoardColumnId | undefined;
          if (!target || !moved) return;

          const column = items.filter(
            (item) => columnOf(item) === target && item.id !== id,
          );
          const overCard = targets.find((target) => target.data.overId);
          if (overCard?.data.overId === id) return;
          let index = column.length;
          if (overCard) {
            index = column.findIndex((i) => i.id === overCard.data.overId);
            if (extractClosestEdge(overCard.data) === "bottom") index += 1;
          }
          moveItem({
            id,
            ...placeIn(target, moved, today()),
            position: positionAt(column, index),
          });
        },
      }),
    [items, moveItem],
  );

  return (
    <div className={classes.board}>
      {BOARD_COLUMNS.map((column) => (
        <Column
          key={column.value}
          {...column}
          items={items.filter((item) => columnOf(item) === column.value)}
          linked={linked}
          projects={projectById}
          readOnly={readOnly}
          onOpen={onOpen}
          onAdd={onAdd}
          onMove={(item, target) => {
            const last = items.filter(
              (other) => columnOf(other) === target && other.id !== item.id,
            );
            moveItem({
              id: item.id,
              ...placeIn(target, item, today()),
              position: positionAt(last, last.length),
            });
          }}
        />
      ))}
    </div>
  );
}

type MoveHandler = (item: WorkItem, column: BoardColumnId) => void;

function Column({
  value,
  label,
  color,
  items,
  linked,
  projects,
  readOnly,
  onOpen,
  onAdd,
  onMove,
}: Props & {
  onMove: MoveHandler;
  value: BoardColumnId;
  label: string;
  color: string;
  linked: Map<string, GraphNode>;
  projects: Map<string, Project>;
}) {
  const ref = useRef<HTMLElement>(null);
  const [isOver, setIsOver] = useState(false);

  useEffect(
    () =>
      dropTargetForElements({
        element: ref.current,
        canDrop: ({ source }) => source.data.kind === "dogy-item",
        getData: () => ({ column: value }),
        onDragEnter: () => setIsOver(true),
        onDragLeave: () => setIsOver(false),
        onDrop: () => setIsOver(false),
      }),
    [value],
  );

  return (
    <section
      ref={ref}
      className={clsx(classes.column, isOver && classes.columnOver)}
      aria-label={label}
    >
      <Group justify="space-between" px={4} wrap="nowrap">
        <Group gap={8} wrap="nowrap">
          <span
            className={classes.dot}
            style={{ background: `var(--mantine-color-${color}-5)` }}
          />
          <Text component="h2" size="sm" fw={600}>
            {label}
          </Text>
          <Text size="sm" c="dimmed">
            {items.length}
          </Text>
        </Group>
        {!readOnly && (
          <ActionIcon
            variant="subtle"
            color="gray"
            size="sm"
            aria-label={`Nova tarefa em ${label}`}
            onClick={() => onAdd(value)}
          >
            <IconPlus size={16} />
          </ActionIcon>
        )}
      </Group>
      <div className={classes.cards}>
        {items.map((item) => (
          <Card
            key={item.id}
            item={item}
            linked={linked.get(item.id)}
            project={projects.get(item.projectId)}
            readOnly={readOnly}
            onOpen={onOpen}
            onMove={onMove}
          />
        ))}
      </div>
    </section>
  );
}

function Card({
  item,
  linked,
  project,
  readOnly,
  onOpen,
  onMove,
}: {
  onMove: MoveHandler;
  item: WorkItem;
  linked?: GraphNode;
  project?: Project;
  readOnly?: boolean;
  onOpen: (item: WorkItem) => void;
}) {
  const ref = useRef<HTMLButtonElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [edge, setEdge] = useState<string | null>(null);

  useEffect(
    () =>
      combine(
        draggable({
          element: ref.current,
          // A finger scrolls the board. The menu of the card moves it.
          canDrag: () =>
            !readOnly && !window.matchMedia("(pointer: coarse)").matches,
          getInitialData: () => ({ kind: "dogy-item", id: item.id }),
          onDragStart: () => setIsDragging(true),
          onDrop: () => setIsDragging(false),
        }),
        dropTargetForElements({
          element: ref.current,
          canDrop: ({ source }) => source.data.kind === "dogy-item",
          getData: ({ input, element }) =>
            attachClosestEdge(
              { overId: item.id },
              { input, element, allowedEdges: ["top", "bottom"] },
            ),
          onDrag: ({ self, source }) =>
            setEdge(
              source.data.id === item.id ? null : extractClosestEdge(self.data),
            ),
          onDragLeave: () => setEdge(null),
          onDrop: () => setEdge(null),
        }),
      ),
    [item.id, readOnly],
  );

  const priority = PRIORITIES[item.priority];
  const feature = project?.features.find((f) => f.id === item.featureId);
  const current = columnOf(item);
  const LinkedIcon = linked && ENTITIES[linked.type].icon;
  return (
    <div className={classes.cardBox}>
      <button
        ref={ref}
        type="button"
        className={classes.card}
        data-dragging={isDragging || undefined}
        data-edge={edge ?? undefined}
        data-item={item.number}
        onClick={() => onOpen(item)}
      >
        <Group
          gap={6}
          wrap="nowrap"
          className={readOnly ? "" : classes.cardTop}
        >
          <ItemTypeIcon type={item.type} />
          <Text size="xs" fw={500} c="dimmed">
            {TYPES[item.type].label}
          </Text>
          <ExampleBadge show={item.isExample} />
          <Text size="xs" c="dimmed" ml="auto" style={{ whiteSpace: "nowrap" }}>
            DOG-{item.number}
          </Text>
        </Group>
        <Text size="sm" fw={600} lineClamp={3}>
          {item.title}
        </Text>
        {project && (
          <span className={classes.cardProject}>
            <ProjectIcon project={project} size={14} />
            <Text span size="xs" truncate>
              {feature ? `${project.name} › ${feature.name}` : project.name}
            </Text>
          </span>
        )}
        {linked && LinkedIcon && (
          <span className={clsx(classes.cardLink, classes[linked.type])}>
            <LinkedIcon size={14} />
            <Text span size="xs" truncate>
              {linked.label}
            </Text>
          </span>
        )}
        <div className={classes.cardFoot}>
          <Text size="xs" c={priority.color} className={classes.due}>
            <IconFlag size={13} /> {priority.label}
          </Text>
          {item.plannedDate && (
            <Text
              size="xs"
              c="dimmed"
              className={classes.due}
              title="Data planejada"
            >
              <IconCalendarEvent size={13} /> {formatShortDay(item.plannedDate)}
            </Text>
          )}
          {item.dueDate && (
            <Text
              size="xs"
              c={isLate(item) ? "red.8" : "dimmed"}
              className={classes.due}
              title="Prazo"
            >
              <IconCalendar size={13} /> {formatShortDay(item.dueDate)}
            </Text>
          )}
          {item.assigneeName && (
            <Avatar
              name={initialsSource(item.assigneeName)}
              alt={item.assigneeName}
              title={item.assigneeName}
              color="initials"
              size={24}
              ml="auto"
            />
          )}
        </div>
      </button>
      {!readOnly && (
        <Menu position="bottom-end" withinPortal shadow="md" width={200}>
          <Menu.Target>
            <ActionIcon
              variant="subtle"
              color="gray"
              className={classes.cardMenu}
              aria-label={`Mudar status de DOG-${item.number}`}
            >
              <IconDotsVertical size={18} />
            </ActionIcon>
          </Menu.Target>
          <Menu.Dropdown>
            <Menu.Label>Mudar status</Menu.Label>
            {BOARD_COLUMNS.map(({ value, label, color }) => (
              <Menu.Item
                key={value}
                disabled={value === current}
                leftSection={
                  <span
                    className={classes.dot}
                    style={{
                      display: "block",
                      background: `var(--mantine-color-${color}-5)`,
                    }}
                  />
                }
                rightSection={value === current && <IconCheck size={16} />}
                onClick={() => onMove(item, value)}
              >
                {label}
              </Menu.Item>
            ))}
          </Menu.Dropdown>
        </Menu>
      )}
    </div>
  );
}
