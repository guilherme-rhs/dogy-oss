import { useState } from "react";
import {
  Anchor,
  Button,
  Group,
  SegmentedControl,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { useLocalStorage } from "@mantine/hooks";
import { IconCircleCheck, IconFolders, IconRefresh } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useAtomValue } from "jotai";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import headerControls from "@/components/layouts/global/header-controls.module.css";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import {
  useEditableSpaces,
  useItems,
  useMeetings,
  useMoveItem,
  usePeople,
  useProjects,
  useUpdateItem,
  WorkItem,
} from "@/features/dogy/dogy-api";
import { DecisionsBox } from "@/features/dogy/room/decisions-box";
import { useWaitingDecisions } from "@/features/dogy/room/room-api";
import { lastSpaceOf } from "@/features/dogy/components/space-field";
import {
  HomeAction,
  HomeActionFlow,
  HomeButtons,
} from "@/features/dogy/home/home-actions";
import {
  Block,
  FirstRows,
  FirstSteps,
  NextDue,
  PagesBlock,
  ProjectsBlock,
  ReviewRow,
  useRecentPages,
  WeekBlock,
} from "@/features/dogy/home/home-blocks";
import { TaskRow, taskUrl } from "@/features/dogy/home/task-row";
import { showUndoNotice } from "@/features/dogy/home/undo-notice";
import {
  BOARD_COLUMNS,
  BoardColumnId,
  placeIn,
} from "@/features/dogy/work/board-columns";
import { HomeScope, summarizeHome } from "@/features/dogy/work/home";
import { useGetSpacesQuery } from "@/features/space/queries/space-query.ts";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import useUserRole from "@/hooks/use-user-role";
import board from "@/features/dogy/dogy.module.css";
import classes from "@/features/dogy/home/home.module.css";

const greeting = (hour: number) =>
  hour >= 5 && hour < 12 ? "Bom dia" : hour >= 12 && hour < 18 ? "Boa tarde" : "Boa noite";

const longDay = () => {
  const text = new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());
  return text[0].toUpperCase() + text.slice(1);
};

export default function Home() {
  const { t } = useTranslation();
  const user = useAtomValue(userAtom);
  const { isAdmin } = useUserRole();
  const spacesQuery = useGetSpacesQuery({ limit: 100, status: "active" });
  const editableQuery = useEditableSpaces();
  const itemsQuery = useItems();
  const meetingsQuery = useMeetings();
  const projectsQuery = useProjects();
  const { data: people } = usePeople();
  // Not one of the queries below: the Início opens without it.
  const { data: decisions } = useWaitingDecisions();
  const moveItem = useMoveItem();
  const updateItem = useUpdateItem();
  const [scope, setScope] = useLocalStorage<HomeScope>({
    key: "dogyHomeScope",
    defaultValue: "minhas",
    getInitialValueInEffect: false,
  });
  const [action, setAction] = useState<HomeAction | null>(null);

  // The lists also bring archived spaces, which are not for today.
  const active = spacesQuery.data?.items ?? [];
  const activeIds = new Set(active.map(({ id }) => id));
  const recent = useRecentPages(user?.id, activeIds);

  const queries = [
    spacesQuery,
    editableQuery,
    itemsQuery,
    meetingsQuery,
    projectsQuery,
  ];
  const isReady = queries.every(({ data }) => data) && !!user;
  const failed = queries.filter(({ isError, data }) => isError && !data);

  const editable = new Set(editableQuery.data?.map(({ id }) => id));
  const choices = active
    .filter(({ id }) => editable.has(id))
    .map(({ id, slug, name }) => ({ id, slug, name }));
  const canCreate = choices.length > 0;

  const inActive = <T extends { spaceId: string }>(rows: T[] = []) =>
    rows.filter(({ spaceId }) => activeIds.has(spaceId));

  const renderBody = () => {
    if (failed.length > 0) {
      return (
        <EmptyState
          icon={IconRefresh}
          title="Não foi possível carregar o Início"
          action={
            <Button
              variant="default"
              onClick={() => failed.forEach(({ refetch }) => void refetch())}
            >
              Tentar de novo
            </Button>
          }
        />
      );
    }
    if (!isReady) {
      return (
        <Stack gap="sm" aria-label="Carregando">
          {[1, 2, 3, 4].map((row) => (
            <Skeleton key={row} height={48} radius="md" />
          ))}
        </Stack>
      );
    }
    if (active.length === 0) {
      return (
        <EmptyState
          icon={IconFolders}
          title="Você ainda não participa de um espaço"
          description={
            isAdmin
              ? "O espaço guarda as tarefas, reuniões e páginas de um assunto ou equipe."
              : "Peça a um administrador para incluir você em um espaço."
          }
          action={
            isAdmin && (
              <Button component={Link} to="/spaces" variant="default">
                Criar um espaço
              </Button>
            )
          }
        />
      );
    }

    const today = dayjs().format("YYYY-MM-DD");
    const items = inActive(itemsQuery.data);
    const meetings = inActive(meetingsQuery.data);
    const projects = inActive(projectsQuery.data);
    const home = summarizeHome({
      items,
      meetings,
      projects,
      editable,
      people,
      scope,
      userName: user.name,
      today,
    });
    const projectNames = new Map(projects.map(({ id, name }) => [id, name]));
    const waiting = inActive(decisions);
    const isMine = scope === "minhas";

    const place = (item: WorkItem, target: Pick<WorkItem, "status" | "plannedDate">) =>
      moveItem.mutateAsync({ id: item.id, position: item.position, ...target });
    const handleMove = async (item: WorkItem, column: BoardColumnId) => {
      try {
        await place(item, placeIn(column, item, today));
      } catch {
        return; // The mutation shows the message, and the row comes back.
      }
      showUndoNotice(
        item.id,
        <>
          “{item.title}” foi para{" "}
          {BOARD_COLUMNS.find(({ value }) => value === column).label}.
        </>,
        () => {
          const { status, plannedDate } = item;
          place(item, { status, plannedDate }).catch(() => {});
        },
      );
    };
    const handleTake = async (item: WorkItem) => {
      try {
        await updateItem.mutateAsync({ id: item.id, assigneeName: user.name });
      } catch {
        return; // The mutation shows the message.
      }
      showUndoNotice(
        item.id,
        <>
          Agora é sua:{" "}
          <Anchor
            component={Link}
            to={taskUrl(item)}
            size="sm"
            c="inherit"
            underline="always"
          >
            {item.title}
          </Anchor>
        </>,
        () =>
          updateItem.mutate({ id: item.id, assigneeName: item.assigneeName }),
      );
    };
    const rowProps = (item: WorkItem) => ({
      item,
      projectName: projectNames.get(item.projectId),
      today,
      canEdit: editable.has(item.spaceId),
      onMove: handleMove,
    });

    const isClear = home.needs.length + home.reviews.length === 0;
    const withoutDue =
      home.openCount === 0
        ? isMine
          ? "Você não tem nenhuma tarefa aberta."
          : "Nenhuma tarefa aberta."
        : isMine
          ? "Nenhuma das suas tarefas abertas tem prazo marcado."
          : "Nenhuma tarefa aberta tem prazo marcado.";
    const withDate = home.later.filter(({ dueDate }) => dueDate).length;
    const laterTitle =
      withDate === 0
        ? "Sem prazo"
        : withDate === home.later.length
          ? "Mais adiante"
          : "Sem prazo ou mais adiante";
    const hasColumn = projects.length + recent.pages.length > 0;

    return (
      <div className={hasColumn ? classes.columns : classes.column}>
        <div className={classes.column}>
          <DecisionsBox decisions={waiting} />
          {items.length === 0 ? (
            canCreate ? (
              <>
                <FirstSteps
                  space={lastSpaceOf(choices)}
                  hasMeeting={meetings.length > 0}
                  hasPage={recent.pages.length > 0}
                  onPick={setAction}
                />
                {home.reviews.length > 0 && (
                  <Block title="Precisa de você">
                    <ul className={classes.list}>
                      {home.reviews.map((meeting) => (
                        <ReviewRow key={meeting.id} meeting={meeting} />
                      ))}
                    </ul>
                  </Block>
                )}
              </>
            ) : (
              <Text size="sm" c="dimmed">
                Ainda não há tarefas nos seus espaços. Quando alguém criar, os
                prazos aparecem aqui.
              </Text>
            )
          ) : (
            <Block
              title="Precisa de você"
              note="Atrasadas, para hoje e em andamento sem mudança há 7 dias"
              side={
                <div className={headerControls.controls}>
                  <SegmentedControl
                    size="xs"
                    aria-label="De quem são as tarefas"
                    data={[
                      { value: "minhas", label: "Minhas" },
                      { value: "todas", label: "Todas" },
                    ]}
                    value={scope}
                    onChange={(value) => setScope(value as HomeScope)}
                  />
                </div>
              }
            >
              {isClear ? (
                <Group gap="sm" wrap="nowrap" align="flex-start" py="xs">
                  <IconCircleCheck
                    size={22}
                    stroke={1.5}
                    style={{ flex: "none" }}
                  />
                  <div>
                    <Text size="sm" fw={500}>
                      {waiting.length > 0
                        ? "Tarefas em dia"
                        : isMine
                          ? "Tudo em dia com você"
                          : "Tudo em dia"}
                    </Text>
                    <Text size="sm" c="dimmed">
                      {(home.openCount === 0 || !home.nextDue) && withoutDue}{" "}
                      {home.nextDue && (
                        <NextDue item={home.nextDue} today={today} />
                      )}
                    </Text>
                    {home.othersNeed > 0 && (
                      <Anchor
                        component="button"
                        size="sm"
                        c="inherit"
                        underline="always"
                        onClick={() => setScope("todas")}
                      >
                        {home.othersNeed === 1
                          ? "Ver 1 tarefa de outra pessoa que precisa de atenção"
                          : `Ver ${home.othersNeed} tarefas de outras pessoas que precisam de atenção`}
                      </Anchor>
                    )}
                  </div>
                </Group>
              ) : (
                <FirstRows
                  key={scope}
                  limit={8}
                  rows={[...home.reviews, ...home.needs]}
                  render={(row) =>
                    "startsAt" in row ? (
                      <ReviewRow key={row.id} meeting={row} />
                    ) : (
                      <TaskRow key={row.id} {...rowProps(row)} showPerson={!isMine} />
                    )
                  }
                />
              )}
              {home.outsideNeed > 0 && (
                <Text size="sm" c="dimmed" mt="xs">
                  {home.outsideNeed === 1
                    ? "1 tarefa que precisa de atenção está com quem não é usuário do espaço."
                    : `${home.outsideNeed} tarefas que precisam de atenção estão com quem não é usuário do espaço.`}{" "}
                  <Anchor
                    component="button"
                    size="sm"
                    c="inherit"
                    underline="always"
                    onClick={() => setScope("todas")}
                  >
                    Ver em Todas
                  </Anchor>
                </Text>
              )}
              {home.unassigned.length > 0 && (
                <>
                  <Text size="sm" fw={600} mt="lg" mb="xs">
                    Sem responsável
                  </Text>
                  <FirstRows
                    limit={4}
                    rows={home.unassigned}
                    render={(item) => (
                      <TaskRow
                        key={item.id}
                        {...rowProps(item)}
                        onTake={handleTake}
                      />
                    )}
                  />
                </>
              )}
              {home.later.length > 0 && (
                <>
                  <Text size="sm" fw={600} mt="lg" mb="xs">
                    {isMine ? laterTitle : `Suas, ${laterTitle.toLowerCase()}`}
                  </Text>
                  <FirstRows
                    limit={3}
                    rows={home.later}
                    render={(item) => <TaskRow key={item.id} {...rowProps(item)} />}
                  />
                </>
              )}
            </Block>
          )}
          {/* "Tudo em dia" already tells the next date of an empty week. */}
          {(home.week.length > 0 || !isClear) && (
            <WeekBlock
              week={home.week}
              nextDue={home.nextDue}
              today={today}
              mine={isMine}
            />
          )}
        </div>
        {hasColumn && (
          <div className={classes.column}>
            {projects.length > 0 && (
              <ProjectsBlock projects={home.projects} today={today} />
            )}
            {recent.pages.length > 0 && (
              <PagesBlock pages={recent.pages} userId={user.id} />
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className={board.page}>
      <DocumentTitle title={t("Home")} />
      <Group justify="space-between" align="center" gap="md" mb="xl">
        <div>
          <Title order={1} className={board.title}>
            {greeting(new Date().getHours())}
            {user && `, ${user.name.trim().split(/\s+/)[0]}`}
          </Title>
          <Text size="sm" c="dimmed">
            {longDay()}
          </Text>
        </div>
        {canCreate && <HomeButtons onPick={setAction} />}
      </Group>
      {renderBody()}
      {action && canCreate && (
        <HomeActionFlow
          action={action}
          spaces={choices}
          userName={user?.name ?? ""}
          onClose={() => setAction(null)}
        />
      )}
    </div>
  );
}
