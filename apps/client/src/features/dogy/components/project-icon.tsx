import { PageSymbol } from "@/components/common/page-symbol";
import { IconFolderFilled } from "@tabler/icons-react";
import { PageIconImage } from "../page-icon-image/page-icon-image-view";
import { pageColorVar, resolvePageColor } from "@/features/page/page-color";
import type { Project } from "../dogy-api";
import classes from "../dogy.module.css";

/** The color of a project: the one of its root page, as the sidebar shows it. */
export const projectColor = (project: Pick<Project, "color"> | { color?: string | null }) =>
  pageColorVar(resolvePageColor({ color: project.color, hasChildren: true }).color);

/** The icon of a project's root page: its picture, its emoji, or a folder. */
export function ProjectIcon({
  project,
  size = 18,
}: {
  project: Pick<Project, "icon" | "iconImage" | "color">;
  size?: number;
}) {
  const fallback = project.icon
    ? <PageSymbol value={project.icon} size={size} />
    : <IconFolderFilled size={size} />;
  return (
    <span
      className={classes.projectIcon}
      style={{ "--project-color": projectColor(project), width: size, height: size } as React.CSSProperties}
      aria-hidden
    >
      {project.iconImage ? (
        <PageIconImage src={project.iconImage} size={size} fallback={fallback} />
      ) : fallback}
    </span>
  );
}
