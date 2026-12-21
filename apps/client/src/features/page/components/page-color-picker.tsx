import { ColorSwatch, Tooltip, UnstyledButton } from "@mantine/core";
import { IconCheck, IconWand } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  PAGE_COLORS,
  PAGE_COLOR_LABELS,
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
        {value === null && <IconCheck size={14} className={classes.autoCheck} />}
      </UnstyledButton>
    </div>
  );
}
