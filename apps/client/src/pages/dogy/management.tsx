import { useState } from "react";
import {
  Box,
  Button,
  Group,
  SegmentedControl,
  Select,
  Table,
  Text,
  TextInput,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import {
  IconLayoutKanban,
  IconList,
  IconPlus,
  IconSearch,
} from "@tabler/icons-react";
import { useSearchParams } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { Board } from "@/features/dogy/components/board";
import { ItemModal } from "@/features/dogy/components/item-modal";
import {
  ExampleBadge,
  ItemTypeIcon,
} from "@/features/dogy/components/small-parts";
import {
  useItems,
  useMoveItem,
  WorkItem,
  WorkItemInput,
} from "@/features/dogy/dogy-api";
import { useCurrentSpace } from "@/features/dogy/space-modules";
import {
  formatDay,
  isLate,
  PRIORITIES,
  STATUSES,
  toOptions,
  TYPES,
} from "@/features/dogy/dogy-labels";
import classes from "@/features/dogy/dogy.module.css";

export default function Management() {
  const { space, canEdit } = useCurrentSpace();
  const { data: items = [], isPending, isError } = useItems(space.id);
  const [params, setParams] = useSearchParams();
  const [draft, setDraft] = useState<Partial<WorkItemInput> | null>(null);
  const [view, setView] = useLocalStorage({
    key: "dogyItemsView",
    defaultValue: "quadro",
  });
  const [search, setSearch] = useState("");
  const [type, setType] = useState<string | null>(null);
  const [priority, setPriority] = useState<string | null>(null);

  const text = search.trim().toLocaleLowerCase();
  const shown = items.filter(
    (item) =>
      (!type || item.type === type) &&
      (!priority || item.priority === priority) &&
      (!text ||
        `dog-${item.number} ${item.title} ${item.assigneeName ?? ""}`
          .toLocaleLowerCase()
          .includes(text)),
  );
  const openItem = items.find((item) => item.id === params.get("item"));
  const handleOpen = (item: WorkItem) => setParams({ item: item.id });

  return (
    <div className={classes.page}>
      <DocumentTitle title={`Gestão - ${space.name}`} />
      <Group justify="space-between" mb="md">
        <Title order={1} className={classes.title}>
          Gestão{" "}
          <Text span size="sm" c="dimmed">
            {shown.length} {shown.length === 1 ? "item" : "itens"}
          </Text>
        </Title>
        {canEdit && (
          <Button
            leftSection={<IconPlus size={16} />}
            onClick={() => setDraft({})}
          >
            Novo item
          </Button>
        )}
      </Group>

      <Box className={classes.filters} mb="md">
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
          ]}
        />
        <TextInput
          data-wide
          aria-label="Buscar tarefa"
          placeholder="Buscar tarefa ou pessoa"
          leftSection={<IconSearch size={15} />}
          value={search}
          onChange={(event) => setSearch(event.currentTarget.value)}
        />
        <Select
          aria-label="Filtrar por tipo"
          placeholder="Todos os tipos"
          clearable
          w={{ base: "100%", md: 175 }}
          data={toOptions(TYPES)}
          value={type}
          onChange={(value) => setType(value as string | null)}
        />
        <Select
          aria-label="Filtrar por prioridade"
          placeholder="Toda prioridade"
          clearable
          w={{ base: "100%", md: 180 }}
          data={toOptions(PRIORITIES)}
          value={priority}
          onChange={(value) => setPriority(value as string | null)}
        />
      </Box>

      {isError ? (
        <Text c="red">Não foi possível carregar as tarefas.</Text>
      ) : isPending ? null : view === "quadro" ? (
        <Board
          spaceId={space.id}
          readOnly={!canEdit}
          items={shown}
          onOpen={handleOpen}
          onAdd={(status) => setDraft({ status })}
        />
      ) : (
        <ItemTable items={shown} readOnly={!canEdit} onOpen={handleOpen} />
      )}

      {openItem && (
        <ItemModal
          key={openItem.id}
          spaceId={space.id}
          readOnly={!canEdit}
          item={openItem}
          onClose={() => setParams({}, { replace: true })}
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
  readOnly,
  onOpen,
}: {
  items: WorkItem[];
  readOnly: boolean;
  onOpen: (item: WorkItem) => void;
}) {
  const moveItem = useMoveItem();

  if (items.length === 0) {
    return <Text c="dimmed">Nenhuma tarefa aqui.</Text>;
  }
  return (
    <div className={classes.itemList}>
      <Table highlightOnHover verticalSpacing="xs">
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Tarefa</Table.Th>
            <Table.Th w={150}>Status</Table.Th>
            <Table.Th w={110}>Prioridade</Table.Th>
            <Table.Th w={150} data-column="person">
              Responsável
            </Table.Th>
            <Table.Th w={110}>Prazo</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {items.map((item) => (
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
                  data={STATUSES}
                  value={item.status}
                  onChange={(value) => {
                    const status = STATUSES.find((s) => s.value === value);
                    if (!status) return;
                    moveItem.mutate({
                      id: item.id,
                      status: status.value,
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
              <Table.Td>
                <Text size="sm" c={isLate(item) ? "red" : undefined}>
                  {item.dueDate && formatDay(item.dueDate)}
                </Text>
              </Table.Td>
            </Table.Tr>
          ))}
        </Table.Tbody>
      </Table>
    </div>
  );
}
