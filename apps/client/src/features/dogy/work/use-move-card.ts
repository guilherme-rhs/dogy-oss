import { useCallback } from "react";
import dayjs from "dayjs";
import { useMoveItem, WorkItem } from "../dogy-api";
import {
  hideUndoNotice,
  movedMessage,
  showUndoNotice,
} from "../home/undo-notice";
import { BoardColumnId, placeIn } from "./board-columns";

/** Moves a card. One that loses its planned start says so, and can undo it. */
export function useMoveCard() {
  const { mutateAsync: moveItem } = useMoveItem();
  return useCallback(
    async (item: WorkItem, column: BoardColumnId, position: number) => {
      const { id, status, startDate } = item;
      const today = dayjs().format("YYYY-MM-DD");
      hideUndoNotice(id);
      try {
        await moveItem({ id, position, ...placeIn(column, item, today) });
      } catch {
        return; // The mutation shows the message, and the card comes back.
      }
      // The other moves lose nothing, and the card shows where it went.
      if (column !== "nao_planejado" || !startDate) return;
      showUndoNotice(id, movedMessage(item, column), () => {
        moveItem({ id, status, startDate, position: item.position }).catch(
          () => {},
        );
      });
    },
    [moveItem],
  );
}
