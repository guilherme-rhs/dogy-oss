import { defaultVariantColorsResolver } from "@mantine/core";
import type { VariantColorsResolver } from "@mantine/core";

// Mantine's default; Button and ActionIcon take Dogy colors from button-colors.ts through their theme vars.
export const dogyVariantColorResolver: VariantColorsResolver = (input) =>
  defaultVariantColorsResolver(input);
