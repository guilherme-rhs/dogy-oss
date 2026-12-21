import { CSSProperties, ReactNode } from "react";
import { Text, UnstyledButton } from "@mantine/core";
import { Link } from "react-router-dom";
import { PageListIcon } from "@/components/common/page-list-icon";
import rowClasses from "@/components/ui/clickable-table-row.module.css";
import classes from "./page-list-entry.module.css";
import { pageColorVar, resolvePageColor } from "@/features/page/page-color";

type PageListEntryProps = {
  to: string;
  title: string;
  icon?: string | null;
  /** Dogy: picture icon of a top-level page (rootIconImage). */
  iconImage?: string | null;
  isBase?: boolean;
  meta: ReactNode;
  /** Dogy: page color data; the entry shows the color when given. */
  colorSource?: {
    color?: string | null;
    inheritedColor?: string | null;
    hasChildren?: boolean;
  };
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
};

export function PageListEntry({
  to,
  title,
  icon,
  iconImage,
  isBase,
  meta,
  colorSource,
  onMouseEnter,
  onMouseLeave,
}: PageListEntryProps) {
  const resolved = colorSource ? resolvePageColor(colorSource) : null;
  const color = resolved ? pageColorVar(resolved.color) : undefined;
  return (
    <div
      className={classes.entry}
      data-colored={color ? true : undefined}
      style={
        color ? ({ "--page-accent": color } as CSSProperties) : undefined
      }
    >
      <span className={classes.icon}>
        <PageListIcon
          icon={icon}
          iconImage={iconImage}
          isBase={isBase}
          isFolder={resolved?.kind === "folder"}
          color={color}
        />
      </span>
      <UnstyledButton
        className={rowClasses.link}
        component={Link}
        to={to}
        onMouseEnter={onMouseEnter}
        onMouseLeave={onMouseLeave}
      >
        <Text fw={500} size="sm" lineClamp={1}>
          {title}
        </Text>
      </UnstyledButton>
      {/* outside the link so links and cards in it never open the page */}
      <Text c="dimmed" size="xs" className={classes.meta}>
        {meta}
      </Text>
    </div>
  );
}
