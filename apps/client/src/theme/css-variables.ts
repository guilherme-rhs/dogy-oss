import { rem } from "@mantine/core";
import type {
  ConvertCSSVariablesInput,
  CSSVariablesResolver,
  MantineTheme,
} from "@mantine/core";
import {
  dogyCheckbox,
  dogyColors,
  dogyDarkColors,
  dogyDarkScale,
  dogyDarkShadows,
  dogyDarkStatusColors,
  dogyControlHeight,
  dogyField,
  dogyFocus,
  dogyFontFeatures,
  dogyFontStack,
  dogyIcon,
  dogyMantineDarkRemaps,
  dogyMantineRemaps,
  dogyMantineShadows,
  dogyMenu,
  dogyModal,
  dogyRadius,
  dogySearch,
  dogySegmented,
  dogySelect,
  dogySettingsRow,
  dogyShadows,
  dogySpacing,
  dogyStatusColors,
  dogyStatusPill,
  dogySwitch,
  dogyTable,
  dogyTag,
  dogyType,
} from "./tokens";

type CSSVariables = Record<`--${string}`, string>;

const kebab = (key: string) => key.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

export const dogyColorVar = (token: keyof typeof dogyColors, fallback: string) =>
  `var(--dds-${kebab(token)}, ${fallback})`;

function prefixed(
  prefix: string,
  values: Record<string, string | number>,
  format: (value: string | number) => string = String,
): CSSVariables {
  return Object.fromEntries(
    Object.entries(values).map(([key, value]) => [`--dds-${prefix}${kebab(key)}`, format(value)]),
  );
}

// Dogy tokens as CSS variables.
export function dogyCssVariables(theme: MantineTheme): ConvertCSSVariablesInput {
  const schemeVariables = (
    colors: Record<keyof typeof dogyColors, string>,
    statusColors: typeof dogyStatusColors,
    shadows: Record<keyof typeof dogyShadows, string>,
  ): CSSVariables => {
    const status: CSSVariables = {};
    for (const [color, { bg, text }] of Object.entries(statusColors)) {
      status[`--dds-status-${color}-bg`] = bg;
      status[`--dds-status-${color}-text`] = text;
    }
    return { ...prefixed("", colors), ...status, ...prefixed("shadow-", shadows) };
  };

  const type: CSSVariables = {};
  for (const [role, spec] of Object.entries(dogyType)) {
    const name = `--dds-${kebab(role)}` as const;
    type[`${name}-size`] = rem(spec.size);
    type[`${name}-weight`] = String(spec.weight);
    type[`${name}-line-height`] = String(spec.lineHeight);
    if (spec.letterSpacing) type[`${name}-letter-spacing`] = spec.letterSpacing;
  }

  return {
    variables: {
      "--dds-font-family": dogyFontStack,
      "--dds-font-features": dogyFontFeatures,
      // Body letter-spacing at the 14px body size, as a length so descendants inherit it unscaled.
      "--dds-body-tracking": rem(dogyType.body.size * parseFloat(dogyType.body.letterSpacing ?? "0")),
      ...type,
      ...prefixed("radius-", dogyRadius, rem),
      ...prefixed("space-", dogySpacing, rem),
      ...prefixed("focus-", dogyFocus, rem),
      ...prefixed("control-height-", dogyControlHeight, rem),
      "--dds-icon-stroke": String(dogyIcon.stroke),
      "--dds-icon-stroke-empty": String(dogyIcon.strokeEmpty),
      "--dds-icon-size": rem(dogyIcon.size),
      "--dds-icon-button-size": rem(dogyIcon.buttonSize),
      "--dds-field-padding-x": rem(dogyField.paddingX),
      "--dds-field-font-size-xs": rem(dogyField.fontSizeXs),
      "--dds-field-textarea-padding-y": rem(dogyField.textareaPaddingY),
      "--dds-field-textarea-line-height": String(dogyField.textareaLineHeight),
      "--dds-field-number-controls-width": rem(dogyField.numberControlsWidth),
      "--dds-field-number-chevron-size": rem(dogyField.numberChevronSize),
      ...prefixed("select-", dogySelect, rem),
      ...prefixed("search-", dogySearch, rem),
      ...prefixed("checkbox-", dogyCheckbox, rem),
      ...prefixed("switch-", dogySwitch, rem),
      "--dds-switch-thumb-inset": rem((dogySwitch.height - dogySwitch.thumbSize) / 2),
      ...prefixed("settings-row-", dogySettingsRow, rem),
      ...prefixed("modal-", dogyModal, rem),
      // A header with a one-line title: its padding, the 32px close button and the 1px border.
      "--dds-modal-header-height": rem(dogyModal.headerPadding * 2 + dogyIcon.buttonSize + 1),
      ...prefixed("table-", dogyTable, rem),
      ...prefixed("menu-", dogyMenu, rem),
      ...prefixed("status-pill-", dogyStatusPill, rem),
      ...prefixed("tag-", dogyTag, rem),
      ...prefixed("segmented-", dogySegmented, rem),
    },
    light: schemeVariables(dogyColors, dogyStatusColors, dogyShadows),
    dark: schemeVariables(dogyDarkColors, dogyDarkStatusColors, dogyDarkShadows),
  };
}

// Values for the Mantine semantic variables Dogy remaps.
export function mantineRemapVariables(
  colors: Record<keyof typeof dogyColors, string>,
  remaps: Record<string, keyof typeof dogyColors> = dogyMantineRemaps,
): CSSVariables {
  return Object.fromEntries(Object.entries(remaps).map(([name, token]) => [name, colors[token]]));
}

// Values for Mantine's xs to lg shadows. theme.shadows stays Mantine's.
export function mantineShadowVariables(shadows: Record<keyof typeof dogyShadows, string>): CSSVariables {
  return Object.fromEntries(
    Object.entries(dogyMantineShadows).map(([size, token]) => [`--mantine-shadow-${size}`, shadows[token]]),
  );
}

export function mantineDarkScaleVariables(): CSSVariables {
  return Object.fromEntries(dogyDarkScale.map((value, shade) => [`--mantine-color-dark-${shade}`, value]));
}

export function withDogyCssVariables(base: CSSVariablesResolver): CSSVariablesResolver {
  return (theme) => {
    const resolved = base(theme);
    const dogy = dogyCssVariables(theme);
    return {
      variables: { ...dogy.variables, ...resolved.variables },
      light: {
        ...dogy.light,
        ...resolved.light,
        ...mantineRemapVariables(dogyColors),
        ...mantineShadowVariables(dogyShadows),
      },
      dark: {
        ...dogy.dark,
        ...resolved.dark,
        ...mantineRemapVariables(dogyDarkColors),
        ...mantineRemapVariables(dogyDarkColors, dogyMantineDarkRemaps),
        ...mantineShadowVariables(dogyDarkShadows),
        ...mantineDarkScaleVariables(),
      },
    };
  };
}
