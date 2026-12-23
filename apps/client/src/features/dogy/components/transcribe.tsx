import { useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Checkbox,
  Group,
  Modal,
  Progress,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconCloudUpload,
  IconFileText,
  IconSparkles,
} from "@tabler/icons-react";
import { Link } from "react-router-dom";
import {
  isTranscribing,
  MeetingDetails,
  useCancelTranscription,
  useEffectiveTranscription,
  useStartTranscription,
  useSuggestDigest,
} from "../dogy-api";
import { formatClock } from "../dogy-labels";

/** The buttons that turn audio into text, and text into a summary. */
export function Transcribe({ meeting }: { meeting: MeetingDetails }) {
  const { data: settings } = useEffectiveTranscription();
  const start = useStartTranscription();
  const suggest = useSuggestDigest();
  const cancel = useCancelTranscription();
  const [asking, setAsking] = useState<"start" | "digest" | null>(null);
  const [agreed, setAgreed] = useState(false);
  const { transcription } = meeting;
  const hasText = meeting.segments.length > 0;

  if (!settings || (!meeting.audioMime && !hasText)) return null;

  if (isTranscribing(meeting)) {
    const waiting = transcription.transcriptionStatus === "fila";
    const percent = transcription.transcriptionProgress ?? 0;
    return (
      <Stack gap="xs" role="status">
        <Group justify="space-between">
          <Text size="sm">
            {waiting
              ? "Na fila para transcrever"
              : `Transcrevendo: ${percent}%`}
          </Text>
          <Button
            variant="subtle"
            size="xs"
            loading={cancel.isPending}
            onClick={() => cancel.mutate(meeting.id)}
          >
            Parar
          </Button>
        </Group>
        <Progress
          value={waiting ? 0 : Math.max(percent, 3)}
          animated={!waiting}
          aria-label="Andamento da transcrição"
        />
        <Text size="xs" c="dimmed">
          Pode sair desta página. O texto chega quando terminar.
        </Text>
      </Stack>
    );
  }

  const { mode } = settings;
  const run = (what: "start" | "digest") => {
    if (what === "start") {
      if (
        hasText &&
        !window.confirm(
          "A transcrição atual será trocada pela nova. Continuar?",
        )
      ) {
        return;
      }
    }
    if (mode === "paga") {
      setAgreed(false);
      setAsking(what);
      return;
    }
    if (what === "start") start.mutate({ id: meeting.id, mode: "local" });
    else suggest.mutate({ id: meeting.id, mode: "local" });
  };

  const handleAgree = () => {
    const input = { id: meeting.id, mode: "paga" as const, consentPaid: true };
    if (asking === "start") start.mutate(input);
    else suggest.mutate(input);
    setAsking(null);
  };

  const canTranscribe = !!meeting.audioMime && !settings.problem;
  return (
    <Stack gap="xs">
      {transcription?.transcriptionError && (
        <Text size="sm" c="red" role="alert">
          {transcription.transcriptionError}
        </Text>
      )}
      <Group gap="xs">
        {meeting.audioMime && (
          <Button
            variant={hasText ? "default" : "filled"}
            leftSection={<IconFileText size={16} />}
            disabled={!canTranscribe}
            loading={start.isPending}
            onClick={() => run("start")}
          >
            {hasText ? "Transcrever de novo" : "Transcrever áudio"}
          </Button>
        )}
        {hasText && !meeting.digestDraft && (
          <Button
            variant="default"
            leftSection={<IconSparkles size={16} />}
            disabled={mode === "paga" && !!settings.problem}
            loading={suggest.isPending}
            onClick={() => run("digest")}
          >
            Sugerir resumo
          </Button>
        )}
      </Group>
      <Text size="xs" c="dimmed">
        {meeting.audioMime && settings.problem ? (
          <>
            {settings.problem}{" "}
            <Anchor
              component={Link}
              to="/settings/account/transcription"
              size="xs"
            >
              Abrir configurações
            </Anchor>
          </>
        ) : mode === "paga" ? (
          "IA paga: o áudio e o texto saem desta máquina."
        ) : (
          "Tudo fica no computador que roda o Dogy."
        )}
        {transcription?.transcriptionStatus === "pronta" &&
          transcription.transcriptionSeconds !== null &&
          ` Feita em ${formatClock(transcription.transcriptionSeconds * 1000)}.`}
      </Text>

      <Modal
        opened={!!asking}
        onClose={() => setAsking(null)}
        title="Enviar para a IA paga"
      >
        <Stack gap="md">
          <Alert color="orange" icon={<IconCloudUpload size={18} />}>
            {asking === "start"
              ? "O áudio e o texto desta reunião vão para os servidores da OpenAI."
              : "O texto desta reunião vai para os servidores da OpenAI."}{" "}
            O uso é cobrado na conta{" "}
            {settings.keyFrom === "empresa" ? "da empresa" : "da sua chave"}.
          </Alert>
          <Checkbox
            label="Posso enviar: os participantes sabem e a empresa permite"
            checked={agreed}
            onChange={(event) => setAgreed(event.currentTarget.checked)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAsking(null)}>
              Cancelar
            </Button>
            <Button disabled={!agreed} onClick={handleAgree}>
              Enviar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
