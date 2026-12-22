import { useState } from "react";
import {
  Button,
  ColorPicker,
  ColorSwatch,
  Stack,
  TextInput,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { IconCheck, IconWand } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  PAGE_COLORS,
  PAGE_COLOR_LABELS,
  isCustomPageColor,
  type PageColor,
  pageColorVar,
} from "@/features/page/page-color";
import classes from "./page-color-picker.module.css";

type Props = {
  value: string | null;
  onChange: (color: PageColor | null) => void;
};

/** Dogy: the colors of a page, plus "Automatic" (type or parent color). */
export function PageColorPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  const [customOpen, setCustomOpen] = useState(false);
  const [hex, setHex] = useState<string>(
    isCustomPageColor(value) ? value : "#4285F4",
  );
  const draft = isCustomPageColor(hex) ? hex : null;

  const apply = () => {
    if (draft) onChange(draft.toUpperCase() as PageColor);
  };

  const pick = (event: React.MouseEvent, color: PageColor | null) => {
    event.preventDefault();
    event.stopPropagation();
    onChange(color);
  };

  return (
    <div className={classes.picker} data-page-action>
      <div className={classes.grid} role="radiogroup" aria-label={t("Color")}>
        {PAGE_COLORS.map((color) => {
          const label = t(PAGE_COLOR_LABELS[color]);
          const selected = value === color;
          return (
            <Tooltip key={color} label={label} withinPortal openDelay={300}>
              <ColorSwatch
                component="button"
                type="button"
                role="radio"
                aria-checked={selected}
                aria-label={label}
                color={pageColorVar(color)}
                size={22}
                className={classes.swatch}
                onClick={(event: React.MouseEvent) => pick(event, color)}
              >
                {selected && <IconCheck size={14} color="white" stroke={3} />}
              </ColorSwatch>
            </Tooltip>
          );
        })}
      </div>
      <UnstyledButton
        className={classes.auto}
        role="radio"
        aria-checked={value === null}
        onClick={(event) => pick(event, null)}
      >
        <IconWand size={16} />
        <span>{t("Automatic")}</span>
        {value === null && (
          <IconCheck size={14} className={classes.autoCheck} />
        )}
      </UnstyledButton>
      <UnstyledButton
        className={classes.auto}
        type="button"
        aria-expanded={customOpen}
        onClick={(event) => {
          event.stopPropagation();
          setHex(isCustomPageColor(value) ? value : "#4285F4");
          setCustomOpen((open) => !open);
        }}
      >
        <ColorSwatch
          color={isCustomPageColor(value) ? value : "#4285F4"}
          size={16}
        />
        <span>{t("Custom page color")}</span>
        {isCustomPageColor(value) && (
          <IconCheck size={14} className={classes.autoCheck} />
        )}
      </UnstyledButton>
      {customOpen && (
        <Stack
          gap="xs"
          py="xs"
          onKeyDown={(event) => {
            if (event.key !== "Escape" && event.key !== "Tab")
              event.stopPropagation();
          }}
        >
          <ColorPicker
            format="hex"
            value={draft ?? "#4285F4"}
            onChange={setHex}
            fullWidth
            size="xs"
            hueLabel={t("Color hue")}
            saturationLabel={t("Color saturation")}
          />
          <TextInput
            label={t("Hex color")}
            placeholder="#RRGGBB"
            value={hex}
            onChange={(event) => setHex(event.currentTarget.value)}
            error={!draft && t("Use #RRGGBB")}
            autoCapitalize="characters"
            spellCheck={false}
            size="sm"
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.preventDefault();
                apply();
              }
            }}
          />
          <Button
            type="button"
            size="sm"
            mih={44}
            disabled={!draft}
            onClick={(event) => {
              event.stopPropagation();
              apply();
            }}
          >
            {t("Apply color")}
          </Button>
        </Stack>
      )}
    </div>
  );
}
