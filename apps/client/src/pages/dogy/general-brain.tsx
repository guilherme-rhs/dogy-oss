import headerControls from "@/components/layouts/global/header-controls.module.css";
import { useMemo, useRef } from "react";
import { Button, Chip, Group, Select, Stack, Text, Title } from "@mantine/core";
import { useMediaQuery } from "@mantine/hooks";
import clsx from "clsx";
import { IconAffiliate, IconSearch } from "@tabler/icons-react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  CustomAvatar,
  pickInitialsColor,
} from "@/components/ui/custom-avatar.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import {
  GraphView,
  MapEdge,
  MapNode,
  SpaceNode,
} from "@/features/dogy/components/graph-view";
import { NodeSummary } from "@/features/dogy/components/node-summary";
import { EntityIcon, MapOptions } from "@/features/dogy/components/small-parts";
import {
  EntityType,
  Graph,
  GraphNode,
  isUntitled,
  useContexts,
  useGraph,
} from "@/features/dogy/dogy-api";
import {
  ENTITIES,
  ENTITY_TYPES,
  formatMoment,
  fullName,
} from "@/features/dogy/dogy-labels";
import { getSpaceUrl } from "@/lib/config";
import classes from "@/features/dogy/dogy.module.css";

const EXTRA_TYPES = ENTITY_TYPES.filter((type) => type !== "doc");

const LEGEND: { kind: string; label: string }[] = [
  { kind: "espaco", label: "Página do espaço" },
  { kind: "subpagina", label: "Subpágina" },
  { kind: "ligacao", label: "Ligação" },
  { kind: "entre-espacos", label: "Ligação entre espaços" },
];

const plain = (text: string) =>
  text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

const countPages = (count: number) =>
  count === 1 ? "1 página" : `${count} páginas`;

/** The spaces as nodes, each tied to its pages that are not subpages. */
function buildMap(graph: Graph) {
  const spaces: SpaceNode[] = graph.spaces.map((space) => ({
    id: space.id,
    type: "space",
    label: space.name,
    url: getSpaceUrl(space.slug),
    spaceId: space.id,
    color: `var(--mantine-color-${pickInitialsColor(space.name).replace(".", "-")})`,
  }));
  const spaceIds = new Set(spaces.map(({ id }) => id));
  const content = graph.nodes.filter(({ spaceId }) => spaceIds.has(spaceId));
  const parents = new Map(
    graph.edges
      .filter(({ kind }) => kind === "subpagina")
      .map(({ sourceId, targetId }) => [targetId, sourceId]),
  );
  const edges: MapEdge[] = [
    ...content
      .filter(({ id, type }) => type === "doc" && !parents.has(id))
      .map(({ id, spaceId }) => ({
        sourceId: spaceId,
        targetId: id,
        kind: "espaco" as const,
      })),
    ...graph.edges,
  ];
  return { spaces, content, parents, edges };
}

export default function GeneralBrain() {
  const { data: graph, isError } = useGraph();
  const { data: contexts = [] } = useContexts();
  const navigate = useNavigate();
  const panelRef = useRef<HTMLElement>(null);
  const isNarrow = useMediaQuery("(max-width: 1000px)");
  const [params, setParams] = useSearchParams();
  const map = useMemo(() => graph && buildMap(graph), [graph]);

  const focusId = params.get("foco");
  const spaceFilter = map?.spaces.find(({ id }) => id === params.get("espaco"));
  const selectedSpace = map?.spaces.find(({ id }) => id === focusId);
  const selectedItem = map?.content.find(({ id }) => id === focusId);
  const shownTypes = params.get("mostrar") ?? "";
  const focusType = selectedItem?.type;

  const shown = useMemo(() => {
    if (!map) return null;
    const inSpace = ({ spaceId }: MapNode) =>
      !spaceFilter || spaceId === spaceFilter.id;
    const types = new Set(["doc", focusType, ...shownTypes.split(",")]);
    const spaces = map.spaces.filter(inSpace);
    const items = map.content.filter(
      (node) => types.has(node.type) && inSpace(node),
    );
    const nodes: MapNode[] = [...spaces, ...items];
    const ids = new Set(nodes.map(({ id }) => id));
    const edges = map.edges.filter(
      ({ sourceId, targetId }) => ids.has(sourceId) && ids.has(targetId),
    );
    return { items, nodes, edges };
  }, [map, spaceFilter, shownTypes, focusType]);

  const withParam = (changes: Record<string, string | undefined>) => {
    const next = new URLSearchParams(params);
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value);
      else next.delete(key);
    }
    return next;
  };
  // The choice can be in a space that the filter hides.
  const focusOn = (node: { id: string; spaceId: string }) =>
    withParam({
      foco: node.id,
      espaco: spaceFilter?.id === node.spaceId ? node.spaceId : undefined,
    });
  const linkTo = (node: { id: string; spaceId: string }) => `?${focusOn(node)}`;

  const handleSelect = (node: MapNode) => {
    setParams(focusOn(node));
    // On small screens the panel is under the map.
    if (isNarrow) {
      requestAnimationFrame(() =>
        panelRef.current?.scrollIntoView({
          behavior: "smooth",
          block: "nearest",
        }),
      );
    }
  };

  const handleTypes = (types: string[]) =>
    setParams(
      withParam({
        mostrar: types.join(","),
        foco:
          selectedItem &&
          selectedItem.type !== "doc" &&
          !types.includes(selectedItem.type)
            ? undefined
            : focusId,
      }),
      { replace: true },
    );

  const handleSpace = (id: string | null) => {
    const focusSpace = selectedItem?.spaceId ?? selectedSpace?.id;
    setParams(
      withParam({
        espaco: id ?? undefined,
        foco: !id || focusSpace === id ? focusId : undefined,
      }),
      { replace: true },
    );
  };

  return (
    <div className={classes.page}>
      <DocumentTitle title="Cérebro geral" />
      <Group justify="space-between" className={headerControls.controls} mb="md">
        <Title order={1} className={classes.title}>
          Cérebro geral
        </Title>
        <div className={classes.filters}>
          <Select
            aria-label="Buscar pelo nome"
            placeholder="Buscar pelo nome"
            leftSection={<IconSearch size={16} />}
            // A new key empties the field after each choice.
            key={focusId}
            searchable
            w={{ base: "100%", md: 240 }}
            limit={60}
            comboboxProps={{ width: 320, position: "bottom-start" }}
            nothingFoundMessage="Nada encontrado"
            value={null}
            filter={({ options, search, limit }) =>
              options
                .flatMap((group) => {
                  if (!("items" in group)) return [];
                  const items = group.items.filter(({ label }) =>
                    plain(label).includes(plain(search.trim())),
                  );
                  return items.length > 0 ? [{ ...group, items }] : [];
                })
                .slice(0, limit)
            }
            onChange={(id) => {
              const node = shown?.nodes.find((other) => other.id === id);
              if (node) handleSelect(node);
            }}
            data={(map?.spaces ?? [])
              .filter(({ id }) => !spaceFilter || id === spaceFilter.id)
              .map((space) => ({
                group: space.label,
                items: (shown?.nodes ?? [])
                  .filter(({ spaceId }) => spaceId === space.id)
                  .map((node) => ({
                    value: node.id,
                    label:
                      node.type === "space"
                        ? `Espaço ${node.label}`
                        : fullName(node),
                  })),
              }))}
          />
          <Select
            aria-label="Mostrar só um espaço"
            placeholder="Todos os espaços"
            clearable
            searchable
            w={{ base: "100%", md: 200 }}
            value={spaceFilter?.id ?? null}
            onChange={handleSpace}
            data={(map?.spaces ?? []).map(({ id, label }) => ({
              value: id,
              label,
            }))}
          />
        </div>
      </Group>

      <MapOptions label="Mostrar e legenda">
        <Chip.Group
          multiple
          value={EXTRA_TYPES.filter(
            (type) =>
              shownTypes.split(",").includes(type) || type === focusType,
          )}
          onChange={handleTypes}
        >
          <Group gap="xs">
            <Text size="sm" c="dimmed">
              Mostrar também:
            </Text>
            {EXTRA_TYPES.map((type) => (
              <Chip
                key={type}
                value={type}
                size="sm"
                variant="outline"
                color="gray"
              >
                {ENTITIES[type].plural} (
                {countIn(map?.content, type, spaceFilter)})
              </Chip>
            ))}
          </Group>
        </Chip.Group>
        <Group gap="md" aria-label="Legenda" role="group">
          {LEGEND.map(({ kind, label }) => (
            <span key={kind} className={classes.legend}>
              <svg width="30" height="6" aria-hidden>
                <line
                  className={classes.edge}
                  data-kind={kind}
                  x1="0"
                  y1="3"
                  x2="30"
                  y2="3"
                />
              </svg>
              {label}
            </span>
          ))}
        </Group>
      </MapOptions>

      {isError && <Text c="red">Não foi possível carregar o mapa.</Text>}
      {shown && map.spaces.length === 0 && (
        <EmptyState
          icon={IconAffiliate}
          title="Nenhum espaço para mostrar"
          description="Você ainda não participa de nenhum espaço."
        />
      )}
      {shown && map.spaces.length > 0 && (
        <div className={classes.brain}>
          <GraphView
            graph={shown}
            selectedId={focusId}
            onSelect={handleSelect}
            onOpen={(node) => navigate(node.url)}
          />
          <aside
            ref={panelRef}
            className={clsx(classes.panel, classes.brainPanel)}
            aria-label="Item escolhido"
          >
            <Stack gap="sm">
              {selectedSpace && (
                <SpaceSummary
                  space={selectedSpace}
                  content={map.content}
                  parents={map.parents}
                  linkTo={linkTo}
                />
              )}
              {selectedItem && (
                <NodeSummary
                  node={selectedItem}
                  description={
                    contexts.find(({ id }) => id === focusId)?.description
                  }
                  linkTo={linkTo}
                >
                  <SubpageList
                    page={selectedItem}
                    content={map.content}
                    parents={map.parents}
                    linkTo={linkTo}
                  />
                </NodeSummary>
              )}
              {!selectedSpace && !selectedItem && (
                <>
                  <Title order={2} className={classes.sectionTitle}>
                    Espaços
                  </Title>
                  <Text size="sm" c="dimmed">
                    Escolha um espaço ou uma página no mapa.
                  </Text>
                  <ul className={classes.tree}>
                    {map.spaces
                      .filter(({ id }) => !spaceFilter || id === spaceFilter.id)
                      .map((space) => (
                        <li key={space.id}>
                          <Link to={linkTo(space)} className={classes.treeLink}>
                            <SpaceAvatar name={space.label} size={24} />
                            <span style={{ flex: 1 }}>{space.label}</span>
                            <Text span size="xs" c="dimmed">
                              {countPages(countIn(map.content, "doc", space))}
                            </Text>
                          </Link>
                        </li>
                      ))}
                  </ul>
                </>
              )}
              {(selectedSpace || selectedItem) && (
                <Button
                  variant="default"
                  size="xs"
                  onClick={() => setParams(withParam({ foco: undefined }))}
                >
                  Ver todos os espaços
                </Button>
              )}
            </Stack>
          </aside>
        </div>
      )}
    </div>
  );
}

const countIn = (
  content: GraphNode[] | undefined,
  type: EntityType,
  space?: SpaceNode,
) =>
  content?.filter(
    (node) => node.type === type && (!space || node.spaceId === space.id),
  ).length ?? 0;

function SpaceAvatar({ name, size }: { name: string; size: number }) {
  return (
    <CustomAvatar name={name} color="initials" variant="filled" size={size} />
  );
}

interface TreeProps {
  content: GraphNode[];
  parents: Map<string, string>;
  linkTo: (node: GraphNode) => string;
}

function SpaceSummary({
  space,
  ...tree
}: TreeProps & {
  space: SpaceNode;
}) {
  const pages = tree.content.filter(
    (node) => node.type === "doc" && node.spaceId === space.id,
  );
  return (
    <>
      <Group gap="xs" wrap="nowrap">
        <SpaceAvatar name={space.label} size={32} />
        <div>
          <Title order={2} className={classes.sectionTitle}>
            {space.label}
          </Title>
          <Text size="xs" c="dimmed">
            {countPages(pages.length)}
          </Text>
        </div>
      </Group>
      <Button component={Link} to={space.url}>
        Abrir espaço
      </Button>
      {pages.length > 0 ? (
        <PageTree
          {...tree}
          pages={pages.filter(({ id }) => !tree.parents.has(id))}
        />
      ) : (
        <Text size="sm" c="dimmed">
          Este espaço ainda não tem páginas.
        </Text>
      )}
    </>
  );
}

function SubpageList({ page, ...tree }: TreeProps & { page: GraphNode }) {
  const parent = tree.content.find(
    ({ id }) => id === tree.parents.get(page.id),
  );
  const pages = tree.content.filter(
    ({ id }) => tree.parents.get(id) === page.id,
  );
  return (
    <>
      {parent && (
        <div>
          <Text size="sm" fw={600}>
            Dentro de
          </Text>
          <Link to={tree.linkTo(parent)} className={classes.treeLink}>
            <EntityIcon type="doc" />
            {parent.label}
          </Link>
        </div>
      )}
      {pages.length > 0 && (
        <div>
          <Text size="sm" fw={600}>
            Subpáginas
          </Text>
          <PageTree {...tree} pages={pages} />
        </div>
      )}
    </>
  );
}

function PageTree({ pages, ...tree }: TreeProps & { pages: GraphNode[] }) {
  if (pages.length === 0) return null;
  return (
    <ul className={classes.tree}>
      {pages.map((page) => (
        <li key={page.id}>
          <Link to={tree.linkTo(page)} className={classes.treeLink}>
            <EntityIcon type="doc" />
            <span>
              {page.label}
              {isUntitled(page) && (
                <Text span display="block" size="xs" c="dimmed">
                  Criada em {formatMoment(page.createdAt)}
                </Text>
              )}
            </span>
          </Link>
          <PageTree
            {...tree}
            pages={tree.content.filter(
              ({ id }) => tree.parents.get(id) === page.id,
            )}
          />
        </li>
      ))}
    </ul>
  );
}
