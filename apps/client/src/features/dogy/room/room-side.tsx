import { Anchor, Text } from "@mantine/core";
import { IconLock } from "@tabler/icons-react";
import { Link } from "react-router-dom";
import { CustomAvatar } from "@/components/ui/custom-avatar.tsx";
import { abilityText, AgentMark } from "../agents/agent-mark";
import { EntityIcon } from "../components/small-parts";
import { refUrl } from "./message";
import type { RoomMembers, RoomRef } from "./room-api";
import classes from "./room.module.css";

export const AGENTS_URL = "/settings/account/agents";

export function RoomSide({
  members,
  cited,
}: {
  members?: RoomMembers;
  cited: RoomRef[];
}) {
  return (
    <>
      <h2 className={classes.sideTitle}>Pessoas</h2>
      <ul className={classes.sideList}>
        {members?.people.map(({ id, name, avatarUrl }) => (
          <li key={id} className={classes.sideRow}>
            <CustomAvatar name={name} avatarUrl={avatarUrl} size={30} />
            {name}
          </li>
        ))}
      </ul>
      <h2 className={classes.sideTitle}>Agentes</h2>
      <ul className={classes.sideList}>
        {members?.agents.map((agent) => (
          <li key={agent.id} className={classes.sideRow}>
            <AgentMark size={30} off={agent.isOff} />
            <div style={{ minWidth: 0 }}>
              <div>{agent.name}</div>
              <Text size="xs" c="dimmed">
                {agent.isOff ? "Desligado" : abilityText(agent)} · de{" "}
                {agent.ownerName}
              </Text>
            </div>
          </li>
        ))}
        <li>
          <Anchor
            component={Link}
            to={AGENTS_URL}
            size="sm"
            c="inherit"
            underline="always"
          >
            {members?.agents.length
              ? "Conectar outro agente"
              : "Conectar um agente"}
          </Anchor>
        </li>
      </ul>
      {cited.length > 0 && (
        <>
          <h2 className={classes.sideTitle}>Citados nesta sala</h2>
          <ul className={classes.sideList}>
            {cited.map((item) => (
              <li key={item.id}>
                <Link to={refUrl(item)} className={classes.sideRow}>
                  <EntityIcon type={item.type} />
                  {item.title}
                </Link>
              </li>
            ))}
          </ul>
        </>
      )}
      <div className={classes.lock}>
        <IconLock size={16} style={{ flex: "none" }} aria-hidden="true" />
        Quando um agente quer apagar ou publicar no Dogy, isso sempre vira
        pedido de decisão.
      </div>
    </>
  );
}
