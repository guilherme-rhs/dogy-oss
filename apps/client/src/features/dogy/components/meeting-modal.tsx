import { useState } from "react";
import { Button, Modal, Stack, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import dayjs from "dayjs";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { Meeting, useCreateMeeting, useUpdateMeeting } from "../dogy-api";
import { SpaceChoice, SpaceField } from "./space-field";

export const linesOf = (text: string) =>
  text
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

interface Props {
  /** The space where a new meeting is created. */
  spaceId: string;
  /** Outside a space, the ones the person picks from for a new meeting. */
  spaces?: SpaceChoice[];
  meeting?: Meeting;
  onClose: () => void;
  onCreated?: (meeting: Meeting) => void;
}

export function MeetingModal({
  spaceId: firstSpaceId,
  spaces,
  meeting,
  onClose,
  onCreated,
}: Props) {
  const [spaceId, setSpaceId] = useState(firstSpaceId);
  const createMeeting = useCreateMeeting();
  const updateMeeting = useUpdateMeeting();
  const form = useForm({
    initialValues: {
      title: meeting?.title ?? "",
      startsAt: dayjs(meeting?.startsAt).format("YYYY-MM-DDTHH:mm"),
      participants: meeting?.participants ?? "",
      notes: meeting?.notes ?? "",
      topics: meeting?.topics.join("\n") ?? "",
      demands: meeting?.demands.join("\n") ?? "",
    },
    validate: {
      title: (value) => (value.trim() ? null : "Dê um título à reunião"),
      startsAt: (value) => (value ? null : "Escolha o dia e a hora"),
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    const input = {
      title: values.title.trim(),
      startsAt: dayjs(values.startsAt).toISOString(),
      participants: values.participants || null,
      notes: values.notes || null,
    };
    const lists = {
      topics: linesOf(values.topics),
      demands: linesOf(values.demands),
    };
    try {
      if (meeting) {
        await updateMeeting.mutateAsync({ id: meeting.id, ...input, ...lists });
      } else {
        onCreated?.(await createMeeting.mutateAsync({ ...input, spaceId }));
      }
      onClose();
    } catch {
      // The mutation shows the message.
    }
  });

  return (
    <Modal
      opened
      onClose={onClose}
      title={meeting ? "Editar reunião" : "Nova reunião"}
    >
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          {spaces && (
            <SpaceField spaces={spaces} value={spaceId} onChange={setSpaceId} />
          )}
          <TextInput
            label="Título"
            data-autofocus
            maxLength={300}
            {...form.getInputProps("title")}
          />
          <TextInput
            label="Dia e hora"
            type="datetime-local"
            {...form.getInputProps("startsAt")}
          />
          <TextInput
            label="Participantes"
            placeholder="Separe os nomes com vírgula"
            maxLength={1000}
            {...form.getInputProps("participants")}
          />
          <Textarea
            label="Resumo e decisões"
            description="Comece a linha com ## para um subtítulo e com - para uma lista."
            autosize
            minRows={4}
            maxRows={12}
            {...form.getInputProps("notes")}
          />
          {meeting && (
            <>
              <Textarea
                label="Assuntos"
                description="Um por linha."
                autosize
                minRows={2}
                maxRows={8}
                {...form.getInputProps("topics")}
              />
              <Textarea
                label="Demandas"
                description="Uma por linha."
                autosize
                minRows={2}
                maxRows={8}
                {...form.getInputProps("demands")}
              />
            </>
          )}
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={form.submitting}>
            {meeting ? "Salvar" : "Criar reunião"}
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
