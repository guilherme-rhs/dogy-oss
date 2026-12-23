import { useRef, useState } from "react";
import { Anchor, Button, Group, List, Stack, Text, Title } from "@mantine/core";
import { IconArrowLeft, IconLock, IconMicrophone } from "@tabler/icons-react";
import { Link, Navigate, useNavigate, useParams } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { DigestReview } from "@/features/dogy/components/digest-review";
import { LinksPanel } from "@/features/dogy/components/links-panel";
import { MeetingAudio } from "@/features/dogy/components/meeting-audio";
import { MeetingModal } from "@/features/dogy/components/meeting-modal";
import { ExampleBadge } from "@/features/dogy/components/small-parts";
import { PlainText } from "@/features/dogy/components/plain-text";
import { Transcript } from "@/features/dogy/components/transcript";
import { Transcribe } from "@/features/dogy/components/transcribe";
import { useDeleteMeeting, useMeeting } from "@/features/dogy/dogy-api";
import { spaceModuleUrl, useCurrentSpace } from "@/features/dogy/space-modules";
import { formatMoment } from "@/features/dogy/dogy-labels";
import classes from "@/features/dogy/dogy.module.css";

export default function MeetingPage() {
  const { meetingId } = useParams();
  // A new key clears the picked excerpts and the recorder between meetings.
  return <MeetingContent key={meetingId} id={meetingId} />;
}

function LineList({ title, lines }: { title: string; lines: string[] }) {
  if (lines.length === 0) return null;
  return (
    <section className={classes.panel}>
      <Title order={2} className={classes.sectionTitle} mb="xs">
        {title}
      </Title>
      <List size="sm" spacing={4}>
        {lines.map((line, i) => (
          <List.Item key={i}>{line}</List.Item>
        ))}
      </List>
    </section>
  );
}

function MeetingContent({ id }: { id: string }) {
  const { space, canEdit } = useCurrentSpace();
  const listUrl = spaceModuleUrl(space.slug, "reunioes");
  const { data: meeting, isError } = useMeeting(id);
  const deleteMeeting = useDeleteMeeting();
  const navigate = useNavigate();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [editing, setEditing] = useState(false);
  const [playingMs, setPlayingMs] = useState<number | null>(null);

  if (isError) {
    return (
      <EmptyState
        icon={IconMicrophone}
        title="Reunião não encontrada"
        action={
          <Button component={Link} to={listUrl} variant="default">
            Ver reuniões
          </Button>
        }
      />
    );
  }
  if (!meeting) return null;
  if (meeting.spaceId !== space.id) {
    const url = spaceModuleUrl(meeting.spaceSlug, "reunioes");
    return <Navigate to={`${url}/${id}`} replace />;
  }

  const handleSeek = (ms: number) => {
    const audio = audioRef.current;
    if (!audio) return;
    audio.currentTime = ms / 1000;
    void audio.play();
  };

  const handleDelete = async () => {
    if (!window.confirm(`Excluir a reunião "${meeting.title}"?`)) return;
    try {
      await deleteMeeting.mutateAsync(id);
      navigate(listUrl, { replace: true });
    } catch {
      // The mutation shows the message.
    }
  };

  const isRestricted = meeting.transcriptAccess === "restrito";
  // What the whole space reads. It takes the main column when the speech is reserved.
  const shared = (
    <>
      <section className={classes.panel}>
        <Title order={2} className={classes.sectionTitle} mb="xs">
          Resumo e decisões
        </Title>
        {meeting.notes ? (
          <PlainText content={meeting.notes} compact />
        ) : (
          <Text size="sm" c="dimmed">
            Nada escrito ainda.
          </Text>
        )}
      </section>
      <LineList title="Assuntos" lines={meeting.topics} />
      <LineList title="Demandas" lines={meeting.demands} />
    </>
  );

  return (
    <div className={classes.page}>
      <DocumentTitle title={meeting.title} />
      <Anchor
        component={Link}
        to={listUrl}
        size="sm"
        c="dimmed"
        className={classes.tallLink}
      >
        <span className={classes.segment}>
          <IconArrowLeft size={14} /> Reuniões
        </span>
      </Anchor>
      <Group justify="space-between" align="flex-start" mt="xs" mb="lg">
        <div>
          <Group gap="xs">
            <Title order={1} className={classes.documentTitle}>
              {meeting.title}
            </Title>
            <ExampleBadge show={meeting.isExample} />
          </Group>
          <Text size="sm" c="dimmed">
            {[formatMoment(meeting.startsAt), meeting.participants]
              .filter(Boolean)
              .join(" · ")}
          </Text>
        </div>
        {canEdit && (
          <Group gap="xs">
            {(!isRestricted || !meeting.transcriptOwnerName) && (
              <Button variant="subtle" color="red" onClick={handleDelete}>
                Excluir
              </Button>
            )}
            <Button variant="default" onClick={() => setEditing(true)}>
              Editar
            </Button>
          </Group>
        )}
      </Group>

      <div className={classes.split}>
        <Stack gap={isRestricted ? "md" : "xl"}>
          {meeting.digestDraft && canEdit && (
            <DigestReview
              key={JSON.stringify(meeting.digestDraft)}
              meeting={meeting}
              draft={meeting.digestDraft}
            />
          )}
          {isRestricted ? (
            <>
              <section className={classes.panel}>
                <Title order={2} className={classes.sectionTitle} mb="xs">
                  <span className={classes.segment}>
                    <IconLock size={16} /> Falas e áudio reservados
                  </span>
                </Title>
                <Text size="sm">
                  {meeting.transcriptOwnerName
                    ? `Só ${meeting.transcriptOwnerName}, que transcreveu esta reunião, lê as falas e ouve o áudio.`
                    : "Só quem transcreveu esta reunião lê as falas e ouve o áudio."}{" "}
                  Nem administradores têm acesso. O resumo, os assuntos, as
                  demandas e as tarefas são de todos do espaço.
                </Text>
              </section>
              {shared}
            </>
          ) : (
            <>
              <MeetingAudio
                meeting={meeting}
                audioRef={audioRef}
                onTime={setPlayingMs}
                readOnly={!canEdit}
              />
              {canEdit && <Transcribe meeting={meeting} />}
              <Transcript
                meeting={meeting}
                playingMs={playingMs}
                onSeek={handleSeek}
                readOnly={!canEdit}
              />
            </>
          )}
        </Stack>
        <Stack gap="md">
          {!isRestricted && shared}
          <section className={classes.panel}>
            <Title order={2} className={classes.sectionTitle} mb="xs">
              Ligações
            </Title>
            <LinksPanel
              type="meeting"
              id={id}
              spaceId={space.id}
              readOnly={!canEdit}
            />
          </section>
        </Stack>
      </div>

      {editing && (
        <MeetingModal
          spaceId={space.id}
          meeting={meeting}
          onClose={() => setEditing(false)}
        />
      )}
    </div>
  );
}
