import { Badge } from "@mantine/core";

/** Calls to the person in the strong color; other new messages in gray. */
export function RoomCount({
  unread,
  mentions,
}: {
  unread: number;
  mentions: number;
}) {
  const count = mentions || unread;
  if (!count) return null;
  const label = mentions
    ? `${mentions} para você`
    : `${unread} ${unread === 1 ? "mensagem nova" : "mensagens novas"}`;
  return (
    <Badge
      size="sm"
      circle={count < 10}
      ml="auto"
      variant={mentions ? "filled" : "default"}
      title={label}
      aria-label={label}
    >
      {count > 99 ? "99+" : count}
    </Badge>
  );
}
