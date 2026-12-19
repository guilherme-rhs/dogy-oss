import { RefObject, useEffect, useRef, useState } from "react";
import { Button, FileButton, Group, Stack, Text } from "@mantine/core";
import {
  IconMicrophone,
  IconPlayerStopFilled,
  IconUpload,
} from "@tabler/icons-react";
import { MeetingDetails, useUploadAudio } from "../dogy-api";
import { formatClock } from "../dogy-labels";
import classes from "../dogy.module.css";

interface Props {
  meeting: MeetingDetails;
  audioRef: RefObject<HTMLAudioElement>;
  onTime: (ms: number) => void;
  readOnly?: boolean;
}

export function MeetingAudio({ meeting, audioRef, onTime, readOnly }: Props) {
  const upload = useUploadAudio(meeting.id);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!startedAt) return;
    const timer = setInterval(() => setElapsed(Date.now() - startedAt), 500);
    return () => clearInterval(timer);
  }, [startedAt]);

  useEffect(
    () => () => {
      // Leaving the page turns the microphone off and drops the recording.
      const recorder = recorderRef.current;
      if (!recorder) return;
      recorder.onstop = null;
      recorder.stream.getTracks().forEach((track) => track.stop());
    },
    [],
  );

  const confirmReplace = () =>
    !meeting.audioMime ||
    window.confirm("Esta reunião já tem um áudio. Trocar pelo novo?");

  const startRecording = async () => {
    if (!confirmReplace()) return;
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const recorder = new MediaRecorder(stream);
      const parts: Blob[] = [];
      recorder.ondataavailable = (event) => parts.push(event.data);
      recorder.onstop = () => {
        stream.getTracks().forEach((track) => track.stop());
        recorderRef.current = null;
        setStartedAt(null);
        upload.mutate(new Blob(parts, { type: recorder.mimeType }));
      };
      recorder.start(1000);
      recorderRef.current = recorder;
      setElapsed(0);
      setStartedAt(Date.now());
    } catch {
      setError(
        "Não consegui usar o microfone. Confira se há um ligado e se o navegador tem permissão.",
      );
    }
  };

  const handleFile = (file: File | null) => {
    if (file && confirmReplace()) upload.mutate(file);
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
      {!readOnly && (
        <Group gap="xs">
          {startedAt ? (
            <>
              <Button
                color="red"
                leftSection={<IconPlayerStopFilled size={16} />}
                onClick={() => recorderRef.current?.stop()}
              >
                Parar e guardar
              </Button>
              <span className={classes.recordingDot} />
              <Text size="sm" role="timer">
                Gravando {formatClock(elapsed)}
              </Text>
            </>
          ) : (
            <>
              <Button
                variant="default"
                leftSection={<IconMicrophone size={16} />}
                loading={upload.isPending}
                onClick={startRecording}
              >
                Gravar áudio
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
      {error && (
        <Text size="sm" c="red" role="alert">
          {error}
        </Text>
      )}
    </Stack>
  );
}
