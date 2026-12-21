import {
  Autocomplete,
  Button,
  Divider,
  Group,
  Modal,
  Select,
  SimpleGrid,
  Stack,
  Text,
  Textarea,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import dayjs from "dayjs";
import { useAtomValue } from "jotai";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import {
  useCreateItem,
  useDeleteItem,
  useItems,
  useProjects,
  useTaskFromExcerpt,
  useUpdateItem,
  WorkItem,
  WorkItemInput,
} from "../dogy-api";
import { PRIORITIES, toOptions, typeOptions } from "../dogy-labels";
import {
  BOARD_COLUMNS,
  BoardColumnId,
  columnOf,
  placeIn,
} from "../work/board-columns";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { LinksPanel } from "./links-panel";
import { ExampleBadge } from "./small-parts";
import classes from "../dogy.module.css";

interface Props {
  /** The space of the item. A new one is created in it. */
  spaceId: string;
  readOnly?: boolean;
  /** The item to edit, or the first values of a new one. */
  item: WorkItem | Partial<WorkItemInput>;
  /** Set when the new task comes from a piece of a transcript. */
  excerpt?: { meetingId: string; segmentIds: string[] };
  onClose: () => void;
  onCreated?: (item: WorkItem) => void;
}

export function ItemModal({
  spaceId,
  readOnly,
  item,
  excerpt,
  onClose,
  onCreated,
}: Props) {
  const saved = "id" in item ? (item as WorkItem) : null;
  const user = useAtomValue(userAtom);
  const { data: items = [] } = useItems(spaceId);
  const createItem = useCreateItem();
  const createFromExcerpt = useTaskFromExcerpt();
  const updateItem = useUpdateItem();
  const deleteItem = useDeleteItem();
  const { data: projects = [] } = useProjects(spaceId);

  const form = useForm({
    initialValues: {
      title: item.title ?? "",
      description: item.description ?? "",
      type: item.type ?? "tarefa",
      status: item.status ?? "a_fazer",
      priority: item.priority ?? "media",
      assigneeName: item.assigneeName ?? "",
      dueDate: item.dueDate ?? "",
      plannedDate: item.plannedDate ?? "",
      projectId: item.projectId ?? null,
      featureId: item.featureId ?? null,
    },
    validate: {
      title: (value) => (value.trim() ? null : "Dê um título à tarefa"),
    },
  });

  const column = columnOf({
    status: form.values.status,
    plannedDate: form.values.plannedDate || null,
  });
  const setColumn = (value: string | null) => {
    if (!value) return;
    const placed = placeIn(
      value as BoardColumnId,
      { status: form.values.status, plannedDate: form.values.plannedDate || null },
      dayjs().format("YYYY-MM-DD"),
    );
    form.setValues({ status: placed.status, plannedDate: placed.plannedDate ?? "" });
  };
  const project = projects.find((p) => p.id === form.values.projectId);

  const people = [
    ...new Set([user?.name, ...items.map((other) => other.assigneeName)]),
  ].filter(Boolean);

  const handleSubmit = form.onSubmit(async (values) => {
    const input: WorkItemInput = {
      ...values,
      title: values.title.trim(),
      description: values.description || null,
      assigneeName: values.assigneeName.trim() || null,
      dueDate: values.dueDate || null,
      plannedDate: values.plannedDate || null,
    };
    try {
      if (saved) {
        await updateItem.mutateAsync({ id: saved.id, ...input });
      } else {
        const created = excerpt
          ? await createFromExcerpt.mutateAsync({ ...input, ...excerpt })
          : await createItem.mutateAsync({ ...input, spaceId });
        onCreated?.(created);
      }
      onClose();
    } catch {
      // The mutation shows the message. The form stays open with the text.
    }
  });

  const handleDelete = async () => {
    if (!window.confirm(`Excluir "${saved.title}"?`)) return;
    try {
      await deleteItem.mutateAsync(saved.id);
      onClose();
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <Modal
      opened
      onClose={onClose}
      size="lg"
      title={
        <Group gap="xs">
          <Text fw={600}>{saved ? `DOG-${saved.number}` : "Nova tarefa"}</Text>
          <ExampleBadge show={!!saved?.isExample} />
        </Group>
      }
    >
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <fieldset disabled={readOnly} className={classes.fields}>
            <TextInput
              label="Título"
              data-autofocus
              maxLength={300}
              {...form.getInputProps("title")}
            />
            <Textarea
              label="Descrição"
              autosize
              minRows={3}
              maxRows={10}
              {...form.getInputProps("description")}
            />
            <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
              <Select
                label="Tipo"
                allowDeselect={false}
                data={typeOptions(item.type)}
                {...form.getInputProps("type")}
              />
              <Select
                label="Status"
                allowDeselect={false}
                data={BOARD_COLUMNS}
                value={column}
                onChange={setColumn}
              />
              <Select
                label="Prioridade"
                allowDeselect={false}
                data={toOptions(PRIORITIES)}
                {...form.getInputProps("priority")}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, xs: 2 }} spacing="sm">
              <Select
                label="Projeto"
                placeholder="Sem projeto"
                clearable
                searchable
                data={projects.map((p) => ({ value: p.id, label: p.name }))}
                nothingFoundMessage="Nenhum projeto"
                value={form.values.projectId}
                onChange={(value) =>
                  form.setValues({ projectId: value, featureId: null })
                }
              />
              <Select
                label="Feature"
                placeholder={project ? "Sem feature" : "Escolha o projeto"}
                clearable
                disabled={!project}
                data={(project?.features ?? []).map((f) => ({
                  value: f.id,
                  label: f.name,
                }))}
                {...form.getInputProps("featureId")}
              />
            </SimpleGrid>
            <SimpleGrid cols={{ base: 1, xs: 3 }} spacing="sm">
              <Autocomplete
                label="Responsável"
                data={people}
                maxLength={80}
                {...form.getInputProps("assigneeName")}
              />
              <TextInput
                label="Data planejada"
                type="date"
                description={
                  form.values.status === "a_fazer"
                    ? "Com data, vai para Planejado"
                    : undefined
                }
                {...form.getInputProps("plannedDate")}
              />
              <TextInput
                label="Prazo"
                type="date"
                {...form.getInputProps("dueDate")}
              />
            </SimpleGrid>
          </fieldset>

          {saved && (
            <>
              <Divider label="Ligações" labelPosition="left" />
              <LinksPanel
                type="task"
                id={saved.id}
                spaceId={spaceId}
                readOnly={readOnly}
              />
            </>
          )}
        </Stack>
        <ModalFooter
          leftSection={
            saved &&
            !readOnly && (
              <Button variant="subtle" color="red" onClick={handleDelete}>
                Excluir
              </Button>
            )
          }
        >
          <Button variant="default" onClick={onClose}>
            {readOnly ? "Fechar" : "Cancelar"}
          </Button>
          {!readOnly && (
            <Button type="submit" loading={form.submitting}>
              {saved ? "Salvar" : "Criar tarefa"}
            </Button>
          )}
        </ModalFooter>
      </form>
    </Modal>
  );
}
