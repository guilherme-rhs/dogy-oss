import { ReactNode, useState } from "react";
import { Anchor, Button, Progress, Text, Title } from "@mantine/core";
import { IconCheck, IconSparkles, IconStar } from "@tabler/icons-react";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { PageListEntry } from "@/components/common/page-list-entry";
import { useRecentChangesQuery } from "@/features/page/queries/page-query.ts";
import { buildPageUrl, getPageTitle } from "@/features/page/page.utils.ts";
import { getSpaceUrl } from "@/lib/config.ts";
import { formattedDate } from "@/lib/time.ts";
import { EntityIcon, ExampleBadge } from "../components/small-parts";
import { ProjectIcon } from "../components/project-icon";
import type { SpaceChoice } from "../components/space-field";
import type { Meeting, WorkItem } from "../dogy-api";
import { countOf, formatShortDay } from "../dogy-labels";
import { rootIconImage } from "../page-icon-image/page-icon-image.ts";
import { spaceModuleUrl } from "../space-modules";
import type { HomeProject, WeekDay } from "../work/home";
import type { HomeAction } from "./home-actions";
import { taskUrl } from "./task-row";
import board from "../dogy.module.css";
import classes from "./home.module.css";

export const dayName = (date: string, today: string) => {
  const away = dayjs(date).diff(dayjs(today), "day");
  if (away === 0) return "Hoje";
  if (away === 1) return "Amanhã";
  const weekday = new Intl.DateTimeFormat("pt-BR", { weekday: "short" })
    .format(dayjs(date).toDate())
    .replace(".", "");
  return `${weekday[0].toUpperCase()}${weekday.slice(1)}, ${formatShortDay(date)}`;
};

export function Block({
  title,
  note,
  side,
  children,
}: {
  title: string;
  note?: string;
  side?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section aria-label={title}>
      <div className={classes.head}>
        <div>
          <Title order={2} className={board.sectionTitle}>
            {title}
          </Title>
          {note && (
            <Text size="xs" c="dimmed">
              {note}
            </Text>
          )}
        </div>
        {side}
      </div>
      {children}
    </section>
  );
}

/** The first rows, and a button for the others. */
export function FirstRows<T>({
  rows,
  limit,
  render,
}: {
  rows: T[];
  limit: number;
  render: (row: T) => ReactNode;
}) {
  const [all, setAll] = useState(false);
  const hidden = rows.length - limit;
  return (
    <>
      <ul className={classes.list}>
        {(all ? rows : rows.slice(0, limit)).map(render)}
      </ul>
      {hidden > 0 && (
        <Button
          variant="subtle"
          color="gray"
          size="xs"
          mt={4}
          onClick={() => setAll(!all)}
        >
          {all ? "Mostrar menos" : `Mostrar mais ${hidden}`}
        </Button>
      )}
    </>
  );
}

/** The suggestions of a meeting that the person transcribed. */
export function ReviewRow({ meeting }: { meeting: Meeting }) {
  const count = meeting.suggestedTasks;
  const url = `${spaceModuleUrl(meeting.spaceSlug, "reunioes")}/${meeting.id}`;
  return (
    <li className={classes.row}>
      <span className={classes.lead}>
        <IconSparkles size={20} stroke={1.5} />
      </span>
      <div className={classes.main}>
        <Link to={url} className={classes.link}>
          {count === 0
            ? "Resumo sugerido para revisar"
            : count === 1
              ? "1 tarefa sugerida para revisar"
              : `${count} tarefas sugeridas para revisar`}
        </Link>
        <Text size="xs" c="dimmed">
          {meeting.spaceName} · {meeting.title}
        </Text>
      </div>
      <Button component={Link} to={url} size="xs" variant="default">
        Revisar
      </Button>
    </li>
  );
}

export function WeekBlock({
  week,
  nextDue,
  today,
  mine,
}: {
  week: WeekDay[];
  nextDue: WorkItem | null;
  today: string;
  mine: boolean;
}) {
  return (
    <Block
      title="Sua semana"
      note={
        mine
          ? "Próximos 7 dias: seus prazos, sem responsável e reuniões"
          : "Próximos 7 dias: prazos de todos e as reuniões"
      }
    >
      {week.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nenhum prazo nem reunião nos próximos 7 dias.{" "}
          {nextDue && <NextDue item={nextDue} today={today} />}
        </Text>
      ) : (
        <div className={classes.list}>
          {week.map(({ date, meetings, items }) => (
            <div key={date} className={classes.day}>
              <Text size="sm" fw={date === today ? 600 : 500} className={classes.dayName}>
                {dayName(date, today)}
              </Text>
              <ul className={classes.dayEntries}>
                {meetings.map((meeting) => (
                  <li key={meeting.id} className={classes.dayEntry}>
                    <EntityIcon type="meeting" />
                    <div className={classes.main}>
                      <Link
                        to={`${spaceModuleUrl(meeting.spaceSlug, "reunioes")}/${meeting.id}`}
                        className={classes.link}
                      >
                        {meeting.title}
                      </Link>{" "}
                      <ExampleBadge show={meeting.isExample} />
                      <Text size="xs" c="dimmed">
                        {dayjs(meeting.startsAt).format("HH:mm")} ·{" "}
                        {meeting.spaceName}
                      </Text>
                    </div>
                  </li>
                ))}
                {items.map((item) => (
                  <li key={item.id} className={classes.dayEntry}>
                    <EntityIcon type="task" />
                    <div className={classes.main}>
                      <Link to={taskUrl(item)} className={classes.link}>
                        {item.title}
                      </Link>{" "}
                      <ExampleBadge show={item.isExample} />
                      <Text size="xs" c="dimmed">
                        {[
                          "Prazo",
                          item.spaceName,
                          item.assigneeName?.trim() || "Sem responsável",
                        ].join(" · ")}
                      </Text>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </Block>
  );
}

export function NextDue({ item, today }: { item: WorkItem; today: string }) {
  return (
    <>
      Próximo prazo: <Link to={taskUrl(item)} className={classes.link}>{item.title}</Link>
      , {dayName(item.dueDate, today).toLocaleLowerCase("pt-BR")}.
    </>
  );
}

export function ProjectsBlock({
  projects,
  today,
}: {
  projects: HomeProject[];
  today: string;
}) {
  return (
    <Block title="Projetos" note="Os que têm atraso vêm primeiro">
      <FirstRows
        rows={projects}
        limit={5}
        render={({ project, late, stalled, nextDue, isDone }) => {
          const problems = [
            late > 0 && countOf(late, "atrasada", "atrasadas"),
            stalled > 0 && countOf(stalled, "parada", "paradas"),
          ].filter(Boolean);
          const due = nextDue
            ? `Próximo prazo: ${dayName(nextDue, today).toLocaleLowerCase("pt-BR")}`
            : !isDone && project.total > 0 && "Sem próximo prazo";
          return (
            <li key={project.id}>
              <Link
                to={`${spaceModuleUrl(project.spaceSlug, "projetos")}?projeto=${project.id}`}
                className={classes.project}
              >
                <ProjectIcon project={project} size={20} />
                <div className={classes.main}>
                  <div className={classes.projectTop}>
                    <Text size="sm" fw={500} style={{ overflowWrap: "anywhere" }}>
                      {project.name} <ExampleBadge show={project.isExample} />
                    </Text>
                    <Text size="xs" c="dimmed" style={{ whiteSpace: "nowrap" }}>
                      {project.total === 0
                        ? "Sem tarefas"
                        : isDone
                          ? "Concluído"
                          : `${project.done} de ${project.total}`}
                    </Text>
                  </div>
                  {project.total > 0 && (
                    <Progress
                      value={project.percent}
                      size={6}
                      my={6}
                      color="var(--mantine-color-dimmed)"
                      aria-label={`${project.name}: ${project.percent}% concluído`}
                    />
                  )}
                  <Text size="xs" c="dimmed">
                    {project.spaceName}
                    {problems.length > 0 && (
                      <>
                        {" · "}
                        <span
                          className={classes.reason}
                          data-alert={late > 0 || undefined}
                        >
                          {problems.join(", ")}
                        </span>
                      </>
                    )}
                    {due && ` · ${due}`}
                  </Text>
                </div>
              </Link>
            </li>
          );
        }}
      />
    </Block>
  );
}

const RECENT_PAGES = 5;

/** The pages the person changed last, then what the others changed. */
export function useRecentPages(userId: string | undefined, spaceIds: Set<string>) {
  const { data, isPending } = useRecentChangesQuery();
  const pages = (data?.pages[0]?.items ?? []).filter(({ spaceId }) =>
    spaceIds.has(spaceId),
  );
  const mine = pages.filter(({ lastUpdatedById }) => lastUpdatedById === userId);
  const others = pages.filter((page) => !mine.includes(page));
  return { pages: [...mine, ...others].slice(0, RECENT_PAGES), isPending };
}

export function PagesBlock({
  pages,
  userId,
}: {
  pages: ReturnType<typeof useRecentPages>["pages"];
  userId: string;
}) {
  const { t } = useTranslation();
  return (
    <Block
      title="Continuar de onde parou"
      side={
        <Anchor
          component={Link}
          to="/favorites"
          size="sm"
          c="dimmed"
          className={board.tallLink}
        >
          <span className={board.segment}>
            <IconStar size={14} /> Favoritas
          </span>
        </Anchor>
      }
    >
      <ul className={classes.list}>
        {pages.map((page) => (
          <li key={page.id} className={classes.row}>
            <div className={classes.main}>
              <PageListEntry
                to={buildPageUrl(page.space.slug, page.slugId, page.title)}
                title={getPageTitle(page.title, page.isBase, t)}
                icon={page.icon}
                iconImage={rootIconImage(page)}
                isBase={page.isBase}
                colorSource={page}
                meta={
                  <span className={classes.pageMeta}>
                    {[
                      page.space.name,
                      page.lastUpdatedById !== userId && page.lastUpdatedBy?.name,
                      formattedDate(page.updatedAt),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                }
              />
            </div>
          </li>
        ))}
      </ul>
    </Block>
  );
}

/** What a new account sees until it has a task. */
export function FirstSteps({
  space,
  hasMeeting,
  hasPage,
  onPick,
}: {
  space: SpaceChoice;
  hasMeeting: boolean;
  hasPage: boolean;
  onPick: (action: HomeAction) => void;
}) {
  const steps = [
    {
      title: "Crie a primeira tarefa",
      text: "Com prazo, ela aparece aqui no dia certo.",
      isDone: false,
      action: (
        <Button size="xs" onClick={() => onPick("tarefa")}>
          Criar tarefa
        </Button>
      ),
    },
    {
      title: "Marque uma reunião",
      text: "Dá para gravar a chamada e tirar as tarefas da conversa.",
      isDone: hasMeeting,
      action: (
        <Button size="xs" variant="default" onClick={() => onPick("reuniao")}>
          Criar reunião
        </Button>
      ),
    },
    {
      title: "Escreva a primeira página",
      text: "O lugar das ideias, decisões e documentos do projeto.",
      isDone: hasPage,
      action: (
        <Button
          size="xs"
          variant="default"
          component={Link}
          to={getSpaceUrl(space.slug)}
        >
          Abrir {space.name}
        </Button>
      ),
    },
  ];
  return (
    <Block title="Primeiros passos" note="Três coisas para o Início trabalhar por você">
      <ol className={classes.list}>
        {steps.map(({ title, text, isDone, action }, index) => (
          <li key={title} className={classes.step}>
            <span className={classes.stepNumber}>
              {isDone ? <IconCheck size={14} aria-label="Feito" /> : index + 1}
            </span>
            <div className={classes.main}>
              <Text size="sm" fw={500} c={isDone ? "dimmed" : undefined}>
                {title}
              </Text>
              <Text size="xs" c="dimmed">
                {text}
              </Text>
            </div>
            {!isDone && action}
          </li>
        ))}
      </ol>
    </Block>
  );
}
