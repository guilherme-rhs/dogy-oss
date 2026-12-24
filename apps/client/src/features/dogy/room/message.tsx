import { ActionIcon, Anchor, Text } from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconChecks,
  IconClock,
  IconFile,
  IconTrash,
} from "@tabler/icons-react";
import dayjs from "dayjs";
import { memo } from "react";
import { Link } from "react-router-dom";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { buildPageUrl } from "@/features/page/page.utils.ts";
import { AgentBadge, AgentMark } from "../agents/agent-mark";
import { EntityIcon } from "../components/small-parts";
import { formatMoment, formatShortDay, isLate, STATUSES } from "../dogy-labels";
import { spaceModuleUrl } from "../space-modules";
import { DecisionCard } from "./decision-card";
import { splitMessage } from "./message-text";
import {
  roomFileUrl,
  type RoomFile,
  type RoomMessage,
  type RoomRef,
  useDeleteMessage,
} from "./room-api";
import classes from "./room.module.css";

export const refUrl = ({ type, id, spaceSlug, slugId, title }: RoomRef) =>
  type === "doc"
    ? buildPageUrl(spaceSlug, slugId, title)
    : type === "meeting"
      ? `${spaceModuleUrl(spaceSlug, "reunioes")}/${id}`
      : `${spaceModuleUrl(spaceSlug, "gestao")}?item=${id}`;

function RefCard({ item }: { item: RoomRef }) {
  const { type, title, status, dueDate, startsAt } = item;
  const today = dayjs().format("YYYY-MM-DD");
  const isOpen = status !== "feito";
  const alert =
    type === "task" &&
    isOpen &&
    !!dueDate &&
    (isLate({ dueDate, status }) || dueDate === today);
  return (
    <Link to={refUrl(item)} className={classes.ref}>
      <EntityIcon type={type} />
      <div className={classes.refMain}>
        <Text size="sm" fw={500}>
          {title}
        </Text>
        <Text size="xs" c="dimmed">
          {[
            item.spaceName,
            item.projectName,
            item.assigneeName,
            startsAt && formatMoment(startsAt),
          ]
            .filter(Boolean)
            .join(" · ")}
        </Text>
      </div>
      {type === "task" && (
        <div className={classes.refSide}>
          {dueDate && isOpen && (
            <Text size="xs" className={alert ? classes.late : undefined}>
              {dueDate === today
                ? "Vence hoje"
                : dueDate < today
                  ? `Venceu ${formatShortDay(dueDate)}`
                  : `Vence ${formatShortDay(dueDate)}`}
            </Text>
          )}
          <Text size="xs">
            {STATUSES.find(({ value }) => value === status)?.label}
          </Text>
        </div>
      )}
    </Link>
  );
}

const sizeText = (bytes: number) =>
  bytes < 1024 * 1024
    ? `${Math.max(1, Math.round(bytes / 1024))} KB`
    : `${(bytes / 1024 / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} MB`;

const INLINE = ["image/png", "image/jpeg", "image/gif", "image/webp"];

function FileCard({ file }: { file: RoomFile }) {
  const url = roomFileUrl(file.id);
  if (INLINE.includes(file.mime)) {
    return (
      <a href={url} target="_blank" rel="noreferrer">
        <img
          src={url}
          alt={file.name}
          className={classes.image}
          loading="lazy"
        />
      </a>
    );
  }
  return (
    <a href={url} className={classes.ref} download={file.name}>
      <IconFile size={20} stroke={1.5} aria-hidden="true" />
      <div className={classes.refMain}>
        <Text size="sm" fw={500}>
          {file.name}
        </Text>
        <Text size="xs" c="dimmed">
          {sizeText(file.size)}
        </Text>
      </div>
    </a>
  );
}

/** Tells who called an agent if it read the message already. */
export function Calls({ calls }: { calls: RoomMessage["calls"] }) {
  if (calls.length === 0) return null;
  return (
    <div className={classes.calls}>
      {calls.map(({ name, seenAt }) => (
        <span
          key={name}
          className={classes.call}
          title={seenAt ? formatMoment(seenAt) : undefined}
        >
          {seenAt ? (
            <IconChecks size={14} aria-hidden="true" />
          ) : (
            <IconClock size={14} aria-hidden="true" />
          )}
          {seenAt ? `Visto por ${name}` : `${name} ainda não viu`}
        </span>
      ))}
    </div>
  );
}

export const Message = memo(function Message({
  message,
  names,
}: {
  message: RoomMessage;
  /** Everyone that a message can call. */
  names: string[];
}) {
  const remove = useDeleteMessage();
  const { author, refs, files, hiddenRefs, decision } = message;
  const isAgent = author.kind === "agent";
  const confirmDelete = () =>
    modals.openConfirmModal({
      title: "Apagar esta mensagem?",
      children: (
        <Text size="sm">
          Ela some para todo mundo da Sala, com os anexos. Um agente que já leu
          pode ter guardado o texto.
        </Text>
      ),
      labels: { confirm: "Apagar", cancel: "Cancelar" },
      confirmProps: { color: "red" },
      onConfirm: () => remove.mutate(message.id),
    });

  return (
    <li
      className={classes.message}
      data-calls-me={(message.callsMe && !decision) || undefined}
    >
      {isAgent ? (
        <AgentMark size={36} />
      ) : (
        <CustomAvatar
          name={author.name}
          avatarUrl={author.avatarUrl}
          size={36}
        />
      )}
      <div style={{ minWidth: 0 }}>
        <div className={classes.meta} data-mine={message.isMine || undefined}>
          <Text size="sm" fw={600} style={{ overflowWrap: "anywhere" }}>
            {author.name}
          </Text>
          {isAgent && <AgentBadge />}
          <Text
            size="xs"
            c="dimmed"
            component="time"
            dateTime={message.createdAt}
            title={formatMoment(message.createdAt)}
          >
            {dayjs(message.createdAt).format("HH:mm")}
          </Text>
          {isAgent && author.ownerName && (
            <Text size="xs" c="dimmed">
              de {author.ownerName}
            </Text>
          )}
          {message.isMine && !message.isDeleted && !decision && (
            <ActionIcon
              className={classes.messageMenu}
              variant="subtle"
              color="gray"
              size="sm"
              aria-label="Apagar mensagem"
              onClick={confirmDelete}
            >
              <IconTrash size={15} />
            </ActionIcon>
          )}
        </div>
        {message.isDeleted ? (
          <Text size="sm" c="dimmed" fs="italic">
            Mensagem apagada
          </Text>
        ) : (
          <>
            {message.body && (
              <p className={classes.body}>
                {splitMessage(message.body, names).map(
                  ({ kind, text }, index) =>
                    kind === "mention" ? (
                      <span key={index} className={classes.mention}>
                        {text}
                      </span>
                    ) : kind === "link" ? (
                      <Anchor
                        key={index}
                        href={text}
                        target="_blank"
                        rel="noreferrer nofollow"
                        inherit
                        c="inherit"
                        underline="always"
                      >
                        {text}
                      </Anchor>
                    ) : (
                      text
                    ),
                )}
              </p>
            )}
            {refs.length + files.length + hiddenRefs > 0 && (
              <div className={classes.attached}>
                {refs.map((item) => (
                  <RefCard key={item.id} item={item} />
                ))}
                {files.map((file) => (
                  <FileCard key={file.id} file={file} />
                ))}
                {hiddenRefs > 0 && (
                  <Text size="xs" c="dimmed">
                    {hiddenRefs === 1
                      ? "1 item citado não existe mais ou está fechado para você."
                      : `${hiddenRefs} itens citados não existem mais ou estão fechados para você.`}
                  </Text>
                )}
              </div>
            )}
            {decision && <DecisionCard decision={decision} />}
            <Calls calls={message.calls} />
          </>
        )}
      </div>
    </li>
  );
});
