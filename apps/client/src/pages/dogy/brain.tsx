import { useMemo, useState } from "react";
import {
  Button,
  Chip,
  Group,
  Modal,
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
} from "@/features/dogy/dogy-api";
import {
  GENERAL_BRAIN_URL,
  useCurrentSpace,
} from "@/features/dogy/space-modules";
import { ENTITIES, ENTITY_TYPES } from "@/features/dogy/dogy-labels";
import classes from "@/features/dogy/dogy.module.css";

export default function Brain() {
  const { space, canEdit } = useCurrentSpace();
  const [params, setParams] = useSearchParams();
  const { data: graph, isError } = useGraph(space.id);
  const { data: contexts = [] } = useContexts(space.id);
  const navigate = useNavigate();
  const [types, setTypes] = useState<string[]>(ENTITY_TYPES);
  const [creating, setCreating] = useState(false);
  const selected = graph?.nodes.find(({ id }) => id === params.get("foco"));
  const description = contexts.find(
    ({ id }) => id === selected?.id,
  )?.description;

  const linkTo = (node: GraphNode) =>
    node.spaceId === space.id ? `?foco=${node.id}` : node.url;

  const shown = useMemo(() => {
    if (!graph) return null;
    const nodes = graph.nodes.filter((node) => types.includes(node.type));
    const ids = new Set(nodes.map((node) => node.id));
    const edges = graph.edges.filter(
      (edge) => ids.has(edge.sourceId) && ids.has(edge.targetId),
    );
    return { nodes, edges };
  }, [graph, types]);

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
      <Group justify="space-between" mb="md">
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
              leftSection={<IconPlus size={16} />}
              onClick={() => setCreating(true)}
            >
              Novo contexto
            </Button>
          )}
        </Group>
      </Group>

      <MapOptions label="Filtros">
        <Chip.Group multiple value={types} onChange={setTypes}>
          <Group gap="xs">
            {ENTITY_TYPES.map((type) => (
              <Chip
                key={type}
                value={type}
                size="sm"
                variant="outline"
                color="teal.8"
              >
                {ENTITIES[type].plural} (
                {graph?.nodes.filter((node) => node.type === type).length ?? 0})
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
              onSelect={(node) => setParams({ foco: node.id })}
              onOpen={(node) => navigate(node.url)}
            />
          ) : (
            <EmptyState
              icon={IconAffiliate}
              title="Nada para mostrar"
              description="Crie documentos, tarefas ou reuniões e ligue uns aos outros."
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
                  onClick={() => setParams({})}
                >
                  Ver todos os contextos
                </Button>
              </Stack>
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
