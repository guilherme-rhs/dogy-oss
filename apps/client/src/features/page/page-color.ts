// Dogy: page colors. A page shows the color picked for it, else the one picked
// on its nearest ancestor, else the automatic color of its type.
// The CSS variables live in theme/page-colors.css (light and dark).

export const PAGE_COLORS = [
  "red",
  "orange",
  "yellow",
  "green",
  "teal",
  "blue",
  "indigo",
  "purple",
  "pink",
  "gray",
] as const;

export type PageColor = (typeof PAGE_COLORS)[number];

/** Labels go through t(); see the pt-BR translation file. */
export const PAGE_COLOR_LABELS: Record<PageColor, string> = {
  red: "Red",
  orange: "Orange",
  yellow: "Yellow",
  green: "Green",
  teal: "Teal",
  blue: "Blue",
  indigo: "Indigo",
  purple: "Purple",
  pink: "Pink",
  gray: "Gray",
};

export type PageKind =
  | "page"
  | "folder"
  | "kanban"
  | "projects"
  | "meeting"
  | "brain";

/** Automatic color of each kind. Pages and folders are tree pages; the others are space modules. */
export const PAGE_KIND_COLORS: Record<PageKind, PageColor> = {
  page: "gray",
  folder: "blue",
  kanban: "green",
  projects: "indigo",
  meeting: "orange",
  brain: "purple",
};

export function isPageColor(value: unknown): value is PageColor {
  return (
    typeof value === "string" && (PAGE_COLORS as readonly string[]).includes(value)
  );
}

export const pageColorVar = (color: PageColor) => `var(--dogy-page-${color})`;

export type ResolvedPageColor = {
  /** The color to show. */
  color: PageColor;
  /** The color the children inherit (picked here or above), or null. */
  passDown: PageColor | null;
  kind: PageKind;
  /** True when the color comes from the page type, not from a person. */
  automatic: boolean;
};

export function resolvePageColor(input: {
  color?: string | null;
  inheritedColor?: string | null;
  hasChildren?: boolean;
}): ResolvedPageColor {
  const kind: PageKind = input.hasChildren ? "folder" : "page";
  const own = isPageColor(input.color) ? input.color : null;
  const inherited = isPageColor(input.inheritedColor)
    ? input.inheritedColor
    : null;
  const passDown = own ?? inherited;
  return {
    color: passDown ?? PAGE_KIND_COLORS[kind],
    passDown,
    kind,
    automatic: passDown === null,
  };
}
