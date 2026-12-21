import "@fontsource-variable/inter";
import "./global.css";
import "./responsive.css";
import "./page-colors.css";
import { rem } from "@mantine/core";
import type { MantineThemeOverride } from "@mantine/core";
import { dogyComponents } from "./components";
import { dogyHeadings } from "./components/Title";
import { dogyFontStack, dogyRadiusScale } from "./tokens";
import { dogyVariantColorResolver } from "./variant-colors";

// Shadows stay Mantine's here: the light scheme takes the Dogy ones from the CSS variables resolver.
export const dogyThemeOverride: MantineThemeOverride = {
  fontFamily: dogyFontStack,
  headings: dogyHeadings,
  defaultRadius: "sm",
  radius: {
    xs: rem(dogyRadiusScale.xs),
    sm: rem(dogyRadiusScale.sm),
    md: rem(dogyRadiusScale.md),
    lg: rem(dogyRadiusScale.lg),
    xl: rem(dogyRadiusScale.xl),
  },
  variantColorResolver: dogyVariantColorResolver,
  components: dogyComponents,
};
