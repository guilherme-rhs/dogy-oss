import headerControls from "@/components/layouts/global/header-controls.module.css";
import { useState, type CSSProperties } from "react";
import {
  Button,
  Group,
  Skeleton,
  Modal,
  Progress,
  SegmentedControl,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import {
  IconArrowRight,
  IconFileDescription,
  IconPlus,
} from "@tabler/icons-react";
import { Link, useSearchParams } from "react-router-dom";
import { PageListIcon } from "@/components/common/page-list-icon";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { ProjectDetails } from "@/features/dogy/components/project-details";
import {
  ProjectIcon,
  projectColor,
} from "@/features/dogy/components/project-icon";
import { ExampleBadge } from "@/features/dogy/components/small-parts";
import {
  Project,
  useCreateProject,
  useProjects,
} from "@/features/dogy/dogy-api";
import { rootIconImage } from "@/features/dogy/page-icon-image/page-icon-image";
import { useCurrentSpace } from "@/features/dogy/space-modules";
import { useRefreshPageTree } from "@/features/dogy/work/use-refresh-page-tree";
import { useGetRootSidebarPagesQuery } from "@/features/page/queries/page-query";
import classes from "@/features/dogy/dogy.module.css";

export default function Projects() {
  const { space, canEdit } = useCurrentSpace();
  const { data: projects = [], isPending, isError } = useProjects(space.id);
  const [params, setParams] = useSearchParams();
  const [creating, setCreating] = useState(false);
  const open = projects.find((p) => p.id === params.get("projeto"));

  if (open) {
    return (
      <>
        <DocumentTitle title={`${open.name} - Projetos - ${space.name}`} />
        <ProjectDetails
          key={open.id}
          project={open}
          spaceId={space.id}
          spaceSlug={space.slug}
          readOnly={!canEdit}
          onClose={() => setParams({}, { replace: true })}
        />
      </>
    );
  }

  return (
    <div className={classes.projectPage}>
      <DocumentTitle title={`Projetos - ${space.name}`} />
      <Group justify="space-between" className={`${classes.projectHeading} ${headerControls.controls}`}>
        <Title order={1}>Projetos</Title>
        {canEdit && (
          <Button
            variant="default"
            leftSection={<IconPlus size={16} />}
            onClick={() => setCreating(true)}
          >
            Novo projeto
          </Button>
        )}
      </Group>

      {params.has("projeto") && !isPending && !isError && (
        <Text c="dimmed" mb="sm">
          Projeto indisponível neste espaço.
        </Text>
      )}
      {isError ? (
        <Text c="red">Não foi possível carregar os projetos.</Text>
      ) : isPending ? (
        <div
          className={classes.projectGrid}
          role="status"
          aria-label="Carregando projetos"
        >
          <Skeleton height={270} radius="lg" />
        </div>
      ) : projects.length === 0 ? (
        <Text c="dimmed">
          Nenhum projeto ainda. Um projeto junta os módulos, as tarefas e os
          documentos de uma página do primeiro nível.
        </Text>
      ) : (
        <div className={classes.projectGrid}>
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              spaceSlug={space.slug}
              onOpen={() => setParams({ projeto: project.id })}
            />
          ))}
        </div>
      )}

      {creating && (
        <NewProjectModal
          spaceId={space.id}
          taken={projects.map((p) => p.pageId)}
          onClose={() => setCreating(false)}
          onCreated={(project) => {
            setCreating(false);
            setParams({ projeto: project.id });
          }}
        />
      )}
    </div>
  );
}

function ProjectCard({
  project,
  spaceSlug,
  onOpen,
}: {
  project: Project;
  spaceSlug: string;
  onOpen: () => void;
}) {
  const current = project.features.find(
    (feature) => feature.id === project.currentFeatureId,
  );
  return (
    <article
      className={classes.projectCard}
      style={{ "--project-color": projectColor(project) } as CSSProperties}
    >
      <div className={classes.projectContent}>
        <Group gap={12} wrap="nowrap" align="center">
          <span className={classes.projectIconTile}>
            <ProjectIcon project={project} size={24} />
          </span>
          <div className={classes.projectIdentity}>
            <Text component="h2" fw={700} lineClamp={2}>
              {project.name}
            </Text>
            <Text size="sm" c="dimmed" lineClamp={1}>
              {project.ownerName || "Sem responsável"}
            </Text>
          </div>
          <ExampleBadge show={project.isExample} />
        </Group>
        <div>
          <Group justify="space-between" mb={8}>
            <Text size="sm" c="dimmed">
              {project.done} de {project.total} concluídos
            </Text>
            <Text size="sm" fw={700}>
              {project.percent}%
            </Text>
          </Group>
          <Progress
            value={project.percent}
            color="var(--project-color)"
            size={7}
            aria-label={`Progresso de ${project.name}`}
          />
        </div>
        <div>
          <Text size="xs" c="dimmed">
            Módulo atual
          </Text>
          <Text size="sm" fw={600} lineClamp={1}>
            {current?.name ?? "Nenhum em andamento"}
          </Text>
        </div>
        {project.summary && (
          <Text
            size="sm"
            c="dimmed"
            lineClamp={2}
            className={classes.projectSummary}
          >
            {project.summary}
          </Text>
        )}
      </div>
      <Group justify="space-between" gap={4} className={classes.projectActions}>
        {project.pageSlugId && (
          <Button
            component={Link}
            to={`/s/${spaceSlug}/p/${project.pageSlugId}`}
            variant="subtle"
            color="gray"
            size="xs"
            leftSection={<IconFileDescription size={16} />}
            aria-label={`Documentos de ${project.name}`}
          >
            Documentos
          </Button>
        )}
        <Button
          variant="subtle"
          color="gray"
          size="xs"
          ml="auto"
          className={classes.openProject}
          rightSection={<IconArrowRight size={16} />}
          aria-label={`Ver projeto ${project.name}`}
          onClick={onOpen}
        >
          Ver projeto
        </Button>
      </Group>
    </article>
  );
}

function NewProjectModal({
  spaceId,
  taken,
  onClose,
  onCreated,
}: {
  spaceId: string;
  taken: (string | null)[];
  onClose: () => void;
  onCreated: (project: Project) => void;
}) {
  const [mode, setMode] = useState<"nova" | "existente">("nova");
  const [name, setName] = useState("");
  const [pageId, setPageId] = useState<string | null>(null);
  const [ownerName, setOwnerName] = useState("");
  const [summary, setSummary] = useState("");
  const createProject = useCreateProject();
  const refreshTree = useRefreshPageTree(spaceId);
  const { data: rootPages } = useGetRootSidebarPagesQuery(
    { spaceId },
    mode === "existente",
  );
  const freePages = (rootPages?.pages ?? [])
    .flatMap((page) => page.items)
    .filter((page) => !taken.includes(page.id));

  const ready = mode === "nova" ? name.trim() !== "" : !!pageId;
  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!ready) return;
    try {
      const project = await createProject.mutateAsync({
        spaceId,
        ...(mode === "nova" ? { name: name.trim() } : { pageId }),
        ownerName: ownerName.trim() || null,
        summary: summary.trim() || null,
      });
      refreshTree();
      onCreated(project);
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <Modal opened onClose={onClose} title="Novo projeto">
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <SegmentedControl
            value={mode}
            onChange={(value) => setMode(value as "nova" | "existente")}
            data={[
              { value: "nova", label: "Criar página" },
              { value: "existente", label: "Usar página existente" },
            ]}
          />
          {mode === "nova" ? (
            <TextInput
              label="Nome"
              description="Vira uma página no primeiro nível do espaço."
              data-autofocus
              maxLength={200}
              value={name}
              onChange={(event) => setName(event.currentTarget.value)}
            />
          ) : (
            <Select
              label="Página"
              description="Uma página do primeiro nível. O projeto usa o nome, o ícone e a cor dela."
              searchable
              data={freePages.map((page) => ({
                value: page.id,
                label: page.title || "Sem título",
              }))}
              renderOption={({ option }) => {
                const page = freePages.find(({ id }) => id === option.value);
                return (
                  <Group gap="xs" wrap="nowrap">
                    <PageListIcon
                      icon={page?.icon}
                      iconImage={page && rootIconImage(page)}
                      isBase={page?.isBase}
                    />
                    <Text size="sm" truncate>
                      {option.label}
                    </Text>
                  </Group>
                );
              }}
              value={pageId}
              onChange={(value) => setPageId(value as string | null)}
              nothingFoundMessage="Nenhuma página livre"
            />
          )}
          <TextInput
            label="Responsável"
            maxLength={80}
            value={ownerName}
            onChange={(event) => setOwnerName(event.currentTarget.value)}
          />
          <Textarea
            label="Resumo"
            autosize
            minRows={2}
            maxRows={6}
            maxLength={2000}
            value={summary}
            onChange={(event) => setSummary(event.currentTarget.value)}
          />
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={!ready}
            loading={createProject.isPending}
          >
            Criar projeto
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
