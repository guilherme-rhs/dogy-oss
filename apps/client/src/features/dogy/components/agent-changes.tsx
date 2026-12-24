import { Button, Divider, Group, Stack, Text } from "@mantine/core";
import {
  type ItemChange,
  useAgentChanges,
  useUndoAgentChange,
} from "../dogy-api";
import { formatDay, formatMoment, PRIORITIES, STATUSES, TYPES } from "../dogy-labels";
import classes from "../dogy.module.css";

const FIELDS: Record<string, string> = {
  title: "Título",
  description: "Descrição",
  type: "Tipo",
  status: "Status",
  priority: "Prioridade",
  assigneeName: "Responsável",
  dueDate: "Prazo",
  plannedDate: "Data planejada",
  startDate: "Início planejado",
};

function shown(field: string, value: string | null) {
  if (!value) return "vazio";
  if (field === "status") {
    return STATUSES.find((one) => one.value === value)?.label ?? value;
  }
  if (field === "type") return TYPES[value as keyof typeof TYPES]?.label ?? value;
  if (field === "priority") {
    return PRIORITIES[value as keyof typeof PRIORITIES]?.label ?? value;
  }
  return /Date$/.test(field) ? formatDay(value) : value;
}

/** What agents changed in a task. Nothing shows when no agent did. */
export function AgentChanges({
  itemId,
  readOnly,
  onUndone,
}: {
  itemId: string;
  readOnly?: boolean;
  onUndone: () => void;
}) {
  const { data: changes = [] } = useAgentChanges(itemId);
  const undo = useUndoAgentChange();
  if (changes.length === 0) return null;

  const handleUndo = async (change: ItemChange) => {
    try {
      await undo.mutateAsync(change.id);
      onUndone();
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <>
      <Divider label="Mudanças feitas por agentes" labelPosition="left" />
      <Stack gap="xs" mah={260} style={{ overflowY: "auto" }} tabIndex={0}>
        {changes.map((change) => (
          <div key={change.id} className={classes.panel}>
            <Group justify="space-between" gap="xs" wrap="nowrap" align="start">
              <Text size="sm">
                <b>{change.author}</b>, {formatMoment(change.createdAt)}
              </Text>
              {change.undoneAt ? (
                <Text size="xs" c="dimmed">
                  Desfeita
                </Text>
              ) : (
                !readOnly && (
                  <Button
                    size="compact-xs"
                    variant="default"
                    flex="none"
                    loading={undo.isPending && undo.variables === change.id}
                    disabled={undo.isPending}
                    onClick={() => handleUndo(change)}
                  >
                    Desfazer
                  </Button>
                )
              )}
            </Group>
            {Object.keys(change.after).map((field) => (
              <Text key={field} size="xs" c="dimmed" lineClamp={4}>
                {FIELDS[field] ?? field}: antes “
                {shown(field, change.before[field])}”, depois “
                {shown(field, change.after[field])}”
              </Text>
            ))}
          </div>
        ))}
      </Stack>
    </>
  );
}
