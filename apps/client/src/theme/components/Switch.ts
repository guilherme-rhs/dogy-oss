import { Switch } from "@mantine/core";
import cx from "clsx";
import { dogyColorVar } from "../css-variables";
import { isDogyToggleSize } from "./Checkbox";
import classes from "./Switch.module.css";

// The 34x20 track and 16px thumb at xs, sm and unsized; the thumb inset is Mantine's track label padding.
const DOGY_TRACK = {
  "--switch-width": "var(--dds-switch-width)",
  "--switch-height": "var(--dds-switch-height)",
  "--switch-thumb-size": "var(--dds-switch-thumb-size)",
  "--switch-track-label-padding": "var(--dds-switch-thumb-inset)",
};

export const switchTheme = Switch.extend({
  defaultProps: { withThumbIndicator: false },
  classNames: (_theme, props) =>
    props.unstyled
      ? {}
      : {
          root: cx(isDogyToggleSize(props.size) && classes.compact),
          input: classes.input,
          track: classes.track,
          thumb: classes.thumb,
          label: classes.label,
        },
  vars: (_theme, props) => ({
    root: {
      ...(isDogyToggleSize(props.size) && DOGY_TRACK),
      // Mantine's own default is the primary color, set in its stylesheet; a color prop keeps its value.
      "--switch-color": props.color ? undefined : dogyColorVar("accent", "var(--mantine-primary-color-filled)"),
    },
  }),
});
