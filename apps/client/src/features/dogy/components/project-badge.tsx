import { Link } from "react-router-dom";
import { useProjectOfPage } from "../dogy-api";
import { ProjectIcon, projectColor } from "./project-icon";
import classes from "../dogy.module.css";

/** On a page of a project: the project it belongs to, one click away. */
export function ProjectBadge({
  pageId,
  spaceSlug,
}: {
  pageId: string;
  spaceSlug: string;
}) {
  const { data } = useProjectOfPage(pageId);
  if (!data) return null;
  const { project, feature } = data;
  return (
    <div className="print-hide" style={{ marginBottom: 8 }}>
      <Link
        to={`/s/${spaceSlug}/projetos?projeto=${project.id}`}
        className={classes.projectBadge}
        style={{ "--project-color": projectColor(project) } as React.CSSProperties}
        title="Abrir o projeto"
      >
        <ProjectIcon project={project} size={14} />
        <span>
          Projeto: {project.name}
          {feature && ` › ${feature.name}`}
        </span>
      </Link>
    </div>
  );
}
