import type { DogyStatusColor } from "@/theme/tokens";

// The Mantine color of the light Badge each status color replaces.
const MANTINE_COLOR_BY_STATUS_COLOR: Record<DogyStatusColor, string> = {
  neutral: "gray",
  blue: "blue",
  violet: "violet",
  orange: "orange",
  green: "green",
  yellow: "yellow",
  red: "red",
};

// Mantine colors a status Badge may use, by the status color that replaces them.
const STATUS_COLOR_BY_MANTINE_COLOR: Record<string, DogyStatusColor> = {
  gray: "neutral",
  blue: "blue",
  violet: "violet",
  grape: "violet",
  indigo: "violet",
  orange: "orange",
  green: "green",
  teal: "green",
  yellow: "yellow",
  red: "red",
};

// The status color for a status Badge's Mantine color, or null when it keeps its Badge.
export function toStatusPillColor(mantineColor: string): DogyStatusColor | null {
  return STATUS_COLOR_BY_MANTINE_COLOR[mantineColor] ?? null;
}

export function statusPillColors(color: DogyStatusColor) {
  const mantine = MANTINE_COLOR_BY_STATUS_COLOR[color];
  return {
    background: `var(--dds-status-${color}-bg, var(--mantine-color-${mantine}-light))`,
    color: `var(--dds-status-${color}-text, var(--mantine-color-${mantine}-light-color))`,
  };
}
