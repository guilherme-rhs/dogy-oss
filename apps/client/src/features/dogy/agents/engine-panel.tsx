import { useState } from "react";
import {
  Alert,
  Anchor,
  Button,
  Code,
  Group,
  Loader,
  PasswordInput,
  Skeleton,
  Stack,
  Switch,
  Text,
} from "@mantine/core";
import { IconCircleCheck, IconPlugOff } from "@tabler/icons-react";
import { CopyValue } from "../components/small-parts";
import {
  type Engine,
  useCheckEngine,
  useClaudeLogin,
  useEngine,
  useRemoveKey,
  useSaveKey,
  useSwitchEngine,
} from "./engine-api";
import classes from "./agents.module.css";

/** Why an agent that runs here would not answer now, in a few words. */
export const engineProblem = (engine?: Engine) =>
  !engine
    ? null
    : !engine.isInstalled
      ? "Motor não instalado"
      : !engine.enabled
        ? "Motor desligado"
        : !engine.isConnected
          ? "Falta a conta Claude"
          : null;

const planName = (plan: string) => plan.replace(/^claude\s+/i, "");

export const when = (date: string) =>
  new Date(date).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });

function PlanAccount({ engine }: { engine: Engine }) {
  const login = useClaudeLogin();
  const check = useCheckEngine();
  if (engine.isConnecting) {
    return (
      <div className={classes.waiting} role="status">
        <Loader size="sm" />
        <div style={{ flex: 1 }}>
          <Text size="sm" fw={500}>
            Entre na sua conta na página que abriu
          </Text>
          <Text size="xs" c="dimmed">
            É a página da Anthropic, no navegador deste computador. Se ela não
            abriu, cancele e tente de novo.
          </Text>
        </div>
        <Button
          size="xs"
          variant="default"
          onClick={() => login.mutate("cancelar")}
        >
          Cancelar
        </Button>
      </div>
    );
  }
  if (engine.isConnected) {
    return (
      <Group justify="space-between" gap="sm">
        <Group gap="xs" wrap="nowrap">
          <IconCircleCheck size={18} style={{ flex: "none" }} />
          <div>
            <Text size="sm" fw={500}>
              Conta Claude conectada (plano {planName(engine.plan)})
            </Text>
            <Text size="xs" c="dimmed">
              {engine.login === "dogy"
                ? "Conectada pelo Dogy. Os agentes usam o limite do seu plano."
                : "Pelo login do Claude Code neste PC. Os agentes usam o limite do seu plano."}
            </Text>
          </div>
        </Group>
        <Group gap="xs">
          {engine.login === "pc" && (
            <Button
              size="xs"
              variant="default"
              onClick={() => login.mutate("conectar")}
            >
              Conectar outra conta
            </Button>
          )}
          <Button
            size="xs"
            variant="default"
            leftSection={<IconPlugOff size={15} />}
            loading={login.isPending}
            onClick={() => login.mutate("desconectar")}
          >
            Desconectar
          </Button>
        </Group>
      </Group>
    );
  }
  return (
    <Stack gap="xs" align="flex-start">
      <Text size="sm">
        Entre na sua conta para os agentes usarem o limite do seu plano, sem
        chave de API. A senha fica com a Anthropic: o Dogy não vê.
      </Text>
      {engine.connectFailed && (
        <Text size="sm" role="alert">
          O login não terminou. Tente de novo.
        </Text>
      )}
      <Button
        loading={login.isPending}
        onClick={() => login.mutate("conectar")}
      >
        Conectar com Claude
      </Button>
      <Text size="xs" c="dimmed">
        {engine.login === "pc" ? (
          <>
            Já usa o Claude Code neste PC? Rode <Code>claude</Code> no terminal,
            entre na conta e{" "}
            <Anchor
              component="button"
              type="button"
              size="xs"
              disabled={check.isPending}
              onClick={() => check.mutate()}
            >
              confira de novo
            </Anchor>
            .
          </>
        ) : (
          <>
            Já usa o Claude Code neste PC?{" "}
            <Anchor
              component="button"
              type="button"
              size="xs"
              onClick={() => login.mutate("usar_pc")}
            >
              Usar o login dele
            </Anchor>
            .
          </>
        )}
      </Text>
    </Stack>
  );
}

function KeyAccount({ engine }: { engine: Engine }) {
  const save = useSaveKey();
  const remove = useRemoveKey();
  const [key, setKey] = useState("");
  return (
    <Stack gap="xs">
      {engine.hasKey ? (
        <Group justify="space-between" gap="sm">
          <Group gap="xs" wrap="nowrap">
            <IconCircleCheck size={18} style={{ flex: "none" }} />
            <Text size="sm" fw={500}>
              Chave de API guardada em {when(engine.keySavedAt)}
            </Text>
          </Group>
          <Button
            size="xs"
            variant="default"
            loading={remove.isPending}
            onClick={() => remove.mutate()}
          >
            Apagar a chave
          </Button>
        </Group>
      ) : (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            save.mutate(key, { onSuccess: () => setKey("") });
          }}
        >
          <Group align="flex-end" gap="xs">
            <PasswordInput
              style={{ flex: "1 1 260px" }}
              label="Chave de API da Anthropic"
              description="Fica cifrada e não aparece de novo. O uso é cobrado na sua conta da Anthropic."
              placeholder="sk-ant-"
              autoComplete="off"
              maxLength={500}
              visibilityToggleButtonProps={{ "aria-label": "Mostrar a chave" }}
              value={key}
              onChange={(event) => setKey(event.currentTarget.value)}
            />
            <Button
              type="submit"
              disabled={!key.trim()}
              loading={save.isPending}
            >
              Guardar
            </Button>
          </Group>
        </form>
      )}
      {engine.loginLine && (
        <details>
          <Text component="summary" size="sm" style={{ cursor: "pointer" }}>
            Este Dogy roda no seu computador? Use o seu plano Claude
          </Text>
          <Stack gap="xs" mt="xs" align="flex-start">
            <Text size="sm">
              Ponha esta linha no arquivo .env e reinicie o Dogy. Vale só para
              você: a Anthropic não deixa um plano atender outras pessoas.
            </Text>
            <Code block style={{ overflowWrap: "anywhere" }}>
              {engine.loginLine}
            </Code>
            <CopyValue value={engine.loginLine} label="Copiar linha" />
          </Stack>
        </details>
      )}
    </Stack>
  );
}

/** The engine of the agents that live inside Dogy. */
export function EnginePanel() {
  const { data: engine, isError } = useEngine();
  const toggle = useSwitchEngine();
  if (isError && !engine) {
    return <Alert color="red">Não foi possível ver o motor dos agentes.</Alert>;
  }
  if (!engine) return <Skeleton height={120} />;
  return (
    <section className={classes.always} aria-label="Motor interno">
      <Stack gap="md">
        <Switch
          label="Motor interno"
          description="O próprio Dogy roda os seus agentes quando você marca um deles com @ na Sala."
          checked={engine.enabled}
          disabled={!engine.isInstalled || toggle.isPending}
          onChange={(event) => toggle.mutate(event.currentTarget.checked)}
        />
        {!engine.isInstalled ? (
          <Text size="sm">
            O motor ainda não foi instalado neste servidor. Quem cuida dele roda{" "}
            <Code>npm ci</Code> na pasta <Code>motor</Code>.
          </Text>
        ) : engine.account === "login" ? (
          <PlanAccount engine={engine} />
        ) : (
          <KeyAccount engine={engine} />
        )}
        {engine.limitedUntil && (
          <Text size="sm" role="status">
            Limite atingido. Os agentes voltam em {when(engine.limitedUntil)}.
          </Text>
        )}
      </Stack>
    </section>
  );
}
