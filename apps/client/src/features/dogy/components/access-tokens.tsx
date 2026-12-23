import { useState } from "react";
import {
  Alert,
  Badge,
  Button,
  Code,
  Group,
  Modal,
  MultiSelect,
  PasswordInput,
  Radio,
  Select,
  Stack,
  Switch,
  Text,
  TextInput,
} from "@mantine/core";
import { useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { modals } from "@mantine/modals";
import { IconAlertTriangle, IconPlus } from "@tabler/icons-react";
import dayjs from "dayjs";
import { useAtom } from "jotai";
import { ModalFooter } from "@/components/ui/modal-footer.tsx";
import { useGetSpacesQuery } from "@/features/space/queries/space-query";
import { workspaceAtom } from "@/features/user/atoms/current-user-atom";
import { updateWorkspace } from "@/features/workspace/services/workspace-service";
import useUserRole from "@/hooks/use-user-role";
import { getAppUrl } from "@/lib/config";
import {
  AccessToken,
  AccessTokenUse,
  TokenKind,
  useAccessTokens,
  useAccessTokenUses,
  useCreateAccessToken,
  useRevokeAccessToken,
} from "../dogy-api";
import { ConnectProgram } from "./connect-program";
import { CopyValue } from "./small-parts";

const NO_END = "sem";
const VALIDITY = [
  { value: "30", label: "30 dias" },
  { value: "90", label: "90 dias" },
  { value: "365", label: "1 ano" },
  { value: NO_END, label: "Sem validade" },
];
const TEXTS = {
  mcp: {
    placeholder: "Claude Code do notebook",
    create: "Criar token",
    created: "Copie o token agora",
    copy: "Copiar token",
    title: "Novo token",
    hidden: "Os outros ficam invisíveis para a IA.",
    password:
      "O Dogy confirma que é você antes de criar um token que altera ou que não vence.",
    revoke: "Revogar token",
    empty: "Você ainda não tem tokens.",
  },
  extensao: {
    placeholder: "Chrome do trabalho",
    create: "Criar código de conexão",
    created: "Copie o código agora",
    copy: "Copiar código",
    title: "Novo código de conexão",
    hidden: "A extensão não cria nada nos outros.",
    password: "O Dogy confirma que é você antes de criar o código.",
    revoke: "Revogar conexão",
    empty: "Nenhum navegador conectado.",
  },
} satisfies Record<TokenKind, Record<string, string>>;

const OUTCOMES = {
  ok: { label: "feito", color: "green" },
  erro: { label: "com erro", color: "orange" },
  recusado: { label: "recusado", color: "red" },
};

/** An open session is not enough for the tokens that can do more harm. */
const needsPassword = (values: { access: string; validity: string }) =>
  values.access === "write" || values.validity === NO_END;

const formatDay = (date: string) => dayjs(date).format("DD/MM/YYYY");
const formatTime = (date: string) => dayjs(date).format("DD/MM/YYYY HH:mm");

const useSpaces = () =>
  useGetSpacesQuery({ limit: 100, status: "active" }).data?.items ?? [];

function CreateForm({
  kind,
  onClose,
  onCreated,
}: {
  kind: TokenKind;
  onClose: () => void;
  onCreated: (token: string) => void;
}) {
  const spaces = useSpaces();
  const createToken = useCreateAccessToken();
  const isMcp = kind === "mcp";
  const texts = TEXTS[kind];
  const form = useForm({
    initialValues: {
      name: "",
      // The extension only creates, so its token always writes.
      access: isMcp ? "read" : "write",
      scope: "all",
      spaceIds: [] as string[],
      validity: "90",
      password: "",
    },
    validate: {
      name: (value) => (value.trim() ? null : "Dê um nome ao token"),
      spaceIds: (value, { scope }) =>
        scope === "all" || value.length > 0
          ? null
          : "Escolha ao menos um espaço",
      password: (value, values) =>
        value || !needsPassword(values) ? null : "Digite a sua senha",
    },
  });

  const handleSubmit = form.onSubmit(async (values) => {
    try {
      const { token } = await createToken.mutateAsync({
        name: values.name.trim(),
        kind,
        canWrite: values.access === "write",
        spaceIds: values.scope === "all" ? undefined : values.spaceIds,
        expiresInDays:
          values.validity === NO_END ? null : Number(values.validity),
        password: needsPassword(values) ? values.password : undefined,
      });
      onCreated(token);
    } catch {
      // The mutation shows the message.
    }
  });

  return (
    <form onSubmit={handleSubmit}>
      <Stack gap="md">
        <TextInput
          label="Nome"
          description="Para você lembrar onde ele é usado."
          placeholder={texts.placeholder}
          data-autofocus
          maxLength={80}
          autoComplete="off"
          {...form.getInputProps("name")}
        />
        {isMcp && (
          <Radio.Group label="Permissão" {...form.getInputProps("access")}>
            <Stack gap="xs" mt="xs">
              <Radio
                value="read"
                label="Só leitura"
                description="A IA lê e procura, mas não muda nada."
              />
              <Radio
                value="write"
                label="Leitura e escrita"
                description="Também cria e edita. Não apaga."
              />
            </Stack>
          </Radio.Group>
        )}
        <Radio.Group label="Espaços" {...form.getInputProps("scope")}>
          <Stack gap="xs" mt="xs">
            <Radio
              value="all"
              label="Todos os meus"
              description="Inclui os espaços em que você entrar depois."
            />
            <Radio
              value="some"
              label="Só os que eu escolher"
              description={texts.hidden}
            />
          </Stack>
        </Radio.Group>
        {form.values.scope === "some" && (
          <MultiSelect
            aria-label="Espaços permitidos"
            placeholder={
              form.values.spaceIds.length ? undefined : "Escolha os espaços"
            }
            data={spaces.map(({ id, name }) => ({ value: id, label: name }))}
            searchable
            {...form.getInputProps("spaceIds")}
          />
        )}
        <Select
          label="Validade"
          data={VALIDITY.filter(({ value }) => isMcp || value !== NO_END)}
          allowDeselect={false}
          {...form.getInputProps("validity")}
        />
        {form.values.validity === NO_END && (
          <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
            Este token vale até você revogar. Se alguém o copiar, continua com
            acesso. Prefira uma validade.
          </Alert>
        )}
        {needsPassword(form.values) && (
          <PasswordInput
            label="Sua senha"
            description={texts.password}
            autoComplete="current-password"
            {...form.getInputProps("password")}
          />
        )}
      </Stack>
      <ModalFooter>
        <Button variant="default" onClick={onClose}>
          Cancelar
        </Button>
        <Button type="submit" loading={form.submitting}>
          {texts.create}
        </Button>
      </ModalFooter>
    </form>
  );
}

function CreateModal({
  kind,
  onClose,
}: {
  kind: TokenKind;
  onClose: () => void;
}) {
  const [token, setToken] = useState<string>();
  const texts = TEXTS[kind];
  // One value to paste in the extension: the address and the token.
  const value = kind === "mcp" ? token : `${getAppUrl()}#${token}`;
  return (
    <Modal
      opened
      onClose={onClose}
      title={token ? texts.created : texts.title}
      // A click outside must not lose a value that shows only once.
      closeOnClickOutside={!token}
      closeOnEscape={!token}
      size={token ? "lg" : undefined}
    >
      {token ? (
        <>
          <Stack gap="md">
            <Text size="sm">
              Ele aparece só desta vez. Guarde como uma senha e não cole em
              conversas.
            </Text>
            <Code
              block
              style={{ overflowWrap: "anywhere", whiteSpace: "normal" }}
            >
              {value}
            </Code>
            <div>
              <CopyValue value={value} label={texts.copy} />
            </div>
            {kind === "mcp" && (
              <>
                <Text fw={600}>Conectar</Text>
                <ConnectProgram token={token} />
              </>
            )}
          </Stack>
          <ModalFooter>
            <Button onClick={onClose}>Já guardei</Button>
          </ModalFooter>
        </>
      ) : (
        <CreateForm kind={kind} onClose={onClose} onCreated={setToken} />
      )}
    </Modal>
  );
}

/** What a token or an agent did, the newest first. */
export function UseList({
  uses,
  empty,
}: {
  uses?: AccessTokenUse[];
  empty: string;
}) {
  return (
    <>
      {uses?.length === 0 && (
        <Text size="sm" c="dimmed">
          {empty}
        </Text>
      )}
      <Stack gap="xs">
        {uses?.map(({ id, action, outcome, createdAt }) => (
          <Group key={id} justify="space-between" gap="xs">
            <div>
              <Text size="sm">{action}</Text>
              <Text size="xs" c="dimmed">
                {formatTime(createdAt)}
              </Text>
            </div>
            <Badge variant="light" color={OUTCOMES[outcome].color} tt="none">
              {OUTCOMES[outcome].label}
            </Badge>
          </Group>
        ))}
      </Stack>
    </>
  );
}

function UsesModal({
  token,
  onClose,
}: {
  token: AccessToken;
  onClose: () => void;
}) {
  const { data: uses } = useAccessTokenUses(token.id);
  return (
    <Modal opened onClose={onClose} title={`Uso de ${token.name}`}>
      <UseList uses={uses} empty="Este token ainda não foi usado." />
    </Modal>
  );
}

function TokenRow({ token }: { token: AccessToken }) {
  const spaces = useSpaces();
  const revokeToken = useRevokeAccessToken();
  const [showUses, setShowUses] = useState(false);

  const isExpired =
    !!token.expiresAt && dayjs(token.expiresAt).isBefore(dayjs());
  const allowed = token.spaceIds
    ? spaces
        .filter(({ id }) => token.spaceIds?.includes(id))
        .map(({ name }) => name)
        .join(", ") || "Nenhum espaço ao seu alcance"
    : "Todos os seus espaços";
  const validity = token.expiresAt
    ? `${isExpired ? "Venceu" : "Vale até"} ${formatDay(token.expiresAt)}`
    : "Sem validade";
  const lastUse = token.lastUsedAt
    ? `Último uso ${formatTime(token.lastUsedAt)}`
    : "Nunca usado";

  const confirmRevoke = () =>
    modals.openConfirmModal({
      title: TEXTS[token.kind].revoke,
      children: (
        <Text size="sm">
          O que usa “{token.name}” perde o acesso na hora. Não dá para desfazer.
        </Text>
      ),
      labels: { confirm: "Revogar", cancel: "Cancelar" },
      confirmProps: { color: "red" },
      onConfirm: () => revokeToken.mutate(token.id),
    });

  return (
    <Group
      component="li"
      justify="space-between"
      py="md"
      style={{ borderBottom: "1px solid var(--mantine-color-default-border)" }}
    >
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <Group gap="xs">
          <Text fw={600} style={{ overflowWrap: "anywhere" }}>
            {token.name}
          </Text>
          <Badge
            variant="light"
            color={isExpired ? "red" : token.canWrite ? "orange" : "gray"}
            tt="none"
          >
            {isExpired
              ? "Vencido"
              : token.kind === "extensao"
                ? "Só cria"
                : token.canWrite
                  ? "Leitura e escrita"
                  : "Só leitura"}
          </Badge>
        </Group>
        <Text size="sm" c="dimmed">
          {allowed}
        </Text>
        <Text size="sm" c="dimmed">
          {validity}. {lastUse}.
        </Text>
      </div>
      <Group gap="xs">
        <Button variant="default" onClick={() => setShowUses(true)}>
          Ver uso
        </Button>
        <Button variant="light" color="red" onClick={confirmRevoke}>
          Revogar
        </Button>
      </Group>
      {showUses && (
        <UsesModal token={token} onClose={() => setShowUses(false)} />
      )}
    </Group>
  );
}

/** The button that creates a token of this kind, and the list of them. */
export function TokenManager({ kind }: { kind: TokenKind }) {
  const { data: tokens, isError } = useAccessTokens(kind);
  const [isCreating, setIsCreating] = useState(false);
  return (
    <>
      <Button
        leftSection={<IconPlus size={16} />}
        onClick={() => setIsCreating(true)}
        style={{ alignSelf: "flex-start" }}
      >
        {TEXTS[kind].create}
      </Button>

      {isError && (
        <Text size="sm" c="red">
          Não foi possível carregar a lista. Recarregue a página.
        </Text>
      )}
      {tokens?.length === 0 && (
        <Text size="sm" c="dimmed">
          {TEXTS[kind].empty}
        </Text>
      )}
      {!!tokens?.length && (
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {tokens.map((token) => (
            <TokenRow key={token.id} token={token} />
          ))}
        </ul>
      )}

      {isCreating && (
        <CreateModal kind={kind} onClose={() => setIsCreating(false)} />
      )}
    </>
  );
}

/** Off, /mcp answers nobody, and every token stops until it is on again. */
export function McpSwitch() {
  const { isAdmin } = useUserRole();
  const [workspace, setWorkspace] = useAtom(workspaceAtom);
  const [isSaving, setIsSaving] = useState(false);
  // Without a saved value it is on, as on the server.
  const isOn = workspace?.settings?.mcp?.enabled !== false;

  const change = async (allowMcp: boolean) => {
    setIsSaving(true);
    try {
      setWorkspace(await updateWorkspace({ allowMcp }));
    } catch {
      notifications.show({ message: "Não foi possível mudar.", color: "red" });
    } finally {
      setIsSaving(false);
    }
  };

  if (!isAdmin) {
    return isOn ? null : (
      <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
        A conexão com programas de IA está desligada neste Dogy. Peça a um
        administrador para ligar.
      </Alert>
    );
  }
  return (
    <Switch
      checked={isOn}
      disabled={isSaving}
      onChange={(event) => change(event.currentTarget.checked)}
      label="Permitir programas de IA neste Dogy (MCP)"
      description={
        isOn
          ? "Vale para todas as pessoas. Desligar corta o acesso de todos os tokens na hora."
          : "Está desligado: nenhum token funciona, de ninguém. Ligue para conectar um programa."
      }
    />
  );
}

/** Personal tokens, with which an AI program reads and edits the Dogy. */
export function AccessTokens() {
  const address = `${getAppUrl()}/mcp`;

  return (
    <Stack gap="lg" maw={760}>
      <Text size="sm">
        Um token deixa um programa de IA, como Claude Code ou Cursor, usar o
        Dogy em seu nome. Ele nunca passa do que você pode fazer e não mexe em
        usuários, permissões ou configurações.
      </Text>

      <McpSwitch />

      <Group align="end">
        <TextInput
          label="Endereço para conectar (MCP)"
          value={address}
          readOnly
          style={{ flex: "1 1 260px" }}
        />
        <CopyValue value={address} label="Copiar endereço" />
      </Group>

      <TokenManager kind="mcp" />

      <div>
        <Text fw={600} mb="xs">
          Conectar um programa
        </Text>
        <ConnectProgram />
      </div>
    </Stack>
  );
}
