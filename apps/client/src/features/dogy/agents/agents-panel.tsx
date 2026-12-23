import { useState } from "react";
import {
  ActionIcon,
  Alert,
  Button,
  Code,
  Group,
  Menu,
  Modal,
  PasswordInput,
  Skeleton,
  Stack,
  Text,
  VisuallyHidden,
} from "@mantine/core";
import { modals } from "@mantine/modals";
import {
  IconBell,
  IconCheck,
  IconDots,
  IconHistory,
  IconKey,
  IconLock,
  IconPencil,
  IconPlug,
  IconPlugOff,
  IconPlus,
  IconRobot,
  IconTrash,
  IconWorldUpload,
  IconX,
} from "@tabler/icons-react";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { timeAgo } from "@/lib/time.ts";
import { McpSwitch, UseList } from "../components/access-tokens";
import { ConnectProgram } from "../components/connect-program";
import {
  isSafeAddress,
  WAKE_KEY_COMMAND,
  wakeCommands,
} from "../connect-programs";
import { CopyValue } from "../components/small-parts";
import { AgentMark, PROGRAMS } from "./agent-mark";
import {
  type Agent,
  type AgentSpace,
  useAgents,
  useAgentUses,
  useCreateWakeKey,
  useRemoveWakeKey,
  useNewAgentToken,
  useRemoveAgent,
  useSwitchAgent,
  useUpdateAgent,
} from "./agents-api";
import { ConnectAgent } from "./connect-agent";
import {
  PermissionFields,
  type PermissionValues,
  toPermissions,
  usePermissionForm,
} from "./permission-fields";
import classes from "./agents.module.css";

/** The same rule as the server: the password is for what the agent gains. */
export const gainsAccess = (agent: Agent, values: PermissionValues) => {
  const { canCreate, canEdit, scope, spaceIds } = values;
  return (
    (canCreate && !agent.canCreate) ||
    (canEdit && !agent.canEdit) ||
    (agent.spaceIds !== null &&
      (scope === "all" || spaceIds.some((id) => !agent.spaceIds.includes(id))))
  );
};

function EditModal({
  agent,
  spaces,
  onClose,
}: {
  agent: Agent;
  spaces: AgentSpace[];
  onClose: () => void;
}) {
  const update = useUpdateAgent();
  const gains = (values: PermissionValues) => gainsAccess(agent, values);
  const known = new Set(spaces.map(({ id }) => id));
  const form = usePermissionForm(
    {
      name: agent.name,
      canCreate: agent.canCreate,
      canEdit: agent.canEdit,
      scope: agent.spaceIds ? "some" : "all",
      spaceIds: agent.spaceIds?.filter((id) => known.has(id)) ?? [],
    },
    gains,
  );
  return (
    <Modal opened onClose={onClose} title={`Editar ${agent.name}`}>
      <form
        onSubmit={form.onSubmit((values) =>
          update.mutate(
            { id: agent.id, ...toPermissions(values) },
            { onSuccess: onClose },
          ),
        )}
      >
        <PermissionFields
          form={form}
          spaces={spaces}
          askPassword={gains(form.values)}
        />
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={update.isPending}>
            Salvar
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function UsesModal({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const { data: uses } = useAgentUses(agent.id);
  return (
    <Modal opened onClose={onClose} title={`Atividade de ${agent.name}`}>
      <UseList uses={uses} empty="Este agente ainda não fez nada." />
    </Modal>
  );
}

function TokenModal({ agent, onClose }: { agent: Agent; onClose: () => void }) {
  const create = useNewAgentToken();
  const [password, setPassword] = useState("");
  const asksPassword = agent.canCreate || agent.canEdit;
  if (create.data) {
    return (
      <Modal
        opened
        onClose={onClose}
        title="Copie o token agora"
        size="lg"
        closeOnClickOutside={false}
        closeOnEscape={false}
      >
        <Stack gap="md">
          <Text size="sm">
            Ele aparece só desta vez e vale {create.data.days} dias. Guarde como
            uma senha e não cole em conversas.
          </Text>
          <Code
            block
            style={{ overflowWrap: "anywhere", whiteSpace: "normal" }}
          >
            {create.data.token}
          </Code>
          <div>
            <CopyValue value={create.data.token} label="Copiar token" />
          </div>
          <ConnectProgram
            token={create.data.token}
            first={agent.program === "outro" ? "others" : agent.program}
          />
        </Stack>
        <ModalFooter>
          <Button onClick={onClose}>Já guardei</Button>
        </ModalFooter>
      </Modal>
    );
  }
  return (
    <Modal opened onClose={onClose} title={`Novo token para ${agent.name}`}>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          create.mutate({ id: agent.id, password: password || undefined });
        }}
      >
        <Stack gap="md">
          <Text size="sm">
            O token serve para programas que não abrem o navegador. A conexão
            que este agente usa hoje para de funcionar.
          </Text>
          {asksPassword && (
            <PasswordInput
              label="Sua senha"
              required
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.currentTarget.value)}
            />
          )}
        </Stack>
        <ModalFooter>
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
          <Button type="submit" loading={create.isPending}>
            Criar token
          </Button>
        </ModalFooter>
      </form>
    </Modal>
  );
}

function WakeModal({
  agent,
  address,
  onClose,
}: {
  agent: Agent;
  address: string;
  onClose: () => void;
}) {
  const create = useCreateWakeKey();
  const remove = useRemoveWakeKey();
  const isSafe = isSafeAddress(address);
  if (create.data) {
    const commands = wakeCommands(address);
    return (
      <Modal
        opened
        onClose={onClose}
        title="Ligue no Claude Code"
        size="lg"
        closeOnClickOutside={false}
        closeOnEscape={false}
      >
        <Stack gap="md">
          <Text size="sm">
            1. Cole no terminal. Estas linhas instalam o complemento do Dogy.
          </Text>
          <Code
            block
            style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
          >
            {commands}
          </Code>
          <div>
            <CopyValue value={commands} label="Copiar comandos" />
          </div>
          <Text size="sm">2. Copie a chave. Ela aparece só desta vez.</Text>
          <Code
            block
            style={{ overflowWrap: "anywhere", whiteSpace: "normal" }}
          >
            {create.data.key}
          </Code>
          <div>
            <CopyValue value={create.data.key} label="Copiar chave" />
          </div>
          <Text size="sm">
            3. No Claude Code, digite <Code>{WAKE_KEY_COMMAND}</Code>, cole em
            Chave de acordar e salve. Depois, feche e abra o Claude Code.
          </Text>
          <Text size="sm" c="dimmed">
            A chave só conta quantos chamados esperam: não lê a Sala nem muda
            nada.
          </Text>
        </Stack>
        <ModalFooter>
          <Button onClick={onClose}>Já liguei</Button>
        </ModalFooter>
      </Modal>
    );
  }
  return (
    <Modal opened onClose={onClose} title={`Acordar ${agent.name} sozinho`}>
      <Stack gap="sm">
        <Text size="sm">
          Com o Claude Code aberto, ele percebe quando alguém chama este agente
          na Sala ou responde a um pedido dele, e começa a ler por conta
          própria.
        </Text>
        <Text size="sm">
          Cada vez que acorda, ele usa a sua conta do Claude. Se o Claude Code
          estiver fechado, nada acontece.
        </Text>
        {!isSafe && (
          <Alert color="orange">
            Este Dogy não usa HTTPS. O complemento só manda a chave por HTTPS ou
            dentro deste computador, e assim não vai funcionar.
          </Alert>
        )}
        {agent.hasWakeKey && (
          <Text size="sm" fw={600}>
            Já está ligado. Gerar de novo troca a chave, e a anterior para.
          </Text>
        )}
      </Stack>
      <ModalFooter>
        {agent.hasWakeKey ? (
          <Button
            variant="default"
            loading={remove.isPending}
            onClick={() => remove.mutate(agent.id, { onSuccess: onClose })}
          >
            Parar de acordar
          </Button>
        ) : (
          <Button variant="default" onClick={onClose}>
            Cancelar
          </Button>
        )}
        <Button
          loading={create.isPending}
          disabled={!isSafe}
          onClick={() => create.mutate(agent.id)}
        >
          {agent.hasWakeKey ? "Gerar de novo" : "Ligar"}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

function Can({ yes, label }: { yes: boolean; label: string }) {
  const Icon = yes ? IconCheck : IconX;
  return (
    <span className={classes.chip} data-can={yes ? "yes" : "no"}>
      <Icon size={14} aria-hidden="true" />
      <span>
        {!yes && <VisuallyHidden>Não pode </VisuallyHidden>}
        {label}
      </span>
    </span>
  );
}

const firstUpper = (text: string) => text[0].toUpperCase() + text.slice(1);

function AgentRow({
  agent,
  spaces,
  address,
}: {
  agent: Agent;
  spaces: AgentSpace[];
  address: string;
}) {
  const switchAgent = useSwitchAgent();
  const removeAgent = useRemoveAgent();
  const [open, setOpen] = useState<"edit" | "uses" | "token" | "wake" | null>(
    null,
  );
  const isOff = !!agent.disabledAt;
  const names = spaces
    .filter(({ id }) => agent.spaceIds?.includes(id))
    .map(({ name }) => name);
  const unknown = (agent.spaceIds?.length ?? 0) - names.length;

  const confirmOff = () =>
    modals.openConfirmModal({
      title: `Desligar ${agent.name}?`,
      children: (
        <Text size="sm">
          Ele perde o acesso na hora e os pedidos de decisão dele são
          cancelados. Você pode religar depois, sem conectar de novo.
        </Text>
      ),
      labels: { confirm: "Desligar", cancel: "Cancelar" },
      onConfirm: () => switchAgent.mutate({ id: agent.id, on: false }),
    });
  const confirmRemove = () =>
    modals.openConfirmModal({
      title: `Remover ${agent.name}?`,
      children: (
        <Text size="sm">
          A conexão acaba de vez. O que ele escreveu e criou continua no Dogy.
        </Text>
      ),
      labels: { confirm: "Remover", cancel: "Cancelar" },
      confirmProps: { color: "red" },
      onConfirm: () => removeAgent.mutate(agent.id),
    });

  return (
    <li className={classes.agent}>
      <div className={classes.who}>
        <AgentMark off={isOff} />
        <div style={{ minWidth: 0 }}>
          <Text size="sm" className={classes.name}>
            {agent.name}
          </Text>
          <Text size="xs" c="dimmed">
            {PROGRAMS[agent.program]}
            {!agent.isMine && ` · em nome de ${agent.ownerName}`}
          </Text>
        </div>
      </div>
      <div className={classes.chips} role="group" aria-label="Pode">
        <Can yes label="Ler" />
        <Can yes={agent.canCreate} label="Criar" />
        <Can yes={agent.canEdit} label="Editar" />
      </div>
      <div
        className={classes.chips}
        role="group"
        aria-label="Espaços liberados"
      >
        {!agent.spaceIds && <span className={classes.chip}>Todos</span>}
        {names.map((name) => (
          <span key={name} className={classes.chip}>
            {name}
          </span>
        ))}
        {unknown > 0 && (
          <span className={classes.chip}>
            {unknown === 1 ? "1 que você não vê" : `${unknown} que você não vê`}
          </span>
        )}
      </div>
      <div>
        <Text size="sm">
          {agent.lastSeenAt
            ? firstUpper(timeAgo(new Date(agent.lastSeenAt)))
            : "Nunca conectou"}
        </Text>
        <Text size="xs" c="dimmed">
          {isOff ? "Desligado" : agent.hasConnection ? "Ligado" : "Sem conexão"}
        </Text>
      </div>
      <Group gap="xs" wrap="nowrap" justify="flex-end">
        {isOff ? (
          <Button
            size="xs"
            variant="default"
            leftSection={<IconPlug size={15} />}
            disabled={!agent.canTurnOn}
            title={
              agent.canTurnOn
                ? undefined
                : "Um administrador desligou este agente"
            }
            loading={switchAgent.isPending}
            onClick={() => switchAgent.mutate({ id: agent.id, on: true })}
          >
            Religar
          </Button>
        ) : (
          <Button
            size="xs"
            variant="default"
            leftSection={<IconPlugOff size={15} />}
            loading={switchAgent.isPending}
            onClick={confirmOff}
          >
            Desligar
          </Button>
        )}
        {agent.isMine && (
          <Menu position="bottom-end" width={210}>
            <Menu.Target>
              <ActionIcon
                variant="subtle"
                color="gray"
                size={30}
                aria-label={`Mais opções de ${agent.name}`}
              >
                <IconDots size={18} />
              </ActionIcon>
            </Menu.Target>
            <Menu.Dropdown>
              <Menu.Item
                leftSection={<IconPencil size={16} />}
                onClick={() => setOpen("edit")}
              >
                Editar
              </Menu.Item>
              <Menu.Item
                leftSection={<IconHistory size={16} />}
                onClick={() => setOpen("uses")}
              >
                Ver atividade
              </Menu.Item>
              {!isOff && (
                <Menu.Item
                  leftSection={<IconKey size={16} />}
                  onClick={() => setOpen("token")}
                >
                  Novo token
                </Menu.Item>
              )}
              {!isOff && agent.program === "claude-code" && (
                <Menu.Item
                  leftSection={<IconBell size={16} />}
                  onClick={() => setOpen("wake")}
                >
                  Acordar sozinho
                </Menu.Item>
              )}
              <Menu.Divider />
              <Menu.Item
                color="red"
                leftSection={<IconTrash size={16} />}
                onClick={confirmRemove}
              >
                Remover
              </Menu.Item>
            </Menu.Dropdown>
          </Menu>
        )}
      </Group>
      {open === "edit" && (
        <EditModal
          agent={agent}
          spaces={spaces}
          onClose={() => setOpen(null)}
        />
      )}
      {open === "uses" && (
        <UsesModal agent={agent} onClose={() => setOpen(null)} />
      )}
      {open === "token" && (
        <TokenModal agent={agent} onClose={() => setOpen(null)} />
      )}
      {open === "wake" && (
        <WakeModal
          agent={agent}
          address={address}
          onClose={() => setOpen(null)}
        />
      )}
    </li>
  );
}

export function AgentsPanel() {
  const { data: list, isError } = useAgents();
  const [isConnecting, setIsConnecting] = useState(false);
  const hasAgents = !!list?.agents.length;
  const connectButton = (
    <Button
      leftSection={<IconPlus size={16} />}
      onClick={() => setIsConnecting(true)}
    >
      Conectar agente
    </Button>
  );

  return (
    <Stack gap="lg">
      <Group justify="space-between" gap="md">
        <Text size="sm" style={{ flex: "1 1 300px" }}>
          Um agente é um programa de IA que age em nome de uma pessoa. Ele só vê
          o que ela vê e só faz o que ela liberou.
        </Text>
        {hasAgents && connectButton}
      </Group>

      {list && !list.isMcpEnabled && <McpSwitch />}
      {isError && !list && (
        <Alert color="red">
          Não foi possível carregar os agentes. Recarregue a página.
        </Alert>
      )}
      {!list && !isError && <Skeleton height={160} />}
      {list && !hasAgents && (
        <EmptyState
          compact
          icon={IconRobot}
          title="Nenhum agente conectado"
          description="Conecte o Claude Code, o Codex, o Cursor ou outro programa. Você copia um comando e permite no navegador."
          action={connectButton}
        />
      )}
      {hasAgents && (
        <ul className={classes.list}>
          {list.agents.map((agent) => (
            <AgentRow
              key={agent.id}
              agent={agent}
              spaces={list.spaces}
              address={list.mcpUrl}
            />
          ))}
        </ul>
      )}

      <div className={classes.always}>
        <Group gap="xs" wrap="nowrap">
          <IconLock size={18} style={{ flex: "none" }} />
          <Text fw={600}>Sempre pede aprovação de uma pessoa</Text>
        </Group>
        <Text size="sm" c="dimmed" mt={4} mb="sm">
          Vale para todos os agentes e não pode ser desligado. O pedido aparece
          na Sala e no Início de quem conectou o agente. Fora do Dogy, quem
          controla o agente é o programa dele.
        </Text>
        <div className={classes.chips}>
          <span className={classes.chip}>
            <IconTrash size={15} /> Apagar
          </span>
          <span className={classes.chip}>
            <IconWorldUpload size={15} /> Publicar
          </span>
        </div>
      </div>

      {isConnecting && <ConnectAgent onClose={() => setIsConnecting(false)} />}
    </Stack>
  );
}
