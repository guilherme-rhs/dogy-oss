import { useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Code,
  Group,
  Loader,
  Modal,
  Skeleton,
  Stack,
  Text,
} from "@mantine/core";
import {
  IconAlertTriangle,
  IconCircleCheck,
  IconExternalLink,
} from "@tabler/icons-react";
import { useQueryClient } from "@tanstack/react-query";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { McpSwitch } from "../components/access-tokens";
import { ConnectProgram } from "../components/connect-program";
import { CopyValue } from "../components/small-parts";
import { cursorLink, isSafeAddress, signInCommands } from "../connect-programs";
import { PROGRAMS } from "./agent-mark";
import {
  type Agent,
  type AgentList,
  type AgentProgram,
  useAgents,
  useCreateAgentWithToken,
} from "./agents-api";
import {
  PermissionFields,
  toPermissions,
  usePermissionForm,
} from "./permission-fields";
import { AutoReplyForm, ReplyStatus } from "./auto-reply";
import classes from "./agents.module.css";

const POLL_MS = 2_000;

/** The own agent that connected, and made its first call, after `since`. */
export const findConnected = (agents: Agent[], since: string) =>
  agents.find(
    ({ isMine, connectedAt, lastSeenAt }) =>
      isMine && connectedAt > since && lastSeenAt > since,
  );

const isAuthorized = (agents: Agent[], since: string) =>
  agents.some(({ isMine, connectedAt }) => isMine && connectedAt > since);

function ProgramPicker({
  value,
  onChange,
}: {
  value: AgentProgram;
  onChange: (program: AgentProgram) => void;
}) {
  const all = Object.keys(PROGRAMS) as AgentProgram[];
  return (
    <div role="radiogroup" aria-label="Programa" className={classes.programs}>
      {all.map((program, index) => (
        <button
          key={program}
          type="button"
          role="radio"
          aria-checked={program === value}
          tabIndex={program === value ? 0 : -1}
          className={classes.program}
          onClick={() => onChange(program)}
          onKeyDown={(event) => {
            const step = {
              ArrowRight: 1,
              ArrowDown: 1,
              ArrowLeft: -1,
              ArrowUp: -1,
            }[event.key];
            if (!step) return;
            event.preventDefault();
            const next = (index + step + all.length) % all.length;
            onChange(all[next]);
            (
              event.currentTarget.parentElement.children[next] as HTMLElement
            ).focus();
          }}
        >
          {PROGRAMS[program]}
        </button>
      ))}
    </div>
  );
}

const TEXTS: Record<
  AgentProgram,
  { paste: string; copy: string; approve: string; remove?: string }
> = {
  "claude-code": {
    paste: "Cole no terminal.",
    remove: "claude mcp remove dogy",
    copy: "Copiar comando",
    approve:
      "Abra o Claude Code, digite /mcp, escolha dogy e Authenticate. O navegador abre: escolha o que o agente pode fazer e permita.",
  },
  codex: {
    paste: "Cole no terminal.",
    copy: "Copiar comando",
    approve:
      "O navegador abre sozinho: escolha o que o agente pode fazer e permita. Depois abra o Codex.",
  },
  cursor: {
    paste: "Abra no Cursor e confirme a instalação.",
    copy: "Copiar configuração",
    approve:
      "No Cursor, em Settings, MCP, clique em Connect ao lado de dogy. O navegador abre: escolha o que o agente pode fazer e permita.",
  },
  outro: {
    paste:
      "No programa, adicione um servidor MCP do tipo HTTP com este endereço.",
    copy: "Copiar endereço",
    approve:
      "Mande o programa conectar. O navegador abre: escolha o que o agente pode fazer e permita.",
  },
};

function SignInSteps({
  program,
  address,
}: {
  program: AgentProgram;
  address: string;
}) {
  const { paste, copy, approve, remove } = TEXTS[program];
  const value = signInCommands[program](address);
  return (
    <ol className={classes.steps}>
      <li className={classes.step}>
        <span className={classes.stepNumber}>1</span>
        <Stack gap="xs">
          <Text size="sm">{paste}</Text>
          {program === "cursor" && (
            <>
              <div>
                <Button
                  component="a"
                  href={cursorLink(address)}
                  leftSection={<IconExternalLink size={16} />}
                >
                  Abrir no Cursor
                </Button>
              </div>
              <Text size="sm" c="dimmed">
                Não abriu? Cole isto no arquivo .cursor/mcp.json da sua pasta de
                usuário.
              </Text>
            </>
          )}
          <Code
            block
            tabIndex={0}
            style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
          >
            {value}
          </Code>
          <div>
            <CopyValue value={value} label={copy} />
          </div>
          {remove && (
            <Text size="sm" c="dimmed">
              Diz que o nome dogy já existe? Rode antes <Code>{remove}</Code>.
            </Text>
          )}
        </Stack>
      </li>
      <li className={classes.step}>
        <span className={classes.stepNumber}>2</span>
        <Text size="sm">{approve}</Text>
      </li>
    </ol>
  );
}

/** For a program that cannot open the browser, such as one on a server. */
function ManualToken({
  program,
  list,
  onBack,
}: {
  program: AgentProgram;
  list: AgentList;
  onBack: () => void;
}) {
  const create = useCreateAgentWithToken();
  const needsPassword = ({ canCreate, canEdit }) => canCreate || canEdit;
  const form = usePermissionForm({}, needsPassword);

  if (create.data) {
    return (
      <Stack gap="md">
        <Text size="sm">
          O token aparece só desta vez e vale {create.data.days} dias. Guarde
          como uma senha e não cole em conversas.
        </Text>
        <Code block style={{ overflowWrap: "anywhere", whiteSpace: "normal" }}>
          {create.data.token}
        </Code>
        <div>
          <CopyValue value={create.data.token} label="Copiar token" />
        </div>
        <ConnectProgram
          token={create.data.token}
          first={program === "outro" ? "others" : program}
        />
      </Stack>
    );
  }
  return (
    <form
      onSubmit={form.onSubmit((values) =>
        create.mutate({ ...toPermissions(values), program }),
      )}
    >
      <PermissionFields
        form={form}
        spaces={list.spaces}
        askPassword={needsPassword(form.values)}
      />
      <Group mt="md" gap="xs">
        <Button type="submit" loading={create.isPending}>
          Criar token
        </Button>
        <Button variant="default" onClick={onBack}>
          Voltar para a entrada pelo navegador
        </Button>
      </Group>
    </form>
  );
}

export function ConnectAgent({
  onClose,
  onOpenSpec,
}: {
  onClose: () => void;
  onOpenSpec: (agentId: string) => void;
}) {
  const client = useQueryClient();
  // The clock of the server, from an answer that came after this opened.
  const [since, setSince] = useState<string>();
  const [program, setProgram] = useState<AgentProgram>("claude-code");
  const [isManual, setIsManual] = useState(false);
  const [found, setFound] = useState<Agent>();
  const {
    data: list,
    isError,
    isFetchedAfterMount,
  } = useAgents(found ? undefined : POLL_MS);

  if (!since && isFetchedAfterMount && list) setSince(list.now);
  const connected =
    found ?? (since && list ? findConnected(list.agents, since) : undefined);
  if (connected && !found) setFound(connected);

  const renderBody = () => {
    if (isError && !list) {
      return (
        <Text size="sm" c="red">
          Não foi possível carregar. Feche e abra de novo.
        </Text>
      );
    }
    if (!list || !since) return <Skeleton height={220} />;
    if (connected) {
      // The list knows what changed since the agent was found.
      const agent =
        list.agents.find(({ id }) => id === connected.id) ?? connected;
      return (
        <Stack gap="lg">
          <div className={classes.waiting} data-done role="status">
            <IconCircleCheck size={28} stroke={1.6} style={{ flex: "none" }} />
            <div>
              <Text fw={600}>Conectado</Text>
              <Text size="sm">
                {agent.name} já fala com o Dogy. Na Sala de um espaço, chame com
                @{agent.name}.
              </Text>
            </div>
          </div>
          <div>
            <Group gap="xs" mb="xs">
              <Text fw={600}>Ativar resposta automática</Text>
              <ReplyStatus agent={agent} />
            </Group>
            {agent.hasWebhook ? (
              <Text size="sm">
                Pronto. Um @{agent.name} na Sala faz o agente começar sozinho.
              </Text>
            ) : (
              <AutoReplyForm agent={agent} />
            )}
          </div>
          <div>
            <Text fw={600}>Ficha do agente</Text>
            <Text size="sm" mb="xs">
              Diga para que ele serve e como deve trabalhar. Há modelos prontos.
            </Text>
            <Button variant="default" onClick={() => onOpenSpec(agent.id)}>
              Preencher ficha
            </Button>
          </div>
        </Stack>
      );
    }
    return (
      <Stack gap="lg">
        {!list.isMcpEnabled && <McpSwitch />}
        {!isSafeAddress(list.mcpUrl) && (
          <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
            Este endereço não usa HTTPS: quem estiver no caminho consegue ler o
            acesso. Ligue o HTTPS antes de conectar de outro computador.
          </Alert>
        )}
        <ProgramPicker value={program} onChange={setProgram} />
        {isManual ? (
          <ManualToken
            program={program}
            list={list}
            onBack={() => setIsManual(false)}
          />
        ) : (
          <SignInSteps program={program} address={list.mcpUrl} />
        )}
        <div className={classes.waiting} role="status">
          <Loader size={18} color="gray" />
          <Text size="sm">
            {isAuthorized(list.agents, since)
              ? "Acesso criado. Esperando o programa falar com o Dogy."
              : "Esperando o agente. Esta tela avisa quando ele conectar."}
          </Text>
        </div>
        {!isManual && (
          <Text size="sm" c="dimmed">
            O programa não abre o navegador?{" "}
            <Anchor
              component="button"
              type="button"
              size="sm"
              c="inherit"
              underline="always"
              onClick={() => setIsManual(true)}
            >
              Conectar com um token
            </Anchor>
          </Text>
        )}
      </Stack>
    );
  };

  const close = () => {
    void client.invalidateQueries({ queryKey: ["dogy-agents"] });
    onClose();
  };

  return (
    <Modal
      opened
      onClose={close}
      title="Conectar agente"
      size="lg"
      // A click outside must not lose a token that shows only once.
      closeOnClickOutside={!isManual}
      closeOnEscape={!isManual}
    >
      {renderBody()}
      <ModalFooter>
        <Button variant={connected ? "filled" : "default"} onClick={close}>
          {connected ? "Concluir" : "Fechar"}
        </Button>
      </ModalFooter>
    </Modal>
  );
}
