import { useEffect, useMemo, useRef, useState } from "react";
import { ActionIcon, Avatar, Group, Menu, Text } from "@mantine/core";
import {
  IconCalendar,
  IconCheck,
  IconDotsVertical,
  IconFlag,
  IconPlus,
} from "@tabler/icons-react";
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
  ItemStatus,
  useGraph,
  useMoveItem,
  WorkItem,
} from "../dogy-api";
import {
  ENTITIES,
  formatShortDay,
  isLate,
  PRIORITIES,
  STATUSES,
  TYPES,
} from "../dogy-labels";
import { ExampleBadge, ItemTypeIcon } from "./small-parts";
import classes from "../dogy.module.css";

interface Props {
  items: WorkItem[];
  readOnly?: boolean;
  onOpen: (item: WorkItem) => void;
  onAdd: (status: ItemStatus) => void;
}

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
          const status = targets.find((target) => target.data.status)?.data
            .status as ItemStatus | undefined;
          if (!status) return;

          const column = items.filter(
            (item) => item.status === status && item.id !== id,
          );
          const overCard = targets.find((target) => target.data.overId);
          if (overCard?.data.overId === id) return;
          let index = column.length;
          if (overCard) {
            index = column.findIndex((i) => i.id === overCard.data.overId);
            if (extractClosestEdge(overCard.data) === "bottom") index += 1;
          }
          moveItem({ id, status, position: positionAt(column, index) });
        },
      }),
    [items, moveItem],
  );

  return (
    <div className={classes.board}>
      {STATUSES.map((status) => (
        <Column
          key={status.value}
          {...status}
          items={items.filter((item) => item.status === status.value)}
          linked={linked}
          readOnly={readOnly}
          onOpen={onOpen}
          onAdd={onAdd}
          onMove={(item, status) => {
            const last = items.filter((other) => other.status === status);
            moveItem({
              id: item.id,
              status,
              position: positionAt(last, last.length),
            });
          }}
        />
      ))}
    </div>
  );
}

type MoveHandler = (item: WorkItem, status: ItemStatus) => void;

function Column({
  value,
  label,
  color,
  items,
  linked,
  readOnly,
  onOpen,
  onAdd,
  onMove,
}: Props & {
  onMove: MoveHandler;
  value: ItemStatus;
  label: string;
  color: string;
  linked: Map<string, GraphNode>;
}) {
  const ref = useRef<HTMLElement>(null);
  const [isOver, setIsOver] = useState(false);

  useEffect(
    () =>
      dropTargetForElements({
        element: ref.current,
        canDrop: ({ source }) => source.data.kind === "dogy-item",
        getData: () => ({ status: value }),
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
  readOnly,
  onOpen,
  onMove,
}: {
  onMove: MoveHandler;
  item: WorkItem;
  linked?: GraphNode;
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
          {item.dueDate && (
            <Text
              size="xs"
              c={isLate(item) ? "red.8" : "dimmed"}
              className={classes.due}
            >
              <IconCalendar size={13} /> {formatShortDay(item.dueDate)}
            </Text>
          )}
          {item.assigneeName && (
            <Avatar
              name={item.assigneeName}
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
            {STATUSES.map(({ value, label, color }) => (
              <Menu.Item
                key={value}
                disabled={value === item.status}
                leftSection={
                  <span
                    className={classes.dot}
                    style={{
                      display: "block",
                      background: `var(--mantine-color-${color}-5)`,
                    }}
                  />
                }
                rightSection={value === item.status && <IconCheck size={16} />}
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
