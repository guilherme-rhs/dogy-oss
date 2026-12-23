import { RefObject, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Button,
  Checkbox,
  FileButton,
  Group,
  Modal,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconDownload,
  IconMicrophone,
  IconPlayerStopFilled,
  IconScreenShare,
  IconUpload,
} from "@tabler/icons-react";
import {
  CallRecording,
  openRecording,
  RecordingError,
  RecordingSource,
} from "../call-recorder";
import { isTranscribing, MeetingDetails, useUploadAudio } from "../dogy-api";
import { formatClock } from "../dogy-labels";
import classes from "../dogy.module.css";

interface Props {
  meeting: MeetingDetails;
  audioRef: RefObject<HTMLAudioElement>;
  onTime: (ms: number) => void;
  readOnly?: boolean;
}

/** In the navigation state, opens the page at "Gravar chamada". */
export const ASK_TO_RECORD = "gravarChamada";

const warnBeforeLeaving = (event: BeforeUnloadEvent) => event.preventDefault();

export function MeetingAudio({ meeting, audioRef, onTime, readOnly }: Props) {
  const upload = useUploadAudio(meeting.id);
  const recordingRef = useRef<CallRecording | null>(null);
  const { state, pathname } = useLocation();
  const navigate = useNavigate();
  const fromHome = !!state?.[ASK_TO_RECORD];
  const [asking, setAsking] = useState<RecordingSource | null>(
    fromHome && !readOnly ? "chamada" : null,
  );
  const [told, setTold] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [canRetry, setCanRetry] = useState(false);
  const [simpleSound, setSimpleSound] = useState(false);
  const [silent, setSilent] = useState(false);
  /** A recording that the server did not take yet. */
  const [unsaved, setUnsaved] = useState<Blob | null>(null);

  useEffect(() => {
    // Ask once: a reload or the back button does not ask again.
    if (fromHome) navigate(pathname, { replace: true, state: null });
  }, [fromHome, navigate, pathname]);

  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => {
      setElapsed(Date.now() - startedAt);
      setSilent(recordingRef.current?.callIsSilent() ?? false);
    }, 500);
    return () => clearInterval(timer);
  }, [startedAt]);

  const atRisk = !!startedAt || !!unsaved;
  useEffect(() => {
    if (!atRisk) return;
    window.addEventListener("beforeunload", warnBeforeLeaving);
    return () => window.removeEventListener("beforeunload", warnBeforeLeaving);
  }, [atRisk]);

  useEffect(
    () => () => {
      // Leaving the page turns everything off and drops the recording.
      const recording = recordingRef.current;
      if (!recording) return;
      recording.recorder.onstop = null;
      recording.release();
    },
    [],
  );

  const confirmReplace = () =>
    !meeting.audioMime ||
    window.confirm("Esta reunião já tem um áudio. Trocar pelo novo?");

  const save = (audio: Blob) => {
    setUnsaved(audio);
    upload.mutate(audio, { onSuccess: () => setUnsaved(null) });
  };

  const stop = () => {
    const recorder = recordingRef.current?.recorder;
    if (recorder?.state === "recording") recorder.stop();
  };

  const ask = (source: RecordingSource) => {
    if (!confirmReplace()) return;
    setError(null);
    setTold(false);
    setAsking(source);
  };

  const startRecording = async (source: RecordingSource) => {
    setAsking(null);
    setError(null);
    try {
      const recording = await openRecording(source, stop, simpleSound);
      const { recorder, release } = recording;
      const parts: Blob[] = [];
      recorder.ondataavailable = (event) => parts.push(event.data);
      recorder.onstop = () => {
        release();
        recordingRef.current = null;
        setStartedAt(null);
        save(new Blob(parts, { type: recorder.mimeType }));
      };
      recorder.start(1000);
      recordingRef.current = recording;
      setElapsed(0);
      setSilent(false);
      setStartedAt(Date.now());
    } catch (err) {
      if (err instanceof RecordingError && err.soundFailed) {
        setSimpleSound(!simpleSound);
      }
      setCanRetry(source === "chamada");
      setError(
        err instanceof RecordingError
          ? err.message
          : "Não consegui começar a gravação neste navegador.",
      );
    }
  };

  const handleFile = (file: File | null) => {
    if (file && confirmReplace()) upload.mutate(file);
  };

  const download = () => {
    const url = URL.createObjectURL(unsaved);
    const link = document.createElement("a");
    link.href = url;
    link.download = "reuniao.webm";
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Stack gap="sm">
      {meeting.audioMime && !startedAt && (
        <audio
          ref={audioRef}
          controls
          preload="metadata"
          style={{ width: "100%" }}
          src={`/api/dogy/meetings/${meeting.id}/audio?v=${encodeURIComponent(meeting.updatedAt)}`}
          onTimeUpdate={(event) =>
            onTime(event.currentTarget.currentTime * 1000)
          }
        />
      )}
      {!readOnly && !isTranscribing(meeting) && (
        <Group gap="xs">
          {startedAt ? (
            <>
              <Button
                color="red"
                leftSection={<IconPlayerStopFilled size={16} />}
                onClick={stop}
              >
                Parar e guardar
              </Button>
              <span className={classes.recordingDot} />
              <Text size="sm" role="timer">
                Gravando {formatClock(elapsed)}
              </Text>
            </>
          ) : unsaved && !upload.isPending ? (
            <>
              <Button onClick={() => save(unsaved)}>
                Tentar guardar de novo
              </Button>
              <Button
                variant="default"
                leftSection={<IconDownload size={16} />}
                onClick={download}
              >
                Baixar a gravação
              </Button>
              <Text size="sm" c="red" role="alert">
                A gravação ainda não foi guardada. Não feche esta página.
              </Text>
            </>
          ) : (
            <>
              <Button
                variant="default"
                leftSection={<IconScreenShare size={16} />}
                loading={upload.isPending}
                onClick={() => ask("chamada")}
              >
                Gravar chamada
              </Button>
              <Button
                variant="default"
                leftSection={<IconMicrophone size={16} />}
                disabled={upload.isPending}
                onClick={() => ask("microfone")}
              >
                Gravar microfone
              </Button>
              <FileButton onChange={handleFile} accept="audio/*,video/webm">
                {(props) => (
                  <Button
                    {...props}
                    variant="default"
                    leftSection={<IconUpload size={16} />}
                    disabled={upload.isPending}
                  >
                    Anexar áudio
                  </Button>
                )}
              </FileButton>
            </>
          )}
        </Group>
      )}
      {readOnly && !meeting.audioMime && (
        <Text size="sm" c="dimmed">
          Sem áudio.
        </Text>
      )}
      {startedAt && silent && (
        <Text size="sm" c="red" role="alert">
          Não estou ouvindo a chamada, só o seu microfone. Se alguém está
          falando, pare e grave de novo com o áudio do compartilhamento ligado.
        </Text>
      )}
      {error && (
        <Group gap="xs">
          <Text size="sm" c="red" role="alert">
            {error}
          </Text>
          {canRetry && (
            <Button size="xs" onClick={() => startRecording("chamada")}>
              Tentar de novo
            </Button>
          )}
        </Group>
      )}

      <Modal
        opened={!!asking}
        onClose={() => setAsking(null)}
        title={asking === "chamada" ? "Gravar chamada" : "Gravar microfone"}
      >
        <Stack gap="md">
          {asking === "chamada" && (
            <Text size="sm">
              O navegador vai perguntar o que compartilhar. Se a chamada é no
              navegador, escolha a aba dela. Se é em um programa, escolha a
              janela dele. A tela inteira também serve, mas grava todos os sons
              do computador. Deixe o áudio ligado na parte de baixo da janela de
              escolha. O Dogy guarda só o som, com o seu microfone junto. Use
              fones para não gravar eco.
            </Text>
          )}
          <Checkbox
            label="Já avisei os participantes que vou gravar"
            checked={told}
            onChange={(event) => setTold(event.currentTarget.checked)}
          />
          <Group justify="flex-end">
            <Button variant="default" onClick={() => setAsking(null)}>
              Cancelar
            </Button>
            <Button
              color="red"
              disabled={!told}
              onClick={() => startRecording(asking)}
            >
              Começar a gravar
            </Button>
          </Group>
        </Stack>
      </Modal>
    </Stack>
  );
}
