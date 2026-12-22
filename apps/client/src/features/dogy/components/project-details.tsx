import { PageSymbol } from "@/components/common/page-symbol";
import { useState } from "react";
import {
  ActionIcon,
  Anchor,
  Button,
  Group,
  Progress,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import {
  IconArrowLeft,
  IconChevronRight,
  IconExternalLink,
  IconFileText,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import {
  Feature,
  Project,
  WorkItem,
  useCreateFeature,
  useDeleteFeature,
  useDeleteProject,
  useItems,
  useProjectDocs,
  useUpdateProject,
} from "../dogy-api";
import { TYPES, PRIORITIES } from "../dogy-labels";
import { columnLabel } from "../work/board-columns";
import { buildDocTree, DocNode } from "../work/doc-tree";
import { sortItems } from "../work/work-filters";
import { featureGroup, FEATURE_GROUPS } from "../work/feature-group";
import { useRefreshPageTree } from "../work/use-refresh-page-tree";
import { ProjectIcon, projectColor } from "./project-icon";
import { ExampleBadge, ItemTypeIcon } from "./small-parts";
import classes from "../dogy.module.css";

interface Props {
  project: Project;
  spaceId: string;
  spaceSlug: string;
  readOnly: boolean;
  onClose: () => void;
}

export function ProjectDetails({
  project,
  spaceId,
  spaceSlug,
  readOnly,
  onClose,
}: Props) {
  const {
    data: items = [],
    isPending: itemsPending,
    isError: itemsError,
  } = useItems(spaceId);
  const {
    data: docs = [],
    isPending: docsPending,
    isError: docsError,
  } = useProjectDocs(project.id);
  const updateProject = useUpdateProject();
  const deleteProject = useDeleteProject();
  const createFeature = useCreateFeature();
  const deleteFeature = useDeleteFeature();
  const refreshTree = useRefreshPageTree(spaceId);
  const [ownerName, setOwnerName] = useState(project.ownerName ?? "");
  const [summary, setSummary] = useState(project.summary ?? "");
  const [featureName, setFeatureName] = useState("");

  const work = sortItems(
    items.filter((item) => item.projectId === project.id),
    "status",
  );
  const workByFeature = new Map<string, WorkItem[]>();
  for (const item of work) {
    if (!item.featureId) continue;
    const bucket = workByFeature.get(item.featureId) ?? [];
    bucket.push(item);
    workByFeature.set(item.featureId, bucket);
  }
  const modules = project.features.map((feature) => {
    const items = workByFeature.get(feature.id) ?? [];
    return { feature, items, group: featureGroup(feature, items) };
  });
  const featureIds = new Set(project.features.map(({ id }) => id));
  const unassigned = work.filter((item) => !featureIds.has(item.featureId));
  const tree = buildDocTree(docs);
  const pageUrl = (slugId: string) => `/s/${spaceSlug}/p/${slugId}`;
  const changed =
    ownerName.trim() !== (project.ownerName ?? "") ||
    summary.trim() !== (project.summary ?? "");

  const handleSave = () =>
    updateProject
      .mutateAsync({
        id: project.id,
        ownerName: ownerName.trim() || null,
        summary: summary.trim() || null,
      })
      .catch(() => undefined);

  const handleAddFeature = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!featureName.trim()) return;
    try {
      await createFeature.mutateAsync({
        projectId: project.id,
        name: featureName.trim(),
      });
      setFeatureName("");
      refreshTree();
    } catch {
      // The mutation shows the message.
    }
  };

  const handleDeleteFeature = async (feature: Feature) => {
    if (
      !window.confirm(
        `Excluir a feature "${feature.name}"? As tarefas ficam no projeto e a página continua no espaço.`,
      )
    )
      return;
    await deleteFeature.mutateAsync(feature.id).catch(() => undefined);
  };

  const handleDelete = async () => {
    if (
      !window.confirm(
        `Excluir o projeto "${project.name}"? As tarefas e as páginas continuam no espaço.`,
      )
    )
      return;
    try {
      await deleteProject.mutateAsync(project.id);
      onClose();
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <div
      className={classes.projectPage}
      style={
        { "--project-color": projectColor(project) } as React.CSSProperties
      }
    >
      <Button
        variant="subtle"
        color="gray"
        onClick={onClose}
        leftSection={<IconArrowLeft size={17} />}
        mb="sm"
      >
        Projetos
      </Button>

      <section
        className={classes.projectSurface}
        aria-labelledby="project-title"
      >
        <Group align="center" gap={12} wrap="nowrap">
          <span className={classes.projectIconTile}>
            <ProjectIcon project={project} size={24} />
          </span>
          <div className={classes.projectIdentity}>
            <Title order={1} id="project-title" size="h2">
              {project.name}
            </Title>
            <Text size="sm" c="dimmed">
              {project.ownerName || "Sem responsável"}
            </Text>
          </div>
          <ExampleBadge show={project.isExample} />
        </Group>
        {project.summary && (
          <Text className={classes.projectSummary} size="sm" mt="sm">
            {project.summary}
          </Text>
        )}
        <Group justify="space-between" my={8}>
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
          aria-label={`Progresso de ${project.name}`}
        />
        {!readOnly && (
          <details className={classes.projectSettings}>
            <summary>Editar responsável e resumo</summary>
            <form
              onSubmit={(event) => {
                event.preventDefault();
                if (changed) handleSave();
              }}
            >
              <Stack gap="xs" mt="sm">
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
                  maxRows={8}
                  maxLength={2000}
                  value={summary}
                  onChange={(event) => setSummary(event.currentTarget.value)}
                />
                <Group justify="space-between">
                  <Button
                    variant="subtle"
                    color="red"
                    onClick={handleDelete}
                    leftSection={<IconTrash size={16} />}
                  >
                    Excluir projeto
                  </Button>
                  <Button
                    type="submit"
                    disabled={!changed}
                    loading={updateProject.isPending}
                  >
                    Salvar
                  </Button>
                </Group>
              </Stack>
            </form>
          </details>
        )}
      </section>

      <div className={classes.projectDetailGrid}>
        <Stack gap="md">
          <Title order={2} size="h3">
            Módulos
          </Title>
          {!readOnly && (
            <form onSubmit={handleAddFeature}>
              <Group gap="xs">
                <TextInput
                  style={{ flex: "1 1 150px" }}
                  aria-label="Nome do novo módulo"
                  placeholder="Novo módulo"
                  maxLength={200}
                  value={featureName}
                  onChange={(event) =>
                    setFeatureName(event.currentTarget.value)
                  }
                />
                <Button
                  type="submit"
                  variant="light"
                  leftSection={<IconPlus size={16} />}
                  disabled={!featureName.trim()}
                  loading={createFeature.isPending}
                >
                  Adicionar
                </Button>
              </Group>
            </form>
          )}
          {itemsPending && (
            <Text role="status" size="sm" c="dimmed">
              Carregando trabalhos…
            </Text>
          )}
          {itemsError && (
            <Text role="alert" size="sm" c="red">
              Não foi possível carregar os trabalhos.
            </Text>
          )}
          {!itemsPending &&
            !itemsError &&
            FEATURE_GROUPS.map(({ id, label }) => {
              const entries = modules.filter(({ group }) => group === id);
              return (
                <details key={id} className={classes.projectGroup} open>
                  <summary>
                    <IconChevronRight
                      className={classes.projectChevron}
                      size={17}
                      aria-hidden
                    />
                    <Title order={3} size="h5">
                      {label}
                    </Title>
                    <Text component="span" size="xs" c="dimmed" ml="auto">
                      {entries.length}{" "}
                      {entries.length === 1 ? "módulo" : "módulos"}
                    </Text>
                  </summary>
                  {entries.length === 0 ? (
                    <Text size="sm" c="dimmed" pb="sm">
                      Nenhum módulo
                    </Text>
                  ) : (
                    <Stack gap="xs">
                      {entries.map(({ feature, items }) => (
                        <FeatureCard
                          key={feature.id}
                          feature={feature}
                          items={items}
                          spaceSlug={spaceSlug}
                          pageUrl={pageUrl}
                          onDelete={
                            readOnly
                              ? undefined
                              : () => handleDeleteFeature(feature)
                          }
                        />
                      ))}
                    </Stack>
                  )}
                </details>
              );
            })}
          {unassigned.length > 0 && (
            <section className={classes.projectSurface}>
              <Title order={3} size="h5" mb={8}>
                Trabalhos sem módulo
              </Title>
              <ProjectWorkList items={unassigned} spaceSlug={spaceSlug} />
            </section>
          )}
        </Stack>
        <aside
          className={classes.projectSurface}
          aria-labelledby="project-documents"
        >
          <Title order={2} size="h4" mb="xs" id="project-documents">
            Documentos
          </Title>
          {docsPending ? (
            <Text role="status" size="sm" c="dimmed">
              Carregando documentos…
            </Text>
          ) : docsError ? (
            <Text role="alert" size="sm" c="red">
              Não foi possível carregar os documentos.
            </Text>
          ) : tree ? (
            <ul className={classes.docTree}>
              <DocBranch node={tree} pageUrl={pageUrl} />
            </ul>
          ) : (
            <Text size="sm" c="dimmed">
              Sem página ligada ou sem acesso à página.
            </Text>
          )}
        </aside>
      </div>
    </div>
  );
}

function FeatureCard({
  feature,
  items,
  spaceSlug,
  pageUrl,
  onDelete,
}: {
  feature: Feature;
  items: WorkItem[];
  spaceSlug: string;
  pageUrl: (slugId: string) => string;
  onDelete?: () => void;
}) {
  const counts = new Map<WorkItem["type"], number>();
  for (const { type } of items) counts.set(type, (counts.get(type) ?? 0) + 1);
  const countLabels = [
    ["tarefa", "tarefas"],
    ["bug", "bugs"],
    ["melhoria", "melhorias"],
  ] as const;
  const countsText = countLabels.map(([type, plural]) => {
    const count = counts.get(type) ?? 0;
    return `${count} ${count === 1 ? TYPES[type].label.toLowerCase() : plural}`;
  });
  const owners = [
    ...new Set(
      items.flatMap(({ assigneeName }) =>
        assigneeName?.trim() ? [assigneeName.trim()] : [],
      ),
    ),
  ];
  return (
    <article className={classes.projectSurface}>
      <details className={classes.projectFeature}>
        <summary>
          <IconChevronRight
            className={classes.projectChevron}
            size={17}
            aria-hidden
          />
          <Text component="span" fw={700}>
            {feature.name}
          </Text>
          <Text component="span" size="sm" fw={700} ml="auto">
            {feature.percent}%
          </Text>
        </summary>
        <ProjectWorkList items={items} spaceSlug={spaceSlug} />
      </details>
      <Text size="xs" c="dimmed" mt={6}>
        {feature.done} de {feature.total} concluídos · {countsText.join(" · ")}
      </Text>
      <Text size="xs" c="dimmed" mt={4}>
        {owners.length ? owners.join(", ") : "Sem responsáveis"}
      </Text>
      <Progress
        mt="xs"
        size="xs"
        color="var(--project-color)"
        value={feature.percent}
        aria-label={`Progresso de ${feature.name}`}
      />
      {(feature.pageSlugId || onDelete) && (
        <Group justify="space-between" gap="xs" mt={4}>
          {feature.pageSlugId && (
            <Button
              component={Link}
              to={pageUrl(feature.pageSlugId)}
              size="xs"
              variant="subtle"
              color="gray"
              rightSection={<IconExternalLink size={14} />}
              aria-label={`Abrir página de ${feature.name}`}
            >
              Abrir página
            </Button>
          )}
          {onDelete && (
            <ActionIcon
              variant="subtle"
              color="gray"
              size={40}
              ml="auto"
              aria-label={`Excluir ${feature.name}`}
              onClick={onDelete}
            >
              <IconTrash size={16} />
            </ActionIcon>
          )}
        </Group>
      )}
    </article>
  );
}

function ProjectWorkList({
  items,
  spaceSlug,
}: {
  items: WorkItem[];
  spaceSlug: string;
}) {
  if (!items.length)
    return (
      <Text size="sm" c="dimmed">
        Nenhum trabalho neste módulo.
      </Text>
    );
  return (
    <Stack gap={4} mt="xs">
      {items.map((item) => (
        <Anchor
          key={item.id}
          component={Link}
          to={`/s/${spaceSlug}/gestao?item=${item.id}`}
          underline="never"
          c="inherit"
          className={classes.projectWorkRow}
        >
          <Group gap={6} wrap="nowrap">
            <ItemTypeIcon type={item.type} />
            <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
              DOG-{item.number}
            </Text>
            <Text size="sm">{item.title}</Text>
          </Group>
          <Group gap={8}>
            <Text size="xs" c="dimmed">
              {item.assigneeName || "Sem responsável"}
            </Text>
            <Text size="xs" c={PRIORITIES[item.priority].color}>
              {PRIORITIES[item.priority].label}
            </Text>
            <Text size="xs" c="dimmed">
              {columnLabel(item)}
            </Text>
          </Group>
        </Anchor>
      ))}
    </Stack>
  );
}

function DocBranch({
  node,
  pageUrl,
}: {
  node: DocNode;
  pageUrl: (slugId: string) => string;
}) {
  return (
    <li>
      <Link to={pageUrl(node.slugId)} className={classes.docLink}>
        {node.icon ? (
          <PageSymbol value={node.icon} />
        ) : (
          <IconFileText size={15} aria-hidden />
        )}
        <span>{node.title || "Sem título"}</span>
      </Link>
      {node.children.length > 0 && (
        <ul>
          {node.children.map((child) => (
            <DocBranch key={child.id} node={child} pageUrl={pageUrl} />
          ))}
        </ul>
      )}
    </li>
  );
}
