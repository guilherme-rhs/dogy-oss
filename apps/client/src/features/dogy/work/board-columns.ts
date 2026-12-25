// Dogy Gestão: the columns of the Kanban. A card to do goes by itself to
// "Planejado" when it has a planned start, else to "Não planejado".
import type { ItemStatus, WorkItem } from "../dogy-api";

export type BoardColumnId =
  | "nao_planejado"
  | "planejado"
  | "fazendo"
  | "revisao"
  | "feito";

export const BOARD_COLUMNS: {
  value: BoardColumnId;
  label: string;
  color: string;
}[] = [
  { value: "nao_planejado", label: "Não planejado", color: "gray" },
  { value: "planejado", label: "Planejado", color: "blue" },
  // Stored as "fazendo"; "Fazendo" and "Em andamento" are one column.
  { value: "fazendo", label: "Em andamento", color: "orange" },
  { value: "revisao", label: "Revisão", color: "violet" },
  { value: "feito", label: "Finalizado", color: "green" },
];

type Placed = Pick<WorkItem, "status" | "startDate">;

export function columnOf(item: Placed): BoardColumnId {
  if (item.status === "a_fazer") {
    return item.startDate ? "planejado" : "nao_planejado";
  }
  return item.status;
}

export const columnLabel = (item: Placed) =>
  BOARD_COLUMNS.find(({ value }) => value === columnOf(item)).label;

/**
 * The status and planned start that put an item in a column. Into "Planejado"
 * with no start, it becomes today, or the due date when that is already past;
 * into "Não planejado", it goes away. Other columns keep the date.
 */
export function placeIn(
  column: BoardColumnId,
  item: Placed & Pick<WorkItem, "dueDate">,
  today: string,
): { status: ItemStatus; startDate: string | null } {
  if (column === "nao_planejado") return { status: "a_fazer", startDate: null };
  if (column === "planejado") {
    const { startDate, dueDate } = item;
    const first = dueDate && dueDate < today ? dueDate : today;
    return { status: "a_fazer", startDate: startDate ?? first };
  }
  return { status: column, startDate: item.startDate };
}
