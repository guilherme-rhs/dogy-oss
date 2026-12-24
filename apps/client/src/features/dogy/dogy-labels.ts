import {
  IconBug,
  IconBulb,
  IconCheckbox,
  IconFileText,
  IconHash,
  IconMicrophone,
  IconTrendingUp,
  IconUserCheck,
} from "@tabler/icons-react";
import dayjs from "dayjs";
import { isUntitled } from "./dogy-api";
import type {
  EntityType,
  ItemPriority,
  ItemStatus,
  ItemType,
} from "./dogy-api";

export const STATUSES: { value: ItemStatus; label: string; color: string }[] = [
  { value: "a_fazer", label: "A fazer", color: "blue" },
  { value: "fazendo", label: "Em andamento", color: "orange" },
  { value: "revisao", label: "Revisão", color: "violet" },
  { value: "feito", label: "Finalizado", color: "green" },
];

export const TYPES: Record<
  ItemType,
  { label: string; icon: typeof IconBug; color: string }
> = {
  tarefa: { label: "Tarefa", icon: IconCheckbox, color: "teal" },
  historia: { label: "História", icon: IconUserCheck, color: "blue" },
  bug: { label: "Bug", icon: IconBug, color: "red" },
  ideia: { label: "Ideia", icon: IconBulb, color: "yellow" },
  melhoria: { label: "Melhoria", icon: IconTrendingUp, color: "indigo" },
};

/** The kinds of work offered for new items. The others stay for old ones. */
export const WORK_TYPES: ItemType[] = ["tarefa", "bug", "melhoria"];

/** Type options for an item: the work types, plus its own old type. */
export const typeOptions = (current?: ItemType) =>
  [...WORK_TYPES, ...(current && !WORK_TYPES.includes(current) ? [current] : [])].map(
    (value) => ({ value, label: TYPES[value].label }),
  );

/** Red text that reads well on the light and on the dark background. */
export const WARNING_TEXT = "light-dark(#b42318, #ff9a91)";

export const PRIORITIES: Record<
  ItemPriority,
  { label: string; color: string }
> = {
  baixa: { label: "Baixa", color: "dimmed" },
  media: { label: "Média", color: "dimmed" },
  alta: { label: "Alta", color: WARNING_TEXT },
  urgente: { label: "Urgente", color: WARNING_TEXT },
};

export const ENTITIES: Record<
  EntityType,
  { label: string; plural: string; icon: typeof IconBug }
> = {
  doc: {
    label: "Documento",
    plural: "Documentos",
    icon: IconFileText,
  },
  task: {
    label: "Tarefa",
    plural: "Tarefas",
    icon: IconCheckbox,
  },
  meeting: {
    label: "Reunião",
    plural: "Reuniões",
    icon: IconMicrophone,
  },
  context: {
    label: "Contexto",
    plural: "Contextos",
    icon: IconHash,
  },
};

export const ENTITY_TYPES = Object.keys(ENTITIES) as EntityType[];

export const toOptions = <T extends string>(
  labels: Record<T, { label: string }>,
) =>
  Object.entries<{ label: string }>(labels).map(([value, { label }]) => ({
    value,
    label,
  }));

export function formatClock(ms: number): string {
  const total = Math.floor(ms / 1000);
  const hours = Math.floor(total / 3600);
  const rest = [Math.floor((total % 3600) / 60), total % 60];
  return (hours ? [hours, ...rest] : rest)
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
}

/** "1 tarefa", "2 tarefas". */
export const countOf = (count: number, one: string, many: string) =>
  `${count} ${count === 1 ? one : many}`;

export const formatDay = (date: string) => dayjs(date).format("DD/MM/YYYY");
export const formatShortDay = (date: string) => dayjs(date).format("DD/MM");
export const formatMoment = (date: string) =>
  dayjs(date).format("DD/MM/YYYY [às] HH:mm");

export const isLate = (item: { dueDate: string | null; status: ItemStatus }) =>
  item.status !== "feito" &&
  !!item.dueDate &&
  item.dueDate < dayjs().format("YYYY-MM-DD");

/** The name on the map. A page with no title also gets its date, to tell it apart. */
export const fullName = (node: {
  type: string;
  label: string;
  createdAt?: string;
}) =>
  isUntitled(node) && node.createdAt
    ? `${node.label} (criada em ${formatMoment(node.createdAt)})`
    : node.label;
