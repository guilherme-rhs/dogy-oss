import headerControls from "@/components/layouts/global/header-controls.module.css";
import { useMemo, useState } from "react";
import {
  Button,
  Chip,
  Group,
  Modal,
  Select,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import clsx from "clsx";
import { IconAffiliate, IconPlus } from "@tabler/icons-react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { GraphView } from "@/features/dogy/components/graph-view";
import { NodeSummary } from "@/features/dogy/components/node-summary";
import {
  EntityIcon,
  ExampleBadge,
  MapOptions,
} from "@/features/dogy/components/small-parts";
import {
  Context,
  GraphNode,
  useContexts,
  useCreateContext,
  useGraph,
  useProjects,
} from "@/features/dogy/dogy-api";
import {
  GENERAL_BRAIN_URL,
  useCurrentSpace,
} from "@/features/dogy/space-modules";
import { ENTITIES, ENTITY_TYPES } from "@/features/dogy/dogy-labels";
import { filterBrainGraph } from "@/features/dogy/filter-brain-graph";
import classes from "@/features/dogy/dogy.module.css";

export default function Brain() {
  const { space, canEdit } = useCurrentSpace();
  const [params, setParams] = useSearchParams();
  const { data: graph, isError } = useGraph(space.id);
  const { data: projects = [] } = useProjects(space.id);
  const { data: contexts = [] } = useContexts(space.id);
  const navigate = useNavigate();
  const [types, setTypes] = useState<string[]>(ENTITY_TYPES);
  const [creating, setCreating] = useState(false);
  const projectId = params.get("projeto");
  const shown = useMemo(
    () => graph && filterBrainGraph(graph, types, projectId),
    [graph, types, projectId],
  );
  const selected = shown?.nodes.find(({ id }) => id === params.get("foco"));
  const setFocus = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("foco", id);
    else next.delete("foco");
    setParams(next);
  };
  const setProject = (id: string | null) => {
    const next = new URLSearchParams(params);
    if (id) next.set("projeto", id);
    else next.delete("projeto");
    next.delete("foco");
    setParams(next);
  };
  const description = contexts.find(
    ({ id }) => id === selected?.id,
  )?.description;

  const linkTo = (node: GraphNode) =>
    node.spaceId === space.id && (!projectId || node.projectId === projectId)
      ? `?${new URLSearchParams({
          foco: node.id,
          ...(projectId ? { projeto: projectId } : {}),
        })}`
      : node.spaceId === space.id
        ? `?foco=${node.id}`
        : node.url;

  // The address of the old view of all spaces
  if (params.get("todos") === "1") {
    const focus = params.get("foco");
    return (
      <Navigate
        to={focus ? `${GENERAL_BRAIN_URL}?foco=${focus}` : GENERAL_BRAIN_URL}
        replace
      />
    );
  }

  return (
    <div className={classes.page}>
      <DocumentTitle title={`Cérebro - ${space.name}`} />
      <Group justify="space-between" className={headerControls.controls} mb="md">
        <Title order={1} className={classes.title}>
          Cérebro
        </Title>
        <Group gap="sm">
          <Button
            component={Link}
            to={GENERAL_BRAIN_URL}
            variant="default"
            leftSection={<IconAffiliate size={16} />}
          >
            Todos os espaços
          </Button>
          {canEdit && (
            <Button
              variant="default"
            leftSection={<IconPlus size={16} />}
              onClick={() => setCreating(true)}
            >
              Novo contexto
            </Button>
          )}
        </Group>
      </Group>

      <Select
        label="Projeto"
        placeholder="Todos os projetos"
        data={projects.map(({ id, name }) => ({ value: id, label: name }))}
        value={projectId}
        onChange={setProject}
        searchable
        clearable
        nothingFoundMessage="Nenhum projeto encontrado"
        w={{ base: "100%", sm: 280 }}
        mb="sm"
      />
      <MapOptions label="Filtros">
        <Chip.Group multiple value={types} onChange={setTypes}>
          <Group gap="xs">
            {ENTITY_TYPES.map((type) => (
              <Chip
                key={type}
                value={type}
                size="sm"
                variant="outline"
                color="gray"
              >
                {ENTITIES[type].plural} (
                {graph?.nodes.filter(
                  (node) =>
                    node.type === type &&
                    (!projectId || node.projectId === projectId),
                ).length ?? 0}
                )
              </Chip>
            ))}
            {shown && (
              <Text size="sm" c="dimmed">
                {shown.edges.length} ligações
              </Text>
            )}
          </Group>
        </Chip.Group>
      </MapOptions>

      {isError && <Text c="red">Não foi possível carregar o grafo.</Text>}
      {shown && (
        <div className={classes.brain}>
          {shown.nodes.length > 0 ? (
            <GraphView
              graph={shown}
              selectedId={selected?.id}
              onSelect={(node) => setFocus(node.id)}
              onOpen={(node) => navigate(node.url)}
            />
          ) : (
            <EmptyState
              icon={IconAffiliate}
              title="Nada para mostrar"
              description={
                projectId
                  ? "Nenhum item corresponde aos filtros deste projeto."
                  : "Crie documentos, tarefas ou reuniões e ligue uns aos outros."
              }
            />
          )}
          <aside
            className={clsx(classes.panel, classes.brainPanel)}
            aria-label="Item escolhido"
          >
            {selected ? (
              <Stack gap="sm">
                <NodeSummary
                  node={selected}
                  description={description}
                  spaceId={space.id}
                  readOnly={!canEdit}
                  linkTo={linkTo}
                />
                <Button
                  variant="default"
                  size="xs"
                  onClick={() => setFocus(null)}
                >
                  Limpar seleção
                </Button>
              </Stack>
            ) : projectId ? (
              <Text size="sm" c="dimmed">
                Selecione um item do projeto no mapa.
              </Text>
            ) : (
              <ContextList contexts={contexts} />
            )}
          </aside>
        </div>
      )}

      {creating && (
        <ContextModal
          spaceId={space.id}
          onClose={() => setCreating(false)}
          onCreated={({ id }) => setParams({ foco: id })}
        />
      )}
    </div>
  );
}

function ContextList({ contexts }: { contexts: Context[] }) {
  return (
    <Stack gap="sm">
      <Title order={2} className={classes.sectionTitle}>
        Contextos
      </Title>
      <Text size="sm" c="dimmed">
        Um contexto junta documentos, tarefas e reuniões do mesmo assunto.
      </Text>
      {contexts.map((context) => (
        <Group key={context.id} gap="xs" wrap="nowrap">
          <EntityIcon type="context" />
          <Text
            component={Link}
            to={`?foco=${context.id}`}
            className={classes.tallLink}
            size="sm"
            fw={500}
            c="inherit"
          >
            {context.name}
          </Text>
          <ExampleBadge show={context.isExample} />
        </Group>
      ))}
    </Stack>
  );
}

function ContextModal({
  spaceId,
  onClose,
  onCreated,
}: {
  spaceId: string;
  onClose: () => void;
  onCreated: (context: Context) => void;
}) {
  const createContext = useCreateContext();
  const form = useForm({
    initialValues: { name: "", description: "" },
    validate: {
      name: (value) => (value.trim() ? null : "Dê um nome ao contexto"),
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    try {
      onCreated(await createContext.mutateAsync({ ...values, spaceId }));
      onClose();
    } catch {
      // The mutation shows the message.
    }
  });

  return (
    <Modal opened onClose={onClose} title="Novo contexto">
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <TextInput
            label="Nome"
            data-autofocus
            maxLength={80}
            {...form.getInputProps("name")}
          />
          <Textarea
            label="Descrição"
            autosize
            minRows={2}
            maxLength={2000}
            {...form.getInputProps("description")}
          />
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={form.submitting}>
            Criar contexto
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
