import { useState } from "react";
import {
  Button,
  Checkbox,
  Group,
  Stack,
  Text,
  Textarea,
  TextInput,
  Title,
} from "@mantine/core";
import {
  MeetingDetails,
  MeetingDigest,
  useConfirmDigest,
  useDiscardDigest,
} from "../dogy-api";
import { linesOf } from "./meeting-modal";
import { PersonField } from "./person-field";
import classes from "../dogy.module.css";

/** Nothing here is seen by others until the person publishes it. */
export function DigestReview({
  meeting,
  draft,
}: {
  meeting: MeetingDetails;
  draft: MeetingDigest;
}) {
  const confirm = useConfirmDigest();
  const discard = useDiscardDigest();
  const [notes, setNotes] = useState(
    // Asking again must not repeat a summary that is already published.
    meeting.notes?.includes(draft.summary)
      ? meeting.notes
      : [meeting.notes, draft.summary].filter(Boolean).join("\n\n"),
  );
  const [topics, setTopics] = useState(
    [...new Set([...meeting.topics, ...draft.topics])].join("\n"),
  );
  const [demands, setDemands] = useState(
    [...new Set([...meeting.demands, ...draft.demands])].join("\n"),
  );
  const [tasks, setTasks] = useState(
    draft.tasks.map((task) => ({
      title: task.title,
      assigneeName: task.assigneeName ?? "",
      picked: false,
    })),
  );
  const change = (index: number, values: Partial<(typeof tasks)[number]>) =>
    setTasks(
      tasks.map((task, i) => (i === index ? { ...task, ...values } : task)),
    );
  const chosen = tasks.filter(({ picked, title }) => picked && title.trim());

  return (
    <section className={classes.panel} aria-labelledby="dogy-digest">
      <Stack gap="sm">
        <div>
          <Title order={2} id="dogy-digest" className={classes.sectionTitle}>
            Confira antes de publicar
          </Title>
          <Text size="sm" c="dimmed">
            Só você vê isto agora. Ao publicar, todos do espaço leem. A sugestão
            pode repetir falas: tire o que for reservado.
          </Text>
        </div>
        <Textarea
          label="Resumo e decisões"
          autosize
          minRows={3}
          maxRows={14}
          value={notes}
          onChange={(event) => setNotes(event.currentTarget.value)}
        />
        <Textarea
          label="Assuntos"
          description="Um por linha."
          autosize
          minRows={2}
          maxRows={8}
          value={topics}
          onChange={(event) => setTopics(event.currentTarget.value)}
        />
        <Textarea
          label="Demandas"
          description="Uma por linha."
          autosize
          minRows={2}
          maxRows={8}
          value={demands}
          onChange={(event) => setDemands(event.currentTarget.value)}
        />
        {tasks.length > 0 && (
          <div>
            <Text size="sm" fw={500}>
              Tarefas sugeridas
            </Text>
            <Text size="xs" c="dimmed" mb="xs">
              Marque as que quer criar. As outras são descartadas.
            </Text>
            <Stack gap="xs">
              {tasks.map((task, i) => (
                <Group key={i} gap="xs" wrap="nowrap">
                  <Checkbox
                    aria-label={`Criar a tarefa ${task.title}`}
                    checked={task.picked}
                    onChange={(event) =>
                      change(i, { picked: event.currentTarget.checked })
                    }
                  />
                  <TextInput
                    aria-label="Título da tarefa"
                    style={{ flex: 1 }}
                    maxLength={300}
                    value={task.title}
                    onChange={(event) =>
                      change(i, { title: event.currentTarget.value })
                    }
                  />
                  <PersonField
                    spaceId={meeting.spaceId}
                    aria-label="Responsável"
                    placeholder="Responsável"
                    w={130}
                    value={task.assigneeName}
                    onChange={(assigneeName) => change(i, { assigneeName })}
                    comboboxProps={{ width: 230, position: "bottom-end" }}
                  />
                </Group>
              ))}
            </Stack>
          </div>
        )}
        <Group gap="xs">
          <Button
            loading={confirm.isPending}
            onClick={() =>
              confirm.mutate({
                id: meeting.id,
                notes,
                topics: linesOf(topics),
                demands: linesOf(demands),
                tasks: chosen.map(({ title, assigneeName }) => ({
                  title: title.trim(),
                  assigneeName: assigneeName.trim() || null,
                })),
              })
            }
          >
            {chosen.length === 0
              ? "Publicar resumo"
              : `Publicar e criar ${chosen.length} ${chosen.length === 1 ? "tarefa" : "tarefas"}`}
          </Button>
          <Button
            variant="subtle"
            loading={discard.isPending}
            onClick={() =>
              window.confirm("Descartar esta sugestão?") &&
              discard.mutate(meeting.id)
            }
          >
            Descartar
          </Button>
        </Group>
      </Stack>
    </section>
  );
}
