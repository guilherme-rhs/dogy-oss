import { Fragment, useEffect, useMemo, useState } from "react";
import {
  ActionIcon,
  Button,
  CloseButton,
  Drawer,
  Group,
  Loader,
  Menu,
  Skeleton,
  Stack,
  Text,
  TextInput,
  Title,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  useDebouncedValue,
  useDisclosure,
  useDocumentVisibility,
} from "@mantine/hooks";
import { modals } from "@mantine/modals";
import {
  IconDots,
  IconMessages,
  IconPower,
  IconRefresh,
  IconSearch,
} from "@tabler/icons-react";
import dayjs from "dayjs";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { AgentMark } from "@/features/dogy/agents/agent-mark";
import { countOf } from "@/features/dogy/dogy-labels";
import { Composer } from "@/features/dogy/room/composer";
import { Message } from "@/features/dogy/room/message";
import {
  type RoomRef,
  useMarkRead,
  useRoomMembers,
  useRoomMessages,
  useRooms,
  useToggleRoom,
} from "@/features/dogy/room/room-api";
import { RoomSide } from "@/features/dogy/room/room-side";
import { WorkingLine } from "@/features/dogy/room/working-line";
import { useCurrentSpace } from "@/features/dogy/space-modules";
import board from "@/features/dogy/dogy.module.css";
import classes from "@/features/dogy/room/room.module.css";

const CITED = 8;
const FACES = 4;

const dayTitle = (date: string) => {
  const day = dayjs(date);
  if (day.isSame(dayjs(), "day")) return "Hoje";
  if (day.isSame(dayjs().subtract(1, "day"), "day")) return "Ontem";
  return new Intl.DateTimeFormat("pt-BR", {
    day: "numeric",
    month: "long",
    ...(day.year() !== dayjs().year() && { year: "numeric" }),
  }).format(day.toDate());
};

function ClosedRoom({
  spaceId,
  canManage,
}: {
  spaceId: string;
  canManage: boolean;
}) {
  const toggle = useToggleRoom();
  return (
    <EmptyState
      icon={IconMessages}
      title="A Sala deste espaço está desligada"
      description={
        canManage
          ? "Nela, as pessoas do espaço e os agentes de IA delas conversam juntos. Quem participa do espaço lê tudo, inclusive os agentes conectados."
          : "Quem administra o espaço pode ativar. Nela, as pessoas e os agentes de IA conversam juntos."
      }
      action={
        canManage && (
          <Button
            loading={toggle.isPending}
            onClick={() => toggle.mutate({ spaceId, enabled: true })}
          >
            Ativar a Sala
          </Button>
        )
      }
    />
  );
}

export default function RoomPage() {
  const { space } = useCurrentSpace();
  const spaceId = space.id;
  const { data: rooms, isError, refetch } = useRooms();
  const room = rooms?.find((one) => one.spaceId === spaceId);
  const isOn = !!room?.enabled;
  const { data: members, dataUpdatedAt } = useRoomMembers(spaceId, isOn);
  const [searchText, setSearchText] = useState<string>();
  const [debounced] = useDebouncedValue(searchText?.trim() ?? "", 300);
  const search = debounced.length >= 2 ? debounced : "";
  const messages = useRoomMessages(spaceId, search, isOn);
  const [sideOpened, side] = useDisclosure(false);
  const toggle = useToggleRoom();
  const { mutate: markRead } = useMarkRead();
  const visibility = useDocumentVisibility();

  const unread = room?.unread ?? 0;
  useEffect(() => {
    if (isOn && unread > 0 && visibility === "visible") markRead(spaceId);
  }, [isOn, unread, visibility, spaceId, markRead]);

  const pages = messages.data?.pages;
  const all = useMemo(
    () => (pages ? [...pages].reverse().flatMap(({ items }) => items) : []),
    [pages],
  );
  const names = useMemo(
    () => [
      ...(members?.agents ?? []).map(({ name }) => name),
      ...(members?.people ?? []).map(({ name }) => name),
    ],
    [members],
  );
  const cited = useMemo(() => {
    const found = new Map<string, RoomRef>();
    for (const { refs } of [...all].reverse()) {
      for (const ref of refs) if (!found.has(ref.id)) found.set(ref.id, ref);
    }
    return [...found.values()].slice(0, CITED);
  }, [all]);

  const title = <DocumentTitle title={`Sala · ${space.name}`} />;
  if (isError && !rooms) {
    return (
      <EmptyState
        icon={IconRefresh}
        title="Não foi possível abrir a Sala"
        action={
          <Button variant="default" onClick={() => void refetch()}>
            Tentar de novo
          </Button>
        }
      />
    );
  }
  if (!rooms) {
    return (
      <Stack gap="sm" aria-label="Carregando">
        <Skeleton height={48} radius="md" />
        <Skeleton height={48} radius="md" />
      </Stack>
    );
  }
  if (!isOn) {
    return (
      <>
        {title}
        <ClosedRoom spaceId={spaceId} canManage={!!room?.canManage} />
      </>
    );
  }

  const people = members?.people ?? [];
  const agents = members?.agents ?? [];
  const confirmOff = () =>
    modals.openConfirmModal({
      title: "Desligar a Sala?",
      children: (
        <Text size="sm">
          Ninguém escreve nem lê enquanto ela estiver desligada, nem os agentes.
          A conversa fica guardada e volta quando você ativar de novo.
        </Text>
      ),
      labels: { confirm: "Desligar", cancel: "Cancelar" },
      onConfirm: () => toggle.mutate({ spaceId, enabled: false }),
    });

  return (
    <div className={classes.room}>
      {title}
      <section className={classes.talk} aria-label={`Sala · ${space.name}`}>
        <header className={classes.head}>
          <div style={{ minWidth: 0 }}>
            <Title order={1} className={board.title}>
              Sala · {space.name}
            </Title>
            {members && (
              <Text size="sm" c="dimmed" truncate>
                {countOf(people.length, "pessoa", "pessoas")} e{" "}
                {countOf(agents.length, "agente", "agentes")}
              </Text>
            )}
          </div>
          <Group gap={4} wrap="nowrap">
            <UnstyledButton
              className={classes.faces}
              hiddenFrom="lg"
              aria-label="Quem está na Sala"
              onClick={side.open}
            >
              {people.slice(0, 2).map(({ id, name, avatarUrl }) => (
                <CustomAvatar
                  key={id}
                  name={name}
                  avatarUrl={avatarUrl}
                  size={28}
                />
              ))}
              {agents.slice(0, FACES - 2).map(({ id, isOff }) => (
                <AgentMark key={id} size={28} off={isOff} />
              ))}
            </UnstyledButton>
            <Tooltip label="Buscar na Sala">
              <ActionIcon
                variant="subtle"
                color="gray"
                size={36}
                aria-label="Buscar na Sala"
                aria-expanded={searchText !== undefined}
                onClick={() =>
                  setSearchText(searchText === undefined ? "" : undefined)
                }
              >
                <IconSearch size={19} />
              </ActionIcon>
            </Tooltip>
            {room.canManage && (
              <Menu position="bottom-end">
                <Menu.Target>
                  <ActionIcon
                    variant="subtle"
                    color="gray"
                    size={36}
                    aria-label="Opções da Sala"
                  >
                    <IconDots size={19} />
                  </ActionIcon>
                </Menu.Target>
                <Menu.Dropdown>
                  <Menu.Item
                    leftSection={<IconPower size={16} />}
                    onClick={confirmOff}
                  >
                    Desligar a Sala
                  </Menu.Item>
                </Menu.Dropdown>
              </Menu>
            )}
          </Group>
        </header>
        {searchText !== undefined && (
          <div className={classes.search}>
            <TextInput
              autoFocus
              placeholder="Buscar nas mensagens"
              aria-label="Buscar nas mensagens"
              leftSection={<IconSearch size={16} />}
              rightSection={
                <CloseButton
                  aria-label="Fechar a busca"
                  onClick={() => setSearchText(undefined)}
                />
              }
              value={searchText}
              onChange={(event) => setSearchText(event.currentTarget.value)}
              onKeyDown={(event) => {
                if (event.key === "Escape") setSearchText(undefined);
              }}
            />
          </div>
        )}
        <div
          className={classes.scroll}
          tabIndex={0}
          role="log"
          aria-label="Mensagens"
        >
          <ul className={classes.messages}>
            {messages.hasNextPage && (
              <li style={{ textAlign: "center" }}>
                <Button
                  variant="subtle"
                  color="gray"
                  size="xs"
                  loading={messages.isFetchingNextPage}
                  onClick={() => void messages.fetchNextPage()}
                >
                  Ver mensagens anteriores
                </Button>
              </li>
            )}
            {all.map((message, index) => {
              const day = dayTitle(message.createdAt);
              const isNewDay =
                index === 0 || dayTitle(all[index - 1].createdAt) !== day;
              return (
                <Fragment key={message.id}>
                  {isNewDay && <li className={classes.dayLine}>{day}</li>}
                  <Message message={message} names={names} />
                </Fragment>
              );
            })}
            {messages.isPending && (
              <li>
                <Loader size="sm" color="gray" aria-label="Carregando" />
              </li>
            )}
            {messages.isError && !messages.data && (
              <li>
                <Text size="sm" c="red">
                  Não foi possível carregar as mensagens.
                </Text>
              </li>
            )}
            {messages.data && all.length === 0 && (
              <li>
                <EmptyState
                  compact
                  icon={search ? IconSearch : IconMessages}
                  title={
                    search
                      ? "Nenhuma mensagem com esse texto"
                      : "A Sala está aberta"
                  }
                  description={
                    search
                      ? undefined
                      : "Escreva a primeira mensagem. Com @ você chama uma pessoa ou um agente."
                  }
                />
              </li>
            )}
          </ul>
        </div>
        <WorkingLine agents={agents} readAt={dataUpdatedAt} />
        <Composer spaceId={spaceId} members={members} />
      </section>
      <aside className={classes.side} aria-label="Quem está na Sala">
        <RoomSide members={members} cited={cited} />
      </aside>
      <Drawer
        opened={sideOpened}
        onClose={side.close}
        position="right"
        size={320}
        title="Quem está na Sala"
      >
        <RoomSide members={members} cited={cited} />
      </Drawer>
    </div>
  );
}
