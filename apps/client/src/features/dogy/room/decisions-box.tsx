import { Anchor, Text } from "@mantine/core";
import { Link } from "react-router-dom";
import { AgentMark } from "../agents/agent-mark";
import { Block, FirstRows } from "../home/home-blocks";
import { spaceModuleUrl } from "../space-modules";
import {
  ActionTag,
  consequence,
  DecisionAnswers,
  DecisionItems,
} from "./decision-card";
import type { Decision } from "./room-api";
import classes from "./room.module.css";

/** What the person's agents want to do, in the Início. */
export function DecisionsBox({ decisions }: { decisions: Decision[] }) {
  if (decisions.length === 0) return null;
  return (
    <Block
      title={`Decisões esperando você (${decisions.length})`}
      note="Pedidos dos seus agentes. Nada acontece antes da sua resposta"
    >
      <FirstRows
        limit={4}
        rows={decisions}
        render={(decision) => (
          <li key={decision.id} className={classes.request}>
            <AgentMark size={36} />
            <div style={{ minWidth: 0, overflowWrap: "anywhere" }}>
              <div className={classes.meta}>
                <Text size="sm" fw={600}>
                  {decision.title}
                </Text>
                <ActionTag action={decision.action} />
              </div>
              <Text size="xs" c="dimmed">
                {decision.agentName} ·{" "}
                <Anchor
                  component={Link}
                  to={spaceModuleUrl(decision.spaceSlug, "sala")}
                  inherit
                  c="inherit"
                  underline="always"
                >
                  Sala · {decision.spaceName}
                </Anchor>
              </Text>
              <DecisionItems decision={decision} limit={3} />
              <Text size="xs" c="dimmed" mb="xs" mt={4}>
                {consequence(decision)}
              </Text>
              <DecisionAnswers decision={decision} size="xs" />
            </div>
          </li>
        )}
      />
    </Block>
  );
}
