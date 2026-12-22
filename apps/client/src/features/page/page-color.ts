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

export type PresetPageColor = (typeof PAGE_COLORS)[number];
type CustomPageColor = `#${string}`;
export type PageColor = PresetPageColor | CustomPageColor;

/** Labels go through t(); see the pt-BR translation file. */
export const PAGE_COLOR_LABELS: Record<PresetPageColor, string> = {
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

export function isCustomPageColor(value: unknown): value is CustomPageColor {
  return (
    typeof value === "string" &&
    value.length === 7 &&
    /^#[0-9a-f]{6}$/i.test(value)
  );
}

export function isPageColor(value: unknown): value is PageColor {
  return (
    isCustomPageColor(value) ||
    (typeof value === "string" &&
      (PAGE_COLORS as readonly string[]).includes(value))
  );
}

function luminance(rgb: number[]) {
  const [r, g, b] = rgb.map((channel) => {
    const value = channel / 255;
    return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function themeAccent(rgb: number[], dark: boolean) {
  // Leave room for the tinted icon tiles and hovered surfaces.
  const target = dark ? 255 : 0;
  const readable = (channels: number[]) =>
    dark ? luminance(channels) >= 0.42 : luminance(channels) <= 0.13;
  let amount = 0;
  let channels = rgb;
  while (!readable(channels)) {
    amount += 0.05;
    channels = rgb.map((channel) =>
      Math.round(channel + (target - channel) * amount),
    );
  }
  return `rgb(${channels.join(" ")})`;
}

export function pageColorVar(color: PageColor) {
  if (!isCustomPageColor(color)) return `var(--dogy-page-${color})`;
  const rgb = [1, 3, 5].map((offset) =>
    parseInt(color.slice(offset, offset + 2), 16),
  );
  return `light-dark(${themeAccent(rgb, false)}, ${themeAccent(rgb, true)})`;
}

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
