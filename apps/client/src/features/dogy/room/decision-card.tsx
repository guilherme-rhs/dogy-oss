import { useState } from "react";
import { Button, Group, Text, Textarea } from "@mantine/core";
import {
  IconCheck,
  IconHandStop,
  IconMessageQuestion,
  IconPencil,
  IconTrash,
  IconWorldUpload,
  IconX,
} from "@tabler/icons-react";
import { countOf, formatMoment } from "../dogy-labels";
import { type Decision, type DecisionAnswer, useDecide } from "./room-api";
import classes from "./room.module.css";

const ACTIONS = {
  apagar: { label: "Apagar", icon: IconTrash },
  publicar: { label: "Publicar", icon: IconWorldUpload },
  outra: { label: "Decisão", icon: IconMessageQuestion },
};

const WORDS = { task: "Tarefa", doc: "Página", meeting: "Reunião" };

const OUTCOMES: Partial<Record<Decision["status"], string>> = {
  executando: "Aprovado. Fazendo agora.",
  aprovada: "Aprovado",
  recusada: "Recusado",
  mudanca: "Mudança pedida",
  cancelada: "Cancelado",
  falhou: "Aprovado, mas não deu certo",
  vencida: "Venceu sem resposta",
};

export function ActionTag({ action }: { action: Decision["action"] }) {
  const { label, icon: Icon } = ACTIONS[action];
  return (
    <span className={classes.action} data-action={action}>
      <Icon size={14} aria-hidden="true" /> {label}
    </span>
  );
}

/** What really changes, from the server. The title is only what the agent wrote. */
export function DecisionItems({
  decision,
  limit = Infinity,
}: {
  decision: Decision;
  limit?: number;
}) {
  const { items } = decision;
  if (items.length === 0) return null;
  const hidden = items.length - limit;
  return (
    <ul className={classes.items}>
      {items.slice(0, limit).map(({ id, type, title, below }) => (
        <li key={id}>
          {WORDS[type]}: {title ?? "sem acesso para você"}
          {below > 0 &&
            (decision.action === "apagar" || decision.withSubpages) &&
            ` e ${countOf(below, "página dentro dela", "páginas dentro dela")}`}
        </li>
      ))}
      {hidden > 0 && <li>E mais {countOf(hidden, "item", "itens")}</li>}
    </ul>
  );
}

/** What happens after the approval, so that nobody approves by mistake. */
export function consequence({ action, items }: Decision) {
  if (action === "outra") {
    return "O Dogy só avisa o agente da sua resposta. O que ele faz depois, fora do Dogy, depende dele.";
  }
  if (action === "publicar") {
    return "Nada é publicado antes da sua resposta. Depois, qualquer pessoa com o link consegue ler.";
  }
  const hasPages = items.some(({ type }) => type === "doc");
  const hasOthers = items.some(({ type }) => type !== "doc");
  return [
    "Nada é apagado antes da sua resposta.",
    hasPages && "Páginas ficam na Lixeira por 30 dias.",
    hasOthers && "Tarefas e reuniões não têm volta.",
  ]
    .filter(Boolean)
    .join(" ");
}

export function DecisionAnswers({
  decision,
  size = "sm",
}: {
  decision: Decision;
  size?: "xs" | "sm";
}) {
  const decide = useDecide();
  const [note, setNote] = useState<string>();
  const sending = decide.isPending ? decide.variables.answer : undefined;
  const answer = (value: DecisionAnswer) =>
    decide.mutate({ id: decision.id, answer: value, note });

  if (note !== undefined) {
    return (
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim()) answer("mudanca");
        }}
      >
        <Textarea
          label="O que o agente deve mudar?"
          autosize
          minRows={2}
          maxRows={8}
          maxLength={1000}
          data-autofocus
          autoFocus
          value={note}
          onChange={(event) => setNote(event.currentTarget.value)}
        />
        <Group gap="xs" mt="xs">
          <Button
            type="submit"
            size={size}
            loading={decide.isPending}
            disabled={!note.trim()}
          >
            Enviar pedido
          </Button>
          <Button
            size={size}
            variant="default"
            onClick={() => setNote(undefined)}
          >
            Voltar
          </Button>
        </Group>
      </form>
    );
  }
  return (
    <div className={classes.answers}>
      <Button
        size={size}
        leftSection={<IconCheck size={16} />}
        loading={sending === "aprovar"}
        disabled={decide.isPending}
        onClick={() => answer("aprovar")}
      >
        Aprovar
      </Button>
      <Button
        size={size}
        variant="default"
        leftSection={<IconX size={16} />}
        loading={sending === "recusar"}
        disabled={decide.isPending}
        onClick={() => answer("recusar")}
      >
        Recusar
      </Button>
      <Button
        size={size}
        variant="default"
        leftSection={<IconPencil size={16} />}
        disabled={decide.isPending}
        onClick={() => setNote("")}
      >
        Pedir mudança
      </Button>
    </div>
  );
}

export function DecisionCard({ decision }: { decision: Decision }) {
  const isWaiting = decision.status === "pendente";
  return (
    <section
      className={classes.decision}
      data-waiting={isWaiting || undefined}
      aria-label={`Pedido de decisão: ${decision.title}`}
    >
      <div className={classes.decisionHead}>
        <span className={classes.label}>
          <IconHandStop size={18} aria-hidden="true" />
          Pedido de decisão · para {decision.ownerName}
        </span>
        <ActionTag action={decision.action} />
      </div>
      <Text fw={600} lh={1.35}>
        {decision.title}
      </Text>
      {decision.reason && (
        <Text size="sm" mt={4} style={{ whiteSpace: "pre-wrap" }}>
          {decision.reason}
        </Text>
      )}
      <DecisionItems decision={decision} />
      {isWaiting ? (
        <>
          <Text size="sm" c="dimmed" mt={6} mb="sm">
            {consequence(decision)} Vale até {formatMoment(decision.expiresAt)}.
          </Text>
          {decision.isMine ? (
            <DecisionAnswers decision={decision} />
          ) : (
            <Text size="sm" fw={500}>
              Só {decision.ownerName} decide este pedido.
            </Text>
          )}
        </>
      ) : (
        <Text size="sm" mt={4} component="div">
          <strong>{OUTCOMES[decision.status]}</strong>
          {decision.decidedAt && ` · ${formatMoment(decision.decidedAt)}`}
          {decision.note && (
            <div style={{ whiteSpace: "pre-wrap" }}>“{decision.note}”</div>
          )}
          {decision.result && <div>{decision.result}</div>}
        </Text>
      )}
    </section>
  );
}
