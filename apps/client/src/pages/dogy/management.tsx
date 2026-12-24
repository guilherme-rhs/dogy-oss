import headerControls from "@/components/layouts/global/header-controls.module.css";
import { useState } from "react";
import {
  ActionIcon,
  Box,
  Button,
  Group,
  MultiSelect,
  SegmentedControl,
  Select,
  Table,
  Text,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import { useLocalStorage, useMediaQuery } from "@mantine/hooks";
import {
  IconTimeline,
  IconFilterOff,
  IconLayoutKanban,
  IconList,
  IconPlus,
  IconSearch,
  IconSortAscending,
  IconSortDescending,
} from "@tabler/icons-react";
import dayjs from "dayjs";
import { useSearchParams } from "react-router-dom";
import { matchesOverviewMetric, overviewMetrics } from "@/features/dogy/work/overview";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { WorkGantt } from "@/features/dogy/components/work-gantt";
import { Board } from "@/features/dogy/components/board";
import { ItemModal } from "@/features/dogy/components/item-modal";
import { ProjectIcon } from "@/features/dogy/components/project-icon";
import {
  ExampleBadge,
  ItemTypeIcon,
} from "@/features/dogy/components/small-parts";
import {
  ItemPriority,
  Project,
  useItems,
  useMoveItem,
  useProjects,
  WorkItem,
  WorkItemInput,
} from "@/features/dogy/dogy-api";
import { useCurrentSpace } from "@/features/dogy/space-modules";
import {
  formatDay,
  isLate,
  PRIORITIES,
  toOptions,
  TYPES,
} from "@/features/dogy/dogy-labels";
import {
  BOARD_COLUMNS,
  BoardColumnId,
  columnOf,
  placeIn,
} from "@/features/dogy/work/board-columns";
import {
  DEFAULT_FILTERS,
  filterItems,
  NOBODY,
  peopleOf,
  PRIORITY_RANK,
  SortBy,
  sortItems,
  WorkFilters,
  withDefaults,
} from "@/features/dogy/work/work-filters";
import classes from "@/features/dogy/dogy.module.css";

const today = () => dayjs().format("YYYY-MM-DD");

const SORT_OPTIONS: { value: SortBy; label: string }[] = [
  { value: "manual", label: "Ordem manual" },
  { value: "priority", label: "Prioridade" },
  { value: "plannedDate", label: "Data planejada" },
  { value: "startDate", label: "Início planejado" },
  { value: "dueDate", label: "Prazo" },
  { value: "status", label: "Status" },
  { value: "assignee", label: "Responsável" },
];

const PRIORITY_OPTIONS = (Object.keys(PRIORITIES) as ItemPriority[])
  .sort((a, b) => PRIORITY_RANK[a] - PRIORITY_RANK[b])
  .map((value) => ({ value, label: PRIORITIES[value].label }));

export default function Management() {
  const { space, canEdit } = useCurrentSpace();
  const { data: items = [], isPending, isError } = useItems(space.id);
  const { data: projects = [] } = useProjects(space.id);
  const [params, setParams] = useSearchParams();
  // Two columns of filters: the long hints do not fit.
  const isPhone = useMediaQuery("(max-width: 47.99em)");
  const [draft, setDraft] = useState<Partial<WorkItemInput> | null>(null);
  const [view, setView] = useLocalStorage({
    key: "dogyItemsView",
    defaultValue: "quadro",
    // Each window keeps its own view. The last choice opens next time.
    sync: false,
  });
  const [savedFilters, setSavedFilters] = useLocalStorage<WorkFilters>({
    key: `dogyGestaoFiltros:${space.id}`,
    defaultValue: DEFAULT_FILTERS,
    getInitialValueInEffect: false,
    sync: false,
  });
  const fromOverview = params.has("painel");
  const column = BOARD_COLUMNS.find(({ value }) => value === params.get("coluna"));
  const metric = Object.keys(overviewMetrics).find((value) => value === params.get("metrica")) as keyof typeof overviewMetrics | undefined;
  const person = params.get("pessoa");
  const start = Number(params.get("desde"));
  // These three count from a day on. The others compare with today.
  const since = start > 0 && ["completed", "updated", "created"].includes(metric)
    ? `desde ${dayjs(start).format("DD/MM")}`
    : null;
  const filters = fromOverview ? withDefaults({ projectId: params.get("projeto") }) : withDefaults(savedFilters);
  const setFilter = <K extends keyof WorkFilters>(key: K, value: WorkFilters[K]) =>
    setSavedFilters((current) => {
      const next = { ...withDefaults(current), [key]: value };
      // A feature belongs to one project.
      if (key === "projectId") next.featureId = null;
      return next;
    });

  // A filter on a deleted project or feature shows nothing: drop it.
  const project = projects.find((p) => p.id === filters.projectId);
  const shownFilters: WorkFilters = {
    ...filters,
    projectId: project ? project.id : null,
    featureId: project?.features.some((f) => f.id === filters.featureId)
      ? filters.featureId
      : null,
  };

  const shown = filterItems(items, shownFilters).filter((item) => !fromOverview || (
    (!column || columnOf(item) === column.value) &&
    (!metric || matchesOverviewMetric(item, metric, start, today())) &&
    (person === null || (item.assigneeName?.trim().toLocaleLowerCase("pt-BR") ?? "") === person)
  ));
  const sorted = sortItems(shown, filters.sortBy, filters.descending);
  const people = peopleOf(items);
  const filtered =
    filters.search.trim() !== "" ||
      !!filters.type ||
      filters.priorities.length > 0 ||
      filters.people.length > 0 ||
      !!shownFilters.projectId;

  const openItem = items.find((item) => item.id === params.get("item"));
  const handleOpen = (item: WorkItem) => setParams((current) => {
    const next = new URLSearchParams(current);
    next.set("item", item.id);
    return next;
  });
  const handleAdd = (column: BoardColumnId) =>
    setDraft({
      ...placeIn(column, { status: "a_fazer", plannedDate: null }, today()),
      projectId: shownFilters.projectId,
      featureId: shownFilters.featureId,
    });

  return (
    <div className={classes.page}>
      <DocumentTitle title={`Gestão - ${space.name}`} />
      <Group justify="space-between" className={headerControls.controls} mb="md">
        <Title order={1} className={classes.title}>
          Gestão{" "}
          <Text span size="sm" c="dimmed">
            {shown.length} {shown.length === 1 ? "item" : "itens"}
          </Text>
        </Title>
        {canEdit && (
          <Button
            variant="default"
            leftSection={<IconPlus size={16} />}
            onClick={() => handleAdd("nao_planejado")}
          >
            Novo item
          </Button>
        )}
      </Group>

      {fromOverview ? (
        <Group mb="md">
          <Text size="sm">Recorte da Visão geral{[project?.name, column?.label, metric && overviewMetrics[metric], since, person === "" ? "Sem responsável" : person].filter(Boolean).map((label) => ` · ${label}`)}</Text>
          <Button variant="default" size="xs" onClick={() => setParams({})}>Limpar recorte</Button>
        </Group>
      ) : <Box className={`${classes.filters} ${headerControls.controls}`} mb="md">
        <SegmentedControl
          data-wide
          value={view}
          onChange={(value) => setView(String(value))}
          data={[
            {
              value: "quadro",
              label: (
                <span className={classes.segment}>
                  <IconLayoutKanban size={15} /> Kanban
                </span>
              ),
            },
            {
              value: "lista",
              label: (
                <span className={classes.segment}>
                  <IconList size={15} /> Lista
                </span>
              ),
            },
            {
              value: "gantt",
              label: (
                <span className={classes.segment}>
                  <IconTimeline size={15} /> Gantt
                </span>
              ),
            },
          ]}
        />
        <TextInput
          data-wide
          aria-label="Buscar tarefa"
          placeholder="Buscar tarefa ou pessoa"
          leftSection={<IconSearch size={15} />}
          value={filters.search}
          onChange={(event) => setFilter("search", event.currentTarget.value)}
        />
        <Select
          aria-label="Filtrar por projeto"
          placeholder={isPhone ? "Projetos" : "Todos os projetos"}
          clearable
          searchable
          w={{ base: "100%", md: 190 }}
          data={projects.map((p) => ({ value: p.id, label: p.name }))}
          value={shownFilters.projectId}
          onChange={(value) => setFilter("projectId", value)}
          nothingFoundMessage="Nenhum projeto"
        />
        {project && (
          <Select
            aria-label="Filtrar por funcionalidade"
            placeholder="Todas as funcionalidades"
            clearable
            w={{ base: "100%", md: 190 }}
            data={project.features.map((f) => ({ value: f.id, label: f.name }))}
            value={shownFilters.featureId}
            onChange={(value) => setFilter("featureId", value)}
          />
        )}
        <Select
          aria-label="Filtrar por tipo"
          placeholder="Todos os tipos"
          clearable
          w={{ base: "100%", md: 160 }}
          data={toOptions(TYPES)}
          value={filters.type}
          onChange={(value) => setFilter("type", value)}
        />
        <MultiSelect
          aria-label="Filtrar por prioridade"
          placeholder={filters.priorities.length ? undefined : isPhone ? "Prioridade" : "Toda prioridade"}
          clearable
          w={{ base: "100%", md: 220 }}
          data={PRIORITY_OPTIONS}
          value={filters.priorities}
          onChange={(value) => setFilter("priorities", value as ItemPriority[])}
        />
        <MultiSelect
          aria-label="Filtrar por responsável"
          placeholder={filters.people.length ? undefined : isPhone ? "Pessoas" : "Todas as pessoas"}
          clearable
          searchable
          w={{ base: "100%", md: 240 }}
          data={[
            { value: NOBODY, label: "Sem responsável" },
            ...people.map((name) => ({ value: name, label: name })),
          ]}
          value={filters.people}
          onChange={(value) => setFilter("people", value)}
          nothingFoundMessage="Ninguém com esse nome"
        />
        {view === "lista" && (
          <Group gap={4} wrap="nowrap">
            <Select
              aria-label="Ordenar por"
              allowDeselect={false}
              w={{ base: "100%", md: 170 }}
              data={SORT_OPTIONS}
              value={filters.sortBy}
              onChange={(value) => value && setFilter("sortBy", value as SortBy)}
            />
            <Tooltip label={filters.descending ? "Decrescente" : "Crescente"}>
              <ActionIcon
                variant="default"
                size="lg"
                aria-label={
                  filters.descending ? "Ordem decrescente" : "Ordem crescente"
                }
                onClick={() => setFilter("descending", !filters.descending)}
              >
                {filters.descending ? (
                  <IconSortDescending size={16} />
                ) : (
                  <IconSortAscending size={16} />
                )}
              </ActionIcon>
            </Tooltip>
          </Group>
        )}
        {filtered && (
          <Button
            variant="subtle"
            color="gray"
            leftSection={<IconFilterOff size={15} />}
            onClick={() =>
              setSavedFilters((current) => ({
                ...DEFAULT_FILTERS,
                sortBy: withDefaults(current).sortBy,
                descending: withDefaults(current).descending,
              }))
            }
          >
            Limpar filtros
          </Button>
        )}
      </Box>}

      {isError ? (
        <Text c="red">Não foi possível carregar as tarefas.</Text>
      ) : isPending ? null : !fromOverview && view === "quadro" ? (
        <Board
          spaceId={space.id}
          readOnly={!canEdit}
          items={shown}
          onOpen={handleOpen}
          onAdd={handleAdd}
        />
      ) : !fromOverview && view === "gantt" ? (
        <WorkGantt items={shown} onOpen={handleOpen} />
      ) : (
        <ItemTable
          items={sorted}
          projects={projects}
          readOnly={!canEdit}
          onOpen={handleOpen}
        />
      )}

      {openItem && (
        <ItemModal
          key={openItem.id}
          spaceId={space.id}
          readOnly={!canEdit}
          item={openItem}
          onClose={() => setParams((current) => {
            const next = new URLSearchParams(current);
            next.delete("item");
            return next;
          }, { replace: true })}
        />
      )}
      {draft && (
        <ItemModal
          spaceId={space.id}
          item={draft}
          onClose={() => setDraft(null)}
        />
      )}
    </div>
  );
}

function ItemTable({
  items,
  projects,
  readOnly,
  onOpen,
}: {
  items: WorkItem[];
  projects: Project[];
  readOnly: boolean;
  onOpen: (item: WorkItem) => void;
}) {
  const moveItem = useMoveItem();
  const projectById = new Map(projects.map((p) => [p.id, p]));

  if (items.length === 0) {
    return <Text c="dimmed">Nenhuma tarefa aqui.</Text>;
  }
  return (
    <div className={classes.itemList}>
      <Table highlightOnHover verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Tarefa</Table.Th>
            <Table.Th w={160}>Status</Table.Th>
            <Table.Th w={100}>Prioridade</Table.Th>
            <Table.Th w={140} data-column="person">
              Responsável
            </Table.Th>
            <Table.Th w={180} data-column="person">
              Projeto
            </Table.Th>
            <Table.Th w={100}>Planejada</Table.Th>
            <Table.Th w={100} data-column="start">
              Início
            </Table.Th>
            <Table.Th w={100}>Prazo</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((item) => {
            const project = projectById.get(item.projectId);
            const feature = project?.features.find(
              (f) => f.id === item.featureId,
            );
            return (
              <Table.Tr key={item.id}>
                <Table.Td>
                  <UnstyledButton
                    className={classes.itemOpen}
                    onClick={() => onOpen(item)}
                  >
                    <Group gap="xs" wrap="nowrap">
                      <ItemTypeIcon type={item.type} />
                      <Text size="xs" c="dimmed" style={{ flexShrink: 0 }}>
                        DOG-{item.number}
                      </Text>
                      <Text size="sm" fw={500}>
                        {item.title}
                      </Text>
                      <ExampleBadge show={item.isExample} />
                    </Group>
                  </UnstyledButton>
                </Table.Td>
                <Table.Td>
                  <Select
                    size="xs"
                    aria-label={`Status de DOG-${item.number}`}
                    allowDeselect={false}
                    disabled={readOnly}
                    data={BOARD_COLUMNS}
                    value={columnOf(item)}
                    onChange={(value) => {
                      const column = BOARD_COLUMNS.find((c) => c.value === value);
                      if (!column) return;
                      moveItem.mutate({
                        id: item.id,
                        ...placeIn(column.value, item, today()),
                        position: item.position,
                      });
                    }}
                  />
                </Table.Td>
                <Table.Td>
                  <Text size="sm" c={PRIORITIES[item.priority].color}>
                    {PRIORITIES[item.priority].label}
                  </Text>
                </Table.Td>
                <Table.Td data-column="person">
                  {item.assigneeName && (
                    <Text size="sm">{item.assigneeName}</Text>
                  )}
                </Table.Td>
                <Table.Td data-column="person">
                  {project && (
                    <Group gap={6} wrap="nowrap">
                      <ProjectIcon project={project} size={14} />
                      <Text size="sm" lineClamp={1}>
                        {project.name}
                        {feature && (
                          <Text span size="sm" c="dimmed">
                            {" "}
                            › {feature.name}
                          </Text>
                        )}
                      </Text>
                    </Group>
                  )}
                </Table.Td>
                <Table.Td>
                  <Text size="sm">
                    {item.plannedDate && formatDay(item.plannedDate)}
                  </Text>
                </Table.Td>
                <Table.Td data-column="start">
                  <Text size="sm">
                    {item.startDate && formatDay(item.startDate)}
                  </Text>
                </Table.Td>
                <Table.Td>
                  <Text size="sm" c={isLate(item) ? "red" : undefined}>
                    {item.dueDate && formatDay(item.dueDate)}
                  </Text>
                </Table.Td>
              </Table.Tr>
            );
          })}
        </Table.Tbody>
      </Table>
    </div>
  );
}
