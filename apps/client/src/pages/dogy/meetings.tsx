import headerControls from "@/components/layouts/global/header-controls.module.css";
import { useState } from "react";
import { Button, Group, Text, Title } from "@mantine/core";
import { IconMicrophone, IconPlus, IconVolume } from "@tabler/icons-react";
import clsx from "clsx";
import { Link, useNavigate } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { MeetingModal } from "@/features/dogy/components/meeting-modal";
import {
  EntityIcon,
  ExampleBadge,
} from "@/features/dogy/components/small-parts";
import { Meeting, useMeetings } from "@/features/dogy/dogy-api";
import { spaceModuleUrl, useCurrentSpace } from "@/features/dogy/space-modules";
import { formatMoment } from "@/features/dogy/dogy-labels";
import classes from "@/features/dogy/dogy.module.css";

const countLines = (count: number) =>
  count ? `${count} falas` : "Sem transcrição";

/** What there is to read, for this person. */
const contentOf = (meeting: Meeting) =>
  meeting.transcriptAccess === "restrito"
    ? "Só o resumo"
    : countLines(meeting.segmentCount);

export default function Meetings() {
  const { space, canEdit } = useCurrentSpace();
  const { data: meetings, isError } = useMeetings(space.id);
  const baseUrl = spaceModuleUrl(space.slug, "reunioes");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();

  return (
    <div className={clsx(classes.page, classes.narrow)}>
      <DocumentTitle title={`Reuniões - ${space.name}`} />
      <Group justify="space-between" className={headerControls.controls} mb="lg">
        <Title order={1} className={classes.title}>
          Reuniões
        </Title>
        {canEdit && (
          <Button
            variant="default"
            leftSection={<IconPlus size={16} />}
            onClick={() => setCreating(true)}
          >
            Nova reunião
          </Button>
        )}
      </Group>

      {isError && <Text c="red">Não foi possível carregar as reuniões.</Text>}
      {meetings?.length === 0 && (
        <EmptyState
          icon={IconMicrophone}
          title="Nenhuma reunião ainda"
          description={
            canEdit
              ? "Crie uma para gravar o áudio ou importar a transcrição."
              : undefined
          }
        />
      )}
      {!!meetings?.length && (
        <div className={classes.rows}>
          {meetings.map((meeting) => (
            <Link
              key={meeting.id}
              to={`${baseUrl}/${meeting.id}`}
              className={classes.row}
            >
              <EntityIcon type="meeting" />
              <div style={{ flex: 1, minWidth: 0 }}>
                <Group gap="xs">
                  <Text size="sm" fw={600}>
                    {meeting.title}
                  </Text>
                  <ExampleBadge show={meeting.isExample} />
                </Group>
                <Text size="xs" c="dimmed" lineClamp={1}>
                  {[formatMoment(meeting.startsAt), meeting.participants]
                    .filter(Boolean)
                    .join(" · ")}
                </Text>
                <Text size="xs" c="dimmed" hiddenFrom="xs">
                  {contentOf(meeting)}
                  {meeting.audioMime && " · Tem áudio"}
                </Text>
              </div>
              <Group gap="sm" wrap="nowrap" visibleFrom="xs">
                {meeting.audioMime && (
                  <IconVolume size={16} role="img" aria-label="Tem áudio" />
                )}
                <Text size="xs" c="dimmed">
                  {contentOf(meeting)}
                </Text>
              </Group>
            </Link>
          ))}
        </div>
      )}

      {creating && (
        <MeetingModal
          spaceId={space.id}
          onClose={() => setCreating(false)}
          onCreated={({ id }) => navigate(`${baseUrl}/${id}`)}
        />
      )}
    </div>
  );
}
