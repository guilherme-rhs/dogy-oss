import { ReactNode } from "react";
import { Button, Group, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";
import type { WorkItem } from "../dogy-api";
import { formatDay } from "../dogy-labels";
import { BOARD_COLUMNS, BoardColumnId } from "../work/board-columns";

const noticeId = (itemId: string) => `home-${itemId}`;

/** For a change that makes the undo of the last one wrong. */
export const hideUndoNotice = (itemId: string) =>
  notifications.hide(noticeId(itemId));

/** Where the card went, and the planned start that it lost on the way. */
export function movedMessage(
  { title, startDate }: Pick<WorkItem, "title" | "startDate">,
  column: BoardColumnId,
): string {
  const { label } = BOARD_COLUMNS.find(({ value }) => value === column);
  const moved = `“${title}” foi para ${label}.`;
  return startDate && column === "nao_planejado"
    ? `${moved} O início planejado (${formatDay(startDate)}) foi retirado.`
    : moved;
}

/** Says what changed, with one click to go back. One notice per task. */
export function showUndoNotice(
  itemId: string,
  message: ReactNode,
  onUndo: () => void,
) {
  const id = noticeId(itemId);
  // A new notice with the id of a visible one is dropped, and its undo is the old one.
  notifications.hide(id);
  notifications.show({
    id,
    // Time to read what changed and decide.
    autoClose: 8000,
    message: (
      <Group justify="space-between" wrap="nowrap" gap="sm">
        <Text size="sm" style={{ overflowWrap: "anywhere" }}>
          {message}
        </Text>
        <Button
          size="xs"
          variant="default"
          style={{ flex: "none" }}
          onClick={() => {
            notifications.hide(id);
            onUndo();
          }}
        >
          Desfazer
        </Button>
      </Group>
    ),
  });
}
