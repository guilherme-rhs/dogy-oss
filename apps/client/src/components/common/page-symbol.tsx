import {
  IconBook,
  IconBriefcase,
  IconCalendar,
  IconChartBar,
  IconChecklist,
  IconCode,
  IconFileDescription,
  IconFlag,
  IconFolder,
  IconHeart,
  IconHome,
  IconLayersIntersect,
  IconBulb,
  IconPackage,
  IconPhoto,
  IconRocket,
  IconSchool,
  IconSettings,
  IconStar,
  IconUsers,
} from "@tabler/icons-react";

export const pageSymbols = [
  ["file", "Documento", IconFileDescription],
  ["folder", "Pasta", IconFolder],
  ["book", "Livro", IconBook],
  ["checklist", "Lista de tarefas", IconChecklist],
  ["briefcase", "Trabalho", IconBriefcase],
  ["calendar", "Calendário", IconCalendar],
  ["chart", "Gráfico", IconChartBar],
  ["code", "Código", IconCode],
  ["layers", "Camadas", IconLayersIntersect],
  ["flag", "Bandeira", IconFlag],
  ["heart", "Coração", IconHeart],
  ["home", "Casa", IconHome],
  ["idea", "Ideia", IconBulb],
  ["package", "Pacote", IconPackage],
  ["photo", "Imagem", IconPhoto],
  ["rocket", "Foguete", IconRocket],
  ["school", "Estudo", IconSchool],
  ["settings", "Configurações", IconSettings],
  ["star", "Estrela", IconStar],
  ["users", "Equipe", IconUsers],
] as const;

export const pageSymbolValue = (name: string) => `tabler:${name}`;

/** Emojis never have letters, so a value with letters is an icon code. */
const isIconCode = (value: string) => /[a-z]/i.test(value);

/**
 * The icon where only text fits (browser tab, option lists): the emoji, or
 * nothing when the page uses an icon that text cannot show.
 */
export const pageSymbolText = (value?: string | null) =>
  value && !isIconCode(value) ? value : "";

/** The one way to draw a page icon. An unknown code shows the default icon. */
export function PageSymbol({
  value,
  size = 18,
  color,
}: {
  value: string;
  size?: number;
  color?: string;
}) {
  const match = pageSymbols.find(([name]) => pageSymbolValue(name) === value);
  if (!match && !isIconCode(value)) return <>{value}</>;
  const Icon = match?.[2] ?? IconFileDescription;
  return <Icon aria-hidden size={size} color={color} />;
}
