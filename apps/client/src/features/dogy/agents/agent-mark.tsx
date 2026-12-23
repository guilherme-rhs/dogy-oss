import type { CSSProperties } from "react";
import { IconRobot } from "@tabler/icons-react";
import type { AgentProgram } from "./agents-api";
import classes from "./agents.module.css";

export const PROGRAMS: Record<AgentProgram, string> = {
  "claude-code": "Claude Code",
  codex: "Codex",
  cursor: "Cursor",
  outro: "Outro programa",
};

/** A square with a robot. People have a round picture, so nobody mixes them up. */
export function AgentMark({
  size = 36,
  off,
}: {
  size?: number;
  off?: boolean;
}) {
  return (
    <span
      className={classes.mark}
      data-off={off || undefined}
      style={{ "--mark-size": `${size}px` } as CSSProperties}
      aria-hidden="true"
    >
      <IconRobot size={Math.round(size * 0.55)} stroke={1.7} />
    </span>
  );
}

export const AgentBadge = () => <span className={classes.badge}>Agente</span>;

/** "Ler, criar e editar". */
export function abilityText(agent: { canCreate: boolean; canEdit: boolean }) {
  const all = [
    "Ler",
    agent.canCreate && "criar",
    agent.canEdit && "editar",
  ].filter(Boolean);
  return all.length === 1
    ? "Só ler"
    : `${all.slice(0, -1).join(", ")} e ${all.at(-1)}`;
}
