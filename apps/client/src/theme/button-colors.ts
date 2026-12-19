// Button and ActionIcon colors and sizes, applied through their theme vars.
import { rem } from "@mantine/core";
import type { ButtonProps, MantineColor, MantineTheme } from "@mantine/core";
import { dogyColorVar } from "./css-variables";

export type DogyButtonRole = "primary" | "secondary" | "ghost" | "ghostAccent" | "ghostDestructive";

export interface DogyButtonInput {
  theme: MantineTheme;
  variant?: string;
  color?: MantineColor;
}

// Values for the component's bg, hover, color and border variables; unset keeps Mantine's.
export interface DogyButtonColors {
  background?: string;
  hover?: string;
  color?: string;
  border?: string;
}

const NEUTRAL_COLORS: MantineColor[] = ["gray", "dark"];

// Missing variant and color default to filled and primary, as in Mantine.
// Returns null for buttons that keep Mantine's colors.
export function dogyButtonRole({ theme, variant, color }: DogyButtonInput): DogyButtonRole | null {
  const resolvedVariant = variant || "filled";
  const resolvedColor = color || theme.primaryColor;
  const primary = resolvedColor === theme.primaryColor;

  if (resolvedVariant === "default") return "secondary";
  if (resolvedVariant === "filled") return primary ? "primary" : null;
  if (resolvedVariant !== "subtle") return null;
  if (primary) return "ghostAccent";
  if (NEUTRAL_COLORS.includes(resolvedColor)) return "ghost";
  if (resolvedColor === "red") return "ghostDestructive";
  return null;
}

// Icon buttons use the tertiary color, accent ghosts included, and text buttons the text color.
// Fallbacks are the theme's resolved colors.
export function dogyButtonColors(input: DogyButtonInput, kind: "button" | "icon"): DogyButtonColors {
  const role = dogyButtonRole(input);
  if (!role) return {};

  const { theme } = input;
  const today = theme.variantColorResolver({
    theme,
    variant: input.variant || "filled",
    color: input.color || theme.primaryColor,
  });
  const neutral = kind === "icon" ? "textTertiary" : "text";

  switch (role) {
    case "primary":
      return {
        background: dogyColorVar("accent", today.background),
        hover: dogyColorVar("accentHover", today.hover),
      };
    case "secondary":
      return {
        background: dogyColorVar("panel", today.background),
        hover: dogyColorVar("hoverSecondary", today.hover),
        color: dogyColorVar(neutral, today.color),
        border: `${rem(1)} solid ${dogyColorVar("buttonBorder", "var(--mantine-color-default-border)")}`,
      };
    case "ghost":
      return { hover: dogyColorVar("hoverGhost", today.hover), color: dogyColorVar(neutral, today.color) };
    case "ghostAccent":
      return {
        hover: dogyColorVar("hoverGhost", today.hover),
        color: dogyColorVar(kind === "icon" ? "textTertiary" : "accentText", today.color),
      };
    case "ghostDestructive":
      return { hover: dogyColorVar("destructiveHover", today.hover), color: dogyColorVar("error", today.color) };
  }
}

// xs becomes the 32px / 13px toolbar size; Mantine's sm already is 36px / 14px.
export function dogyButtonSize(size: ButtonProps["size"]) {
  if (size !== "xs") return {};
  return {
    "--button-height": "var(--dds-control-height-xs)",
    "--button-fz": "var(--dds-label-size)",
  } as const;
}
