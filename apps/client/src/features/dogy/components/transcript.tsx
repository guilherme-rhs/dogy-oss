import { useState } from "react";
import {
  Anchor,
  Avatar,
  Button,
  FileButton,
  Group,
  Stack,
  Text,
  Textarea,
  Title,
  UnstyledButton,
} from "@mantine/core";
import { IconFileImport, IconUpload } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { notifications } from "@mantine/notifications";
import {
  MeetingDetails,
  TranscriptSegment,
  useImportTranscript,
  useLinks,
} from "../dogy-api";
import { formatClock } from "../dogy-labels";
import { ItemModal } from "./item-modal";
import classes from "../dogy.module.css";

interface Props {
  meeting: MeetingDetails;
  playingMs: number | null;
  onSeek: (ms: number) => void;
  readOnly?: boolean;
}

/** Reads UTF-8, and the older Windows encoding when UTF-8 does not fit. */
export async function readText(file: Blob): Promise<string> {
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

/** The same text that the server keeps in the link between meeting and task. */
const excerptOf = ({ speaker, text }: TranscriptSegment) =>
  speaker ? `${speaker}: ${text}` : text;

export function Transcript({ meeting, playingMs, onSeek, readOnly }: Props) {
  const { segments } = meeting;
  const [importing, setImporting] = useState(false);
  const [picked, setPicked] = useState<TranscriptSegment | null>(null);
  const { data: links = [] } = useLinks("meeting", meeting.id);
  // The link keeps the excerpt, so a new import does not lose the tasks.
  const tasks = new Map(
    links
      .filter(({ node, excerpt }) => node.type === "task" && excerpt)
      .map(({ node, excerpt }) => [excerpt, node]),
  );
  const playing =
    playingMs === null
      ? undefined
      : segments
          .filter(({ startMs }) => startMs !== null && startMs <= playingMs)
          .at(-1);

  return (
    <section aria-labelledby="dogy-transcript">
      <Group justify="space-between" mb="xs">
        <Title order={2} id="dogy-transcript" className={classes.sectionTitle}>
          Transcrição
        </Title>
        {segments.length > 0 && !importing && !readOnly && (
          <Button
            variant="default"
            size="xs"
            leftSection={<IconFileImport size={14} />}
            onClick={() => setImporting(true)}
          >
            Trocar transcrição
          </Button>
        )}
      </Group>

      {readOnly && segments.length === 0 ? (
        <Text size="sm" c="dimmed">
          Sem transcrição.
        </Text>
      ) : importing || segments.length === 0 ? (
        <TranscriptImport
          meeting={meeting}
          onDone={() => setImporting(false)}
        />
      ) : (
        segments.map((segment) => {
          const task = tasks.get(excerptOf(segment));
          return (
            <div
              key={segment.id}
              className={classes.speech}
              data-playing={segment === playing || undefined}
            >
              <Avatar
                name={segment.speaker ?? "?"}
                color="initials"
                size={28}
              />
              <div>
                <Group gap="xs">
                  <Text size="sm" fw={600}>
                    {segment.speaker ?? "Sem nome"}
                  </Text>
                  {segment.startMs !== null && (
                    <UnstyledButton
                      className={classes.time}
                      c="dimmed"
                      disabled={!meeting.audioMime}
                      title={
                        meeting.audioMime ? "Ouvir a partir daqui" : undefined
                      }
                      onClick={() => onSeek(segment.startMs)}
                    >
                      {formatClock(segment.startMs)}
                    </UnstyledButton>
                  )}
                </Group>
                <Text size="sm">{segment.text}</Text>
              </div>
              {task ? (
                <Anchor component={Link} to={task.url} size="xs" ta="right">
                  {task.label.split(" ")[0]} criada
                </Anchor>
              ) : (
                !readOnly && (
                  <Button
                    variant="default"
                    size="compact-sm"
                    data-make-task
                    onClick={() => setPicked(segment)}
                  >
                    Virar tarefa
                  </Button>
                )
              )}
            </div>
          );
        })
      )}

      {picked && (
        <ItemModal
          spaceId={meeting.spaceId}
          item={{
            title: picked.text.slice(0, 120),
            description: excerptOf(picked),
          }}
          excerpt={{ meetingId: meeting.id, segmentIds: [picked.id] }}
          onClose={() => setPicked(null)}
          onCreated={(item) =>
            notifications.show({
              message: `DOG-${item.number} criada e ligada a esta reunião.`,
            })
          }
        />
      )}
    </section>
  );
}

function TranscriptImport({
  meeting,
  onDone,
}: {
  meeting: MeetingDetails;
  onDone: () => void;
}) {
  const importTranscript = useImportTranscript();
  const [content, setContent] = useState("");
  const hasTranscript = meeting.segments.length > 0;

  const handleImport = async () => {
    if (
      hasTranscript &&
      !window.confirm("A transcrição atual será trocada pela nova. Continuar?")
    ) {
      return;
    }
    try {
      await importTranscript.mutateAsync({ meetingId: meeting.id, content });
      onDone();
    } catch {
      // The mutation shows the message.
    }
  };

  return (
    <Stack gap="sm" className={classes.panel}>
      <Text size="sm">
        Cole a transcrição ou abra um arquivo .txt, .vtt ou .srt. Para separar
        por pessoa, use “Nome: fala”.
      </Text>
      <Textarea
        aria-label="Texto da transcrição"
        placeholder={"[00:12] Ana: Bom dia, vamos começar."}
        autosize
        minRows={6}
        maxRows={16}
        maxLength={900_000}
        value={content}
        onChange={(event) => setContent(event.currentTarget.value)}
      />
      <Group gap="xs">
        <Button
          disabled={!content.trim()}
          loading={importTranscript.isPending}
          onClick={handleImport}
        >
          Importar
        </Button>
        <FileButton
          accept=".txt,.vtt,.srt"
          onChange={async (file) => file && setContent(await readText(file))}
        >
          {(props) => (
            <Button
              {...props}
              variant="default"
              leftSection={<IconUpload size={16} />}
            >
              Abrir arquivo
            </Button>
          )}
        </FileButton>
        {hasTranscript && (
          <Button variant="subtle" onClick={onDone}>
            Cancelar
          </Button>
        )}
      </Group>
      {!meeting.transcriptionConfigured && (
        <Text size="xs" c="dimmed">
          A transcrição automática do áudio ainda não está ligada.
        </Text>
      )}
    </Stack>
  );
}
