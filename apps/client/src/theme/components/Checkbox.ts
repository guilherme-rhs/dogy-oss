import { Checkbox, CheckboxIndicator, getThemeColor } from "@mantine/core";
import type { MantineColor, MantineTheme } from "@mantine/core";
import cx from "clsx";
import { dogyColorVar } from "../css-variables";
import classes from "./Checkbox.module.css";

const DOGY_RADIUS = "var(--dds-radius-checkbox)";

// Checkbox and Switch get the Dogy dimensions at xs, sm and unsized; md and up keep Mantine's.
export function isDogyToggleSize(size: string | number | undefined) {
  return size === undefined || size === "xs" || size === "sm";
}

// Props shared by Checkbox and Checkbox.Indicator.
type DogyCheckboxProps = { color?: MantineColor; variant?: string; size?: string | number };

// Accent fill when checked; a color prop or the outline and light variants keep Mantine's color.
function dogyCheckboxVars(theme: MantineTheme, { color, variant, size }: DogyCheckboxProps) {
  const filled = variant === undefined || variant === "filled";
  return {
    "--checkbox-size": isDogyToggleSize(size) ? "var(--dds-checkbox-size)" : undefined,
    "--checkbox-color": filled && !color ? dogyColorVar("accent", getThemeColor(undefined, theme)) : undefined,
  };
}

// The radius is a default prop, so a radius prop still wins; Mantine sets it inline as --checkbox-radius.
export const checkboxTheme = Checkbox.extend({
  defaultProps: { radius: DOGY_RADIUS },
  classNames: (_theme, props) =>
    props.unstyled
      ? {}
      : {
          root: cx(classes.root, isDogyToggleSize(props.size) && classes.compact),
          inner: classes.inner,
          input: classes.input,
          icon: classes.icon,
          label: classes.label,
        },
  vars: (theme, props) => ({ root: dogyCheckboxVars(theme, props) }),
});

// Checkbox.Indicator, the box drawn inside Checkbox.Card.
export const checkboxIndicatorTheme = CheckboxIndicator.extend({
  defaultProps: { radius: DOGY_RADIUS },
  classNames: (_theme, props) =>
    props.unstyled ? {} : { indicator: classes.indicator, icon: classes.indicatorIcon },
  vars: (theme, props) => ({ indicator: dogyCheckboxVars(theme, props) }),
});
