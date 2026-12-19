import { Button, Modal, Stack, Textarea, TextInput } from "@mantine/core";
import { useForm } from "@mantine/form";
import dayjs from "dayjs";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { Meeting, useCreateMeeting, useUpdateMeeting } from "../dogy-api";

interface Props {
  /** The space where a new meeting is created. */
  spaceId: string;
  meeting?: Meeting;
  onClose: () => void;
  onCreated?: (meeting: Meeting) => void;
}

export function MeetingModal({ spaceId, meeting, onClose, onCreated }: Props) {
  const createMeeting = useCreateMeeting();
  const updateMeeting = useUpdateMeeting();
  const form = useForm({
    initialValues: {
      title: meeting?.title ?? "",
      startsAt: dayjs(meeting?.startsAt).format("YYYY-MM-DDTHH:mm"),
      participants: meeting?.participants ?? "",
      notes: meeting?.notes ?? "",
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
    try {
      if (meeting) {
        await updateMeeting.mutateAsync({ id: meeting.id, ...input });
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
