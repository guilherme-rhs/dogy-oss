// Dogy Gestão: the columns of the Kanban. A card to do goes by itself to
// "Planejado" when it has a planned date, else to "Não planejado".
import type { ItemStatus, WorkItem } from "../dogy-api";

export type BoardColumnId =
  | "nao_planejado"
  | "planejado"
  | "fazendo"
  | "em_andamento"
  | "revisao"
  | "feito";

export const BOARD_COLUMNS: {
  value: BoardColumnId;
  label: string;
  color: string;
}[] = [
  { value: "nao_planejado", label: "Não planejado", color: "gray" },
  { value: "planejado", label: "Planejado", color: "blue" },
  { value: "fazendo", label: "Fazendo", color: "yellow" },
  { value: "em_andamento", label: "Em andamento", color: "orange" },
  { value: "revisao", label: "Revisão", color: "violet" },
  { value: "feito", label: "Finalizado", color: "green" },
];

type Placed = Pick<WorkItem, "status" | "plannedDate">;

export function columnOf(item: Placed): BoardColumnId {
  if (item.status === "a_fazer") {
    return item.plannedDate ? "planejado" : "nao_planejado";
  }
  return item.status;
}

export const columnLabel = (item: Placed) =>
  BOARD_COLUMNS.find(({ value }) => value === columnOf(item)).label;

/**
 * The status and planned date that put an item in a column. Into "Planejado"
 * with no date, the date becomes today; into "Não planejado", it goes away.
 * Other columns keep the date.
 */
export function placeIn(
  column: BoardColumnId,
  item: Placed,
  today: string,
): { status: ItemStatus; plannedDate: string | null } {
  if (column === "nao_planejado") return { status: "a_fazer", plannedDate: null };
  if (column === "planejado") {
    return { status: "a_fazer", plannedDate: item.plannedDate ?? today };
  }
  return { status: column, plannedDate: item.plannedDate };
}
