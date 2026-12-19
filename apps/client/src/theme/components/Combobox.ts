import { Autocomplete, Combobox, ComboboxChevron, MultiSelect, Select, TagsInput } from "@mantine/core";
import type { ComboboxProps } from "@mantine/core";
import cx from "clsx";
import { dogySelectDropdownOffset } from "../tokens";
import classes from "./Combobox.module.css";

// The popover shadow carries its own 1px ring, so dropdowns with it drop Mantine's border.
export const DOGY_DROPDOWN_SHADOW = "var(--dds-shadow-popover, none)";

// So do the theme's xs to lg shadows, which are Dogy shadows in light; xl and custom shadows keep the border.
const RING_SHADOWS = new Set<unknown>([DOGY_DROPDOWN_SHADOW, "xs", "sm", "md", "lg"]);

type DogyComboboxProps = Pick<ComboboxProps, "unstyled" | "shadow"> & { size?: ComboboxProps["size"] | number };

// Options get the 32px Dogy geometry at xs and sm; larger sizes keep Mantine's.
export function isDogyCompactSize(size: DogyComboboxProps["size"]) {
  return size === undefined || size === "xs" || size === "sm";
}

// Dropdown parts shared by every select-like component; props are the Combobox's.
export function dogyComboboxClassNames({ unstyled, size, shadow }: DogyComboboxProps) {
  if (unstyled) return {};
  const compact = isDogyCompactSize(size);
  return {
    dropdown: cx(classes.dropdown, RING_SHADOWS.has(shadow) && classes.ringShadow),
    option: cx(classes.option, compact && classes.compactOption),
    groupLabel: cx(classes.groupLabel, compact && classes.compactGroupLabel),
    empty: cx(classes.empty, compact && classes.compactEmpty),
  };
}

// Select-like components pass their comboboxProps to Combobox, whose defaults merge per key.
export const comboboxTheme = Combobox.extend({
  defaultProps: {
    shadow: DOGY_DROPDOWN_SHADOW,
    radius: "var(--dds-radius-panel)",
    offset: dogySelectDropdownOffset,
  },
  // Custom comboboxes only; Select and the others style the dropdown under their own names.
  classNames: (_theme, props) =>
    props.unstyled ? {} : { ...dogyComboboxClassNames(props), search: classes.search },
});

export const selectTheme = Select.extend({
  defaultProps: { checkIconPosition: "right" },
  classNames: (_theme, props) => dogyComboboxClassNames(props),
});

export const multiSelectTheme = MultiSelect.extend({
  defaultProps: { checkIconPosition: "right" },
  classNames: (_theme, props) => (props.unstyled ? {} : { ...dogyComboboxClassNames(props), pill: classes.pill }),
});

export const autocompleteTheme = Autocomplete.extend({
  classNames: (_theme, props) => dogyComboboxClassNames(props),
});

export const tagsInputTheme = TagsInput.extend({
  classNames: (_theme, props) => (props.unstyled ? {} : { ...dogyComboboxClassNames(props), pill: classes.pill }),
});

export const comboboxChevronTheme = ComboboxChevron.extend({
  classNames: (_theme, props) => (props.unstyled ? {} : { chevron: classes.chevron }),
});
