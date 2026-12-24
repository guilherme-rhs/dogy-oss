import {
  Alert,
  Button,
  Group,
  Modal,
  PasswordInput,
  Stack,
  Text,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { IconAlertTriangle, IconBolt, IconClock } from "@tabler/icons-react";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import {
  type Agent,
  useRemoveWebhook,
  useSaveWebhook,
  type WebhookError,
} from "./agents-api";
import classes from "./agents.module.css";

const ERRORS: Record<WebhookError, string> = {
  assinatura:
    "O último aviso foi recusado: o segredo não confere. Cole de novo a URL e o segredo.",
  recusado:
    "O último aviso foi recusado pelo endereço. Confira se a rotina ainda existe e cole de novo a URL e o segredo.",
  sem_resposta:
    "O último aviso não chegou: o endereço não respondeu. O próximo chamado tenta de novo.",
};

export function ReplyStatus({ agent }: { agent: Agent }) {
  const Icon = agent.repliesAtOnce ? IconBolt : IconClock;
  return (
    <span
      className={classes.reply}
      data-on={agent.repliesAtOnce || undefined}
      data-failed={(agent.repliesAtOnce && !!agent.webhookError) || undefined}
    >
      <Icon size={14} aria-hidden="true" />
      {agent.repliesAtOnce ? "Responde na hora" : "Só quando chamado"}
    </span>
  );
}

export const webhookProblem = (agent: Agent) =>
  agent.repliesAtOnce && agent.webhookError ? ERRORS[agent.webhookError] : null;

/** The address and the secret go to the server and never come back. */
export function AutoReplyForm({ agent }: { agent: Agent }) {
  const save = useSaveWebhook();
  const form = useForm({
    initialValues: { url: "", secret: "" },
    validate: {
      url: (value) =>
        /^https?:\/\/\S+$/.test(value.trim())
          ? null
          : "Cole a URL inteira, começando com https://",
      secret: (value) => (value.trim() ? null : "Cole o segredo"),
    },
  });
  return (
    <form
      onSubmit={form.onSubmit((values) =>
        save.mutate({ id: agent.id, ...values }, { onSuccess: form.reset }),
      )}
    >
      <Stack gap="sm">
        <Text size="sm">
          No OpenBot, crie uma rotina do agente que começa por webhook. Ele
          mostra uma URL e um segredo: cole os dois aqui.
        </Text>
        <TextInput
          label="URL do webhook"
          placeholder="https://"
          autoComplete="off"
          spellCheck={false}
          maxLength={2000}
          {...form.getInputProps("url")}
        />
        <PasswordInput
          label="Segredo"
          description="Fica cifrado no Dogy e não aparece de novo."
          autoComplete="new-password"
          maxLength={500}
          visibilityToggleButtonProps={{ "aria-label": "Mostrar o segredo" }}
          {...form.getInputProps("secret")}
        />
        <Text size="sm" c="dimmed">
          Quem marcar o agente na Sala faz ele começar, e isso pode gastar a sua
          conta de IA. O aviso não leva o texto da mensagem.
        </Text>
        <div>
          <Button type="submit" loading={save.isPending}>
            {agent.hasWebhook ? "Trocar" : "Ativar"}
          </Button>
        </div>
      </Stack>
    </form>
  );
}

export function AutoReplyModal({
  agent,
  onClose,
}: {
  agent: Agent;
  onClose: () => void;
}) {
  const remove = useRemoveWebhook();
  const problem = webhookProblem(agent);
  return (
    <Modal
      opened
      onClose={onClose}
      title={`Resposta automática de ${agent.name}`}
      size="lg"
      closeOnClickOutside={false}
    >
      <Stack gap="md">
        <Group gap="xs">
          <ReplyStatus agent={agent} />
          <Text size="sm">
            {agent.repliesAtOnce
              ? `Um @${agent.name} na Sala faz o agente começar sozinho.`
              : agent.hasWebhook
                ? "Está pausada na ficha do agente."
                : "Hoje ele só vê um chamado quando você manda olhar a Sala."}
          </Text>
        </Group>
        {agent.webhookHost && (
          <Text size="sm" c="dimmed">
            Avisa {agent.webhookHost}, desde{" "}
            {new Date(agent.webhookSavedAt).toLocaleDateString("pt-BR")}.
          </Text>
        )}
        {problem && (
          <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
            {problem}
          </Alert>
        )}
        <AutoReplyForm key={agent.webhookSavedAt} agent={agent} />
      </Stack>
      <ModalFooter>
        {agent.hasWebhook && (
          <Button
            variant="default"
            loading={remove.isPending}
            onClick={() => remove.mutate(agent.id)}
          >
            Desativar e apagar o segredo
          </Button>
        )}
        <Button variant="default" onClick={onClose}>
          Fechar
        </Button>
      </ModalFooter>
    </Modal>
  );
}
