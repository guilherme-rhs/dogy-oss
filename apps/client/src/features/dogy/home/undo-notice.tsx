import { ReactNode } from "react";
import { Button, Group, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";

/** Says what changed, with one click to go back. One notice per task. */
export function showUndoNotice(
  itemId: string,
  message: ReactNode,
  onUndo: () => void,
) {
  const id = `home-${itemId}`;
  // A new notice with the id of a visible one is dropped, and its undo is the old one.
  notifications.hide(id);
  notifications.show({
    id,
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
