import { ThemeIcon } from "@mantine/core";
import {
  IconFileDescription,
  IconFolder,
  IconFolderOpen,
  IconTable,
} from "@tabler/icons-react";

type Props = {
  icon?: string | null;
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
}: Omit<Props, "icon">) {
  const Icon = isBase
    ? IconTable
    : isFolder
      ? isOpen
        ? IconFolderOpen
        : IconFolder
      : IconFileDescription;
  return <Icon size={18} style={color ? { color } : undefined} />;
}

export function PageListIcon({ icon, isBase, isFolder, color }: Props) {
  if (icon) {
    return <>{icon}</>;
  }
  return (
    <ThemeIcon variant="transparent" color="gray" size={18}>
      <DefaultPageIcon isBase={isBase} isFolder={isFolder} color={color} />
    </ThemeIcon>
  );
}
