import { PageSymbol } from "./page-symbol";
import { ThemeIcon } from "@mantine/core";
import { PageIconImage } from "@/features/dogy/page-icon-image/page-icon-image-view";
import {
  IconFileDescription,
  IconFolder,
  IconFolderOpen,
  IconTable,
} from "@tabler/icons-react";

type Props = {
  icon?: string | null;
  /** Dogy: picture icon of a top-level page (rootIconImage). */
  iconImage?: string | null;
  isBase?: boolean;
  /** Dogy: a page with subpages shows a folder. */
  isFolder?: boolean;
  isOpen?: boolean;
  /** Dogy: CSS color of the page (page-color.ts). */
  color?: string;
};

export function DefaultPageIcon({
  isBase,
  isFolder,
  isOpen,
  color,
}: Omit<Props, "icon" | "iconImage">) {
  const Icon = isBase
    ? IconTable
    : isFolder
      ? isOpen
        ? IconFolderOpen
        : IconFolder
      : IconFileDescription;
  return <Icon size={18} style={color ? { color } : undefined} />;
}

export function PageListIcon({
  icon,
  iconImage,
  isBase,
  isFolder,
  color,
}: Props) {
  const fallback = icon ? (
    <PageSymbol value={icon} color={color} />
  ) : (
    <ThemeIcon variant="transparent" color="gray" size={18}>
      <DefaultPageIcon isBase={isBase} isFolder={isFolder} color={color} />
    </ThemeIcon>
  );
  if (iconImage) {
    return <PageIconImage src={iconImage} fallback={fallback} />;
  }
  return fallback;
}
