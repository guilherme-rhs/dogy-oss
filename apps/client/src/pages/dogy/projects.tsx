import { useState } from "react";
import {
  Button,
  Group,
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
import { IconPlus } from "@tabler/icons-react";
import { useSearchParams } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { ProjectPanel } from "@/features/dogy/components/project-panel";
import {
  ProjectIcon,
  projectColor,
} from "@/features/dogy/components/project-icon";
import { ExampleBadge } from "@/features/dogy/components/small-parts";
import { Project, useCreateProject, useProjects } from "@/features/dogy/dogy-api";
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

  return (
    <div className={classes.page}>
      <DocumentTitle title={`Projetos - ${space.name}`} />
      <Group justify="space-between" mb="md">
        <Title order={1} className={classes.title}>
          Projetos{" "}
          <Text span size="sm" c="dimmed">
            {projects.length} {projects.length === 1 ? "projeto" : "projetos"}
          </Text>
        </Title>
        {canEdit && (
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => setCreating(true)}
          >
            Novo projeto
          </Button>
        )}
      </Group>

      {isError ? (
        <Text c="red">Não foi possível carregar os projetos.</Text>
      ) : isPending ? null : projects.length === 0 ? (
        <Text c="dimmed">
          Nenhum projeto ainda. Um projeto junta as features, as tarefas e os
          documentos de uma página do primeiro nível.
        </Text>
      ) : (
        <div className={classes.projectGrid}>
          {projects.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onOpen={() => setParams({ projeto: project.id })}
            />
          ))}
        </div>
      )}

      {open && (
        <ProjectPanel
          key={open.id}
          project={open}
          spaceId={space.id}
          spaceSlug={space.slug}
          readOnly={!canEdit}
          onClose={() => setParams({}, { replace: true })}
        />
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
  onOpen,
}: {
  project: Project;
  onOpen: () => void;
}) {
  const current = project.features.find(
    (f) => f.id === project.currentFeatureId,
  );
  return (
    <button
      type="button"
      className={classes.projectCard}
      style={{ "--project-color": projectColor(project) } as React.CSSProperties}
      onClick={onOpen}
    >
      <Group gap="xs" wrap="nowrap">
        <ProjectIcon project={project} size={22} />
        <Text fw={600} lineClamp={1} style={{ flex: 1 }}>
          {project.name}
        </Text>
        <ExampleBadge show={project.isExample} />
      </Group>
      <div>
        <Group justify="space-between" mb={4}>
          <Text size="xs" c="dimmed">
            {project.done} de {project.total} concluídos
          </Text>
          <Text size="xs" fw={600}>
            {project.percent}%
          </Text>
        </Group>
        <Progress
          value={project.percent}
          color="var(--project-color)"
          size="sm"
          aria-label={`${project.percent}% concluído`}
        />
      </div>
      <Stack gap={2}>
        <Text size="sm">
          <Text span c="dimmed" size="sm">
            Responsável:{" "}
          </Text>
          {project.ownerName || "ninguém ainda"}
        </Text>
        <Text size="sm" lineClamp={1}>
          <Text span c="dimmed" size="sm">
            Feature atual:{" "}
          </Text>
          {current?.name ?? "nenhuma em andamento"}
        </Text>
      </Stack>
      {project.summary && (
        <Text size="sm" c="dimmed" lineClamp={3} className={classes.projectSummary}>
          {project.summary}
        </Text>
      )}
    </button>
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
  const pageOptions = (rootPages?.pages ?? [])
    .flatMap((page) => page.items)
    .filter((page) => !taken.includes(page.id))
    .map((page) => ({
      value: page.id,
      label: `${page.icon ? `${page.icon} ` : ""}${page.title || "Sem título"}`,
    }));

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
              data={pageOptions}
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
          <Button type="submit" disabled={!ready} loading={createProject.isPending}>
            Criar projeto
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
