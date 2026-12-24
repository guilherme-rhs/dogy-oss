import { useEffect, useState } from "react";
import type { RoomAgent } from "./room-api";
import classes from "./room.module.css";

const SHOWN = 3;

/** The three dots of each agent at work, until its time ends. */
export function WorkingLine({
  agents,
  readAt,
}: {
  agents: RoomAgent[];
  /** When the agents came from the server, in the clock of this screen. */
  readAt: number;
}) {
  const [, setNow] = useState(0);
  const now = Date.now();
  const working = agents.filter(
    (agent) => agent.working && readAt + agent.working.leftMs > now,
  );
  const next = Math.min(
    ...working.map((agent) => readAt + agent.working.leftMs),
  );

  useEffect(() => {
    if (!Number.isFinite(next)) return;
    const timer = setTimeout(
      () => setNow(Date.now()),
      Math.max(0, next - Date.now()) + 50,
    );
    return () => clearTimeout(timer);
  }, [next]);

  const more = working.length - SHOWN;
  return (
    <div className={classes.working} role="status">
      {working.slice(0, SHOWN).map(({ id, name, working: { text } }) => (
        <div key={id} className={classes.workingRow}>
          <span className={classes.dots} aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
          <span>
            <b>{name}</b> está trabalhando{text ? `: ${text}` : "…"}
          </span>
        </div>
      ))}
      {more > 0 && (
        <div>
          {more === 1
            ? "Mais 1 agente está trabalhando"
            : `Mais ${more} agentes estão trabalhando`}
        </div>
      )}
    </div>
  );
}
