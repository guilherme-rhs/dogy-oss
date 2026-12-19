import { Avatar, Text, Title } from "@mantine/core";
import dayjs from "dayjs";
import { Link } from "react-router-dom";
import { useItems, useMeetings } from "../dogy-api";
import { spaceModuleUrl } from "../space-modules";
import { formatShortDay, isLate, STATUSES } from "../dogy-labels";
import { EntityIcon, ExampleBadge } from "./small-parts";
import classes from "../dogy.module.css";

function SpaceName({ name }: { name: string }) {
  return (
    <Text size="xs" fw={500} maw={160} truncate title={`Espaço: ${name}`}>
      {name}
    </Text>
  );
}

/** The meetings of today, and the open tasks that are due. */
export function HomeSummary() {
  const { data: items } = useItems();
  const { data: meetings } = useMeetings();
  if (!items || !meetings) return null;

  const today = dayjs().format("YYYY-MM-DD");
  const todayMeetings = meetings
    .filter(({ startsAt }) => dayjs(startsAt).format("YYYY-MM-DD") === today)
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const dueItems = items
    .filter(
      ({ status, dueDate }) =>
        status !== "feito" && dueDate && dueDate <= today,
    )
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return (
    <section>
      <Title order={2} className={classes.sectionTitle} mb="xs">
        Para hoje
      </Title>
      {todayMeetings.length + dueItems.length === 0 ? (
        <Text size="sm" c="dimmed">
          Nada para hoje.
        </Text>
      ) : (
        <div className={classes.rows}>
          {todayMeetings.map((meeting) => (
            <Link
              key={meeting.id}
              to={`${spaceModuleUrl(meeting.spaceSlug, "reunioes")}/${meeting.id}`}
              className={classes.row}
            >
              <EntityIcon type="meeting" />
              <Text size="sm" fw={500} truncate>
                {meeting.title}
              </Text>
              <ExampleBadge show={meeting.isExample} />
              <div className={classes.rowInfo}>
                <SpaceName name={meeting.spaceName} />
                <Text size="xs" c="dimmed">
                  {dayjs(meeting.startsAt).format("HH:mm")}
                </Text>
              </div>
            </Link>
          ))}
          {dueItems.map((item) => (
            <Link
              key={item.id}
              to={`${spaceModuleUrl(item.spaceSlug, "gestao")}?item=${item.id}`}
              className={classes.row}
            >
              <EntityIcon type="task" />
              <Text size="sm" fw={500} truncate>
                {item.title}
              </Text>
              <ExampleBadge show={item.isExample} />
              <div className={classes.rowInfo}>
                <SpaceName name={item.spaceName} />
                <Text size="xs" c={isLate(item) ? "red.8" : "dimmed"}>
                  {isLate(item)
                    ? `Atrasada, ${formatShortDay(item.dueDate)}`
                    : STATUSES.find(({ value }) => value === item.status).label}
                </Text>
                {item.assigneeName && (
                  <Avatar
                    name={item.assigneeName}
                    title={item.assigneeName}
                    color="initials"
                    size={24}
                  />
                )}
              </div>
            </Link>
          ))}
        </div>
      )}
    </section>
  );
}
