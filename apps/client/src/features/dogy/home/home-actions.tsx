import { useState } from "react";
import {
  Anchor,
  Button,
  Modal,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { notifications } from "@mantine/notifications";
import {
  IconCheckbox,
  IconMicrophone,
  IconScreenShare,
} from "@tabler/icons-react";
import dayjs from "dayjs";
import { Link, useNavigate } from "react-router-dom";
import headerControls from "@/components/layouts/global/header-controls.module.css";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { ItemModal } from "../components/item-modal";
import { ASK_TO_RECORD } from "../components/meeting-audio";
import { MeetingModal } from "../components/meeting-modal";
import {
  lastSpaceOf,
  SpaceChoice,
  SpaceField,
} from "../components/space-field";
import { Meeting, useCreateMeeting } from "../dogy-api";
import { spaceModuleUrl } from "../space-modules";
import { taskUrl } from "./task-row";
import classes from "./home.module.css";
import clsx from "clsx";

export type HomeAction = "tarefa" | "reuniao" | "chamada";

const meetingUrl = (meeting: Meeting) =>
  `${spaceModuleUrl(meeting.spaceSlug, "reunioes")}/${meeting.id}`;

/** Phones cannot share the sound of a call. */
const canRecordCall = () => !!navigator.mediaDevices?.getDisplayMedia;

export function HomeButtons({ onPick }: { onPick: (action: HomeAction) => void }) {
  return (
    <div className={clsx(headerControls.controls, classes.actions)}>
      <Button
        variant="default"
        leftSection={<IconCheckbox size={16} />}
        onClick={() => onPick("tarefa")}
      >
        Nova tarefa
      </Button>
      <Button
        variant="default"
        leftSection={<IconMicrophone size={16} />}
        onClick={() => onPick("reuniao")}
      >
        Nova reunião
      </Button>
      {canRecordCall() && (
        <Button
          variant="default"
          leftSection={<IconScreenShare size={16} />}
          onClick={() => onPick("chamada")}
        >
          Gravar chamada
        </Button>
      )}
    </div>
  );
}

interface FlowProps {
  action: HomeAction;
  /** Where the person can create. At least one. */
  spaces: SpaceChoice[];
  userName: string;
  onClose: () => void;
}

export function HomeActionFlow({ action, spaces, userName, onClose }: FlowProps) {
  const navigate = useNavigate();
  const spaceId = lastSpaceOf(spaces).id;

  if (action === "tarefa") {
    return (
      <ItemModal
        spaceId={spaceId}
        spaces={spaces}
        item={{ assigneeName: userName }}
        onClose={onClose}
        onCreated={(item) =>
          // It can land in any list of this page, so give the way to it.
          notifications.show({
            message: (
              <>
                Tarefa criada em {item.spaceName}.{" "}
                <Anchor component={Link} to={taskUrl(item)} size="sm">
                  Abrir
                </Anchor>
              </>
            ),
          })
        }
      />
    );
  }
  if (action === "reuniao") {
    return (
      <MeetingModal
        spaceId={spaceId}
        spaces={spaces}
        onClose={onClose}
        onCreated={(meeting) => navigate(meetingUrl(meeting))}
      />
    );
  }
  return <CallModal spaceId={spaceId} spaces={spaces} onClose={onClose} />;
}

/** A recording belongs to a meeting, so this makes one and opens it. */
function CallModal({
  spaceId: firstSpaceId,
  spaces,
  onClose,
}: {
  spaceId: string;
  spaces: SpaceChoice[];
  onClose: () => void;
}) {
  const navigate = useNavigate();
  const createMeeting = useCreateMeeting();
  const [spaceId, setSpaceId] = useState(firstSpaceId);
  const [title, setTitle] = useState(() =>
    dayjs().format("[Chamada de] DD/MM [às] HH:mm"),
  );

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    try {
      const meeting = await createMeeting.mutateAsync({
        spaceId,
        title: title.trim(),
        startsAt: new Date().toISOString(),
      });
      navigate(meetingUrl(meeting), { state: { [ASK_TO_RECORD]: true } });
    } catch {
      // The mutation shows the message. The form stays open with the text.
    }
  };

  return (
    <Modal opened onClose={onClose} title="Gravar chamada">
      <form onSubmit={handleSubmit}>
        <Stack gap="sm">
          <Text size="sm">
            A gravação fica em uma reunião. Ao continuar, o Dogy cria a reunião
            e abre a gravação.
          </Text>
          <SpaceField spaces={spaces} value={spaceId} onChange={setSpaceId} />
          <TextInput
            label="Título"
            data-autofocus
            maxLength={300}
            value={title}
            onChange={(event) => setTitle(event.currentTarget.value)}
          />
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button
            type="submit"
            disabled={!title.trim()}
            loading={createMeeting.isPending}
          >
            Continuar
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}
