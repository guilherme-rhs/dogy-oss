import { useMemo, useState } from "react";
import {
  Alert,
  Button,
  Group,
  Paper,
  PasswordInput,
  SegmentedControl,
  Select,
  Skeleton,
  Stack,
  Text,
  Title,
} from "@mantine/core";
import { IconAlertTriangle, IconPlugConnected } from "@tabler/icons-react";
import { Link, useSearchParams } from "react-router-dom";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { MAIN_CONTENT_ID } from "@/components/ui/skip-to-main.tsx";
import { abilityText, AgentMark } from "@/features/dogy/agents/agent-mark";
import {
  type AgentPermissions,
  type SignIn,
  type SignInRequest,
  useAnswerSignIn,
  useSignIn,
} from "@/features/dogy/agents/agents-api";
import {
  PermissionFields,
  toPermissions,
  usePermissionForm,
} from "@/features/dogy/agents/permission-fields";
import { serverMessage } from "@/features/dogy/server-message";
import classes from "@/features/dogy/agents/agents.module.css";

const canChange = (agent: { canCreate: boolean; canEdit: boolean }) =>
  agent.canCreate || agent.canEdit;

function Question({
  request,
  signIn,
  onAnswered,
}: {
  request: SignInRequest;
  signIn: SignIn;
  onAnswered: (allowed: boolean) => void;
}) {
  const answer = useAnswerSignIn();
  const [mode, setMode] = useState<"new" | "again">("new");
  const [agentId, setAgentId] = useState<string | null>(
    signIn.agents.length === 1 ? signIn.agents[0].id : null,
  );
  const [password, setPassword] = useState("");
  const asksPassword = (agent: { canCreate: boolean; canEdit: boolean }) =>
    signIn.isExternal || canChange(agent);
  const form = usePermissionForm({ name: signIn.suggestedName }, asksPassword);
  const again = signIn.agents.find(({ id }) => id === agentId);

  const send = (
    approve: boolean,
    more: Partial<AgentPermissions> & { agentId?: string } = {},
  ) =>
    answer.mutate(
      { ...request, ...more, approve },
      {
        onSuccess: ({ redirectTo }) => {
          onAnswered(approve);
          window.location.assign(redirectTo);
        },
      },
    );
  const allow = form.onSubmit((values) => send(true, toPermissions(values)));

  return (
    <form
      onSubmit={(event) => {
        if (mode === "new") return allow(event);
        event.preventDefault();
        if (again) {
          send(true, { agentId: again.id, password: password || undefined });
        }
      }}
    >
      <Stack gap="lg">
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <AgentMark size={44} />
          <div style={{ minWidth: 0 }}>
            <Title order={1} size="h3" style={{ overflowWrap: "anywhere" }}>
              {signIn.programName} quer entrar no Dogy
            </Title>
            <Text size="sm" c="dimmed">
              Ele vai agir em seu nome, só com o que você liberar aqui.
            </Text>
          </div>
        </Group>

        <Alert
          color={signIn.isLocal ? "gray" : "orange"}
          style={{ overflowWrap: "anywhere" }}
          icon={<IconAlertTriangle size={18} />}
        >
          {signIn.isLocal
            ? `O acesso vai para um programa aberto neste computador (${signIn.place}). `
            : signIn.isExternal
              ? `O acesso sai deste computador e vai para ${signIn.place} . `
              : `O acesso vai para o programa ${signIn.place}, neste computador. `}
          Só permita se foi você que começou a conexão agora. O nome acima é o
          que o programa diz ser.
        </Alert>

        {signIn.agents.length > 0 && (
          <SegmentedControl
            aria-label="Qual agente"
            fullWidth
            value={mode}
            onChange={(value) => setMode(value as "new" | "again")}
            data={[
              { value: "new", label: "Agente novo" },
              { value: "again", label: "Reconectar um agente" },
            ]}
          />
        )}

        {mode === "new" ? (
          <PermissionFields
            form={form}
            spaces={signIn.spaces}
            askPassword={asksPassword(form.values)}
          />
        ) : (
          <Stack gap="md">
            <Select
              label="Agente"
              description="Ele continua com as mesmas permissões. A conexão anterior dele para de funcionar."
              data={signIn.agents.map(({ id, name }) => ({
                value: id,
                label: name,
              }))}
              value={agentId}
              onChange={(value) => setAgentId(value as string)}
              allowDeselect={false}
              required
            />
            {again && (
              <Text size="sm">
                Pode: {abilityText(again).toLowerCase()}. Espaços:{" "}
                {again.spaceIds
                  ? signIn.spaces
                      .filter(({ id }) => again.spaceIds.includes(id))
                      .map(({ name }) => name)
                      .join(", ") || "nenhum ao seu alcance"
                  : "todos os seus"}
                .
              </Text>
            )}
            {again && asksPassword(again) && (
              <PasswordInput
                label="Sua senha"
                required
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.currentTarget.value)}
              />
            )}
          </Stack>
        )}

        <Group gap="xs" grow>
          <Button
            variant="default"
            disabled={answer.isPending}
            onClick={() => send(false)}
          >
            Recusar
          </Button>
          <Button
            type="submit"
            loading={answer.isPending}
            disabled={mode === "again" && !again}
          >
            Permitir
          </Button>
        </Group>
      </Stack>
    </form>
  );
}

/** A program sent the person here to ask for access. */
export default function AgentSignInPage() {
  const [params] = useSearchParams();
  const request = useMemo<SignInRequest>(() => {
    const read = (name: string) => params.get(name) ?? undefined;
    return {
      clientId: read("clientId") ?? "",
      redirectUri: read("redirectUri") ?? "",
      codeChallenge: read("codeChallenge") ?? "",
      state: read("state"),
      resource: read("resource"),
    };
  }, [params]);
  const { data: signIn, error } = useSignIn(request);
  const [answered, setAnswered] = useState<boolean>();

  return (
    <main id={MAIN_CONTENT_ID} tabIndex={-1} className={classes.consent}>
      <DocumentTitle title="Conectar agente" />
      <Paper withBorder radius="md" p="lg">
        {answered !== undefined ? (
          <EmptyState
            compact
            icon={IconPlugConnected}
            title={answered ? "Acesso permitido" : "Acesso recusado"}
            description="Pode fechar esta aba e voltar para o programa."
          />
        ) : error ? (
          <EmptyState
            compact
            icon={IconAlertTriangle}
            title="Não foi possível conectar"
            description={
              serverMessage(error) ??
              "O pedido do programa não chegou completo. Comece de novo por ele."
            }
            action={
              <Button component={Link} to="/home" variant="default">
                Ir para o Início
              </Button>
            }
          />
        ) : signIn ? (
          <Question
            request={request}
            signIn={signIn}
            onAnswered={setAnswered}
          />
        ) : (
          <Skeleton height={280} />
        )}
      </Paper>
    </main>
  );
}
