import { PageSymbol } from "@/components/common/page-symbol";
import { useState } from "react";
import {
  ActionIcon,
  Anchor,
  Button,
  Divider,
  Drawer,
  Group,
  Progress,
  Stack,
  Text,
  Textarea,
  TextInput,
  Tooltip,
} from "@mantine/core";
import {
  IconExternalLink,
  IconFileText,
  IconPlus,
  IconTrash,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import {
  Feature,
  Project,
  useCreateFeature,
  useDeleteFeature,
  useDeleteProject,
  useItems,
  useProjectDocs,
  useUpdateProject,
} from "../dogy-api";
import { PRIORITIES } from "../dogy-labels";
import { columnLabel } from "../work/board-columns";
import { buildDocTree, DocNode } from "../work/doc-tree";
import { sortItems } from "../work/work-filters";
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

export function ProjectPanel({
  project,
  spaceId,
  spaceSlug,
  readOnly,
  onClose,
}: Props) {
  const { data: items = [] } = useItems(spaceId);
  const { data: docs = [] } = useProjectDocs(project.id);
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
    <Drawer
      opened
      onClose={onClose}
      position="right"
      size="lg"
      title={
        <Group gap="xs" wrap="nowrap">
          <ProjectIcon project={project} size={22} />
          <Text fw={600} lineClamp={1}>
            {project.name}
          </Text>
          <ExampleBadge show={project.isExample} />
        </Group>
      }
    >
      <Stack
        gap="md"
        style={{ "--project-color": projectColor(project) } as React.CSSProperties}
      >
        <div>
          <Group justify="space-between" mb={4}>
            <Text size="sm" c="dimmed">
              {project.done} de {project.total} concluídos
            </Text>
            <Text size="sm" fw={600}>
              {project.percent}%
            </Text>
          </Group>
          <Progress value={project.percent} color="var(--project-color)" />
        </div>

        <fieldset disabled={readOnly} className={classes.fields}>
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
          {!readOnly && changed && (
            <Group justify="flex-end">
              <Button size="xs" onClick={handleSave} loading={updateProject.isPending}>
                Salvar
              </Button>
            </Group>
          )}
        </fieldset>

        <Divider label="Features" labelPosition="left" />
        <Stack gap="xs">
          {project.features.length === 0 && (
            <Text size="sm" c="dimmed">
              Nenhuma feature. Cada feature vira uma subpágina do projeto.
            </Text>
          )}
          {project.features.map((feature) => (
            <div key={feature.id}>
              <Group justify="space-between" gap="xs" wrap="nowrap" mb={2}>
                <Group gap={6} wrap="nowrap" style={{ minWidth: 0 }}>
                  <Text size="sm" fw={500} lineClamp={1}>
                    {feature.name}
                  </Text>
                  {feature.id === project.currentFeatureId && (
                    <Text size="xs" c="orange">
                      atual
                    </Text>
                  )}
                </Group>
                <Group gap={4} wrap="nowrap">
                  <Text size="xs" c="dimmed">
                    {feature.done}/{feature.total} · {feature.percent}%
                  </Text>
                  {feature.pageSlugId && (
                    <Tooltip label="Abrir página">
                      <ActionIcon
                        component={Link}
                        to={pageUrl(feature.pageSlugId)}
                        variant="subtle"
                        color="gray"
                        size="sm"
                        aria-label={`Abrir página de ${feature.name}`}
                      >
                        <IconExternalLink size={14} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                  {!readOnly && (
                    <Tooltip label="Excluir feature">
                      <ActionIcon
                        variant="subtle"
                        color="red"
                        size="sm"
                        aria-label={`Excluir ${feature.name}`}
                        onClick={() => handleDeleteFeature(feature)}
                      >
                        <IconTrash size={14} />
                      </ActionIcon>
                    </Tooltip>
                  )}
                </Group>
              </Group>
              <Progress
                value={feature.percent}
                size="xs"
                color="var(--project-color)"
                aria-label={`${feature.name}: ${feature.percent}% concluído`}
              />
            </div>
          ))}
          {!readOnly && (
            <form onSubmit={handleAddFeature}>
              <Group gap="xs" wrap="nowrap">
                <TextInput
                  size="xs"
                  style={{ flex: 1 }}
                  aria-label="Nome da nova feature"
                  placeholder="Nova feature (módulo)"
                  maxLength={200}
                  value={featureName}
                  onChange={(event) => setFeatureName(event.currentTarget.value)}
                />
                <Button
                  size="xs"
                  type="submit"
                  variant="light"
                  leftSection={<IconPlus size={14} />}
                  disabled={!featureName.trim()}
                  loading={createFeature.isPending}
                >
                  Adicionar
                </Button>
              </Group>
            </form>
          )}
        </Stack>

        <Divider label="Documentos" labelPosition="left" />
        {tree ? (
          <ul className={classes.docTree}>
            <DocBranch node={tree} pageUrl={pageUrl} />
          </ul>
        ) : (
          <Text size="sm" c="dimmed">
            Sem página ligada, ou você não tem acesso a ela.
          </Text>
        )}

        <Divider label={`Trabalho (${work.length})`} labelPosition="left" />
        {work.length === 0 ? (
          <Text size="sm" c="dimmed">
            Nenhuma tarefa ligada a este projeto.
          </Text>
        ) : (
          <Stack gap={4}>
            {work.map((item) => {
              const feature = project.features.find(
                (f) => f.id === item.featureId,
              );
              return (
                <Anchor
                  key={item.id}
                  component={Link}
                  to={`/s/${spaceSlug}/gestao?item=${item.id}`}
                  underline="never"
                  c="inherit"
                  className={classes.docLink}
                >
                  <ItemTypeIcon type={item.type} />
                  <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                    DOG-{item.number}
                  </Text>
                  <Text size="sm" lineClamp={1} style={{ flex: 1 }}>
                    {item.title}
                    {feature && (
                      <Text span size="xs" c="dimmed">
                        {" "}
                        · {feature.name}
                      </Text>
                    )}
                  </Text>
                  <Text size="xs" c={PRIORITIES[item.priority].color}>
                    {PRIORITIES[item.priority].label}
                  </Text>
                  <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                    {columnLabel(item)}
                  </Text>
                </Anchor>
              );
            })}
          </Stack>
        )}

        {!readOnly && (
          <Group justify="flex-start" mt="md">
            <Button
              variant="subtle"
              color="red"
              leftSection={<IconTrash size={15} />}
              onClick={handleDelete}
            >
              Excluir projeto
            </Button>
          </Group>
        )}
      </Stack>
    </Drawer>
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
