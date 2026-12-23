import { useState } from "react";
import {
  Alert,
  Anchor,
  Code,
  SegmentedControl,
  Stack,
  Tabs,
  Text,
} from "@mantine/core";
import { IconAlertTriangle } from "@tabler/icons-react";
import { getAppUrl } from "@/lib/config";
import {
  claudeCodeCommand,
  claudeDesktopConfig,
  codexConfig,
  cursorConfig,
  isSafeAddress,
  TOKEN_PLACEHOLDER,
  type System,
} from "../connect-programs";
import { CopyValue } from "./small-parts";

/** The screen never shows the token here, but the copied file can have it. */
function Snippet({
  build,
  token,
  label,
}: {
  build: (token: string) => string;
  token?: string;
  label: string;
}) {
  return (
    <>
      <Code
        block
        tabIndex={0}
        style={{ overflowWrap: "anywhere", whiteSpace: "pre-wrap" }}
      >
        {build(TOKEN_PLACEHOLDER)}
      </Code>
      <div>
        <CopyValue value={build(token ?? TOKEN_PLACEHOLDER)} label={label} />
      </div>
    </>
  );
}

/** How to connect each program to this installation, with its own address. */
export function ConnectProgram({
  token,
  first = "claude-code",
}: {
  token?: string;
  /** The program that shows first. */
  first?: "claude-code" | "codex" | "cursor" | "others";
}) {
  const [system, setSystem] = useState<System>(
    /win/i.test(navigator.platform ?? "") ? "windows" : "unix",
  );
  const isWindows = system === "windows";
  const address = `${getAppUrl()}/mcp`;
  const tokenInFile = token
    ? "O botão copia já com o token. Não mande esse arquivo para ninguém nem para o git."
    : `Troque ${TOKEN_PLACEHOLDER} pelo token que você guardou. Não mande esse arquivo para ninguém nem para o git.`;
  const mergeFile =
    "Se o arquivo já tiver outros programas, acrescente só a parte “dogy”.";

  return (
    <Stack gap="sm">
      {!isSafeAddress(address) && (
        <Alert color="orange" icon={<IconAlertTriangle size={18} />}>
          Este endereço não usa HTTPS: quem estiver no caminho consegue ler o
          token. Ligue o HTTPS antes de conectar.
        </Alert>
      )}
      <SegmentedControl
        aria-label="Seu computador"
        value={system}
        onChange={(value) => setSystem(value as System)}
        data={[
          { value: "windows", label: "Windows" },
          { value: "unix", label: "Mac ou Linux" },
        ]}
        style={{ alignSelf: "flex-start" }}
      />
      <Tabs defaultValue={first} keepMounted={false}>
        <Tabs.List>
          <Tabs.Tab value="claude-code">Claude Code</Tabs.Tab>
          <Tabs.Tab value="codex">Codex</Tabs.Tab>
          <Tabs.Tab value="cursor">Cursor</Tabs.Tab>
          <Tabs.Tab value="claude-desktop">Claude Desktop</Tabs.Tab>
          <Tabs.Tab value="others">Outros</Tabs.Tab>
        </Tabs.List>

        <Tabs.Panel value="claude-code" pt="md">
          <Stack gap="sm">
            <Text size="sm">
              Cole no {isWindows ? "PowerShell" : "terminal"} do jeito que está.
              Ele pede o token e não mostra o que você cola, então o token não
              fica no histórico.
            </Text>
            <Snippet
              build={() => claudeCodeCommand(system, address)}
              label="Copiar comando"
            />
            <Text size="sm">
              Depois feche o terminal, abra outro e confira com{" "}
              <Code>claude mcp list</Code>.
            </Text>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="codex" pt="md">
          <Stack gap="sm">
            <Text size="sm">
              Abra o arquivo{" "}
              <Code>
                {isWindows
                  ? "%USERPROFILE%\\.codex\\config.toml"
                  : "~/.codex/config.toml"}
              </Code>{" "}
              num editor de texto (crie, se não existir) e cole no fim.
            </Text>
            <Snippet
              build={(value) => codexConfig(address, value)}
              token={token}
              label="Copiar configuração"
            />
            <Text size="sm">{tokenInFile}</Text>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="cursor" pt="md">
          <Stack gap="sm">
            <Text size="sm">
              Abra o arquivo{" "}
              <Code>
                {isWindows
                  ? "%USERPROFILE%\\.cursor\\mcp.json"
                  : "~/.cursor/mcp.json"}
              </Code>{" "}
              num editor de texto (crie, se não existir) e cole. {mergeFile}
            </Text>
            <Snippet
              build={(value) => cursorConfig(address, value)}
              token={token}
              label="Copiar configuração"
            />
            <Text size="sm">{tokenInFile}</Text>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="claude-desktop" pt="md">
          <Stack gap="sm">
            <Text size="sm">
              1. Tenha o{" "}
              <Anchor href="https://nodejs.org" target="_blank" rel="noreferrer">
                Node.js
              </Anchor>{" "}
              22 ou mais novo.
            </Text>
            <Text size="sm">
              2. Baixe o{" "}
              <Anchor href="/dogy-mcp.mjs" download="dogy-mcp.mjs">
                conector dogy-mcp.mjs
              </Anchor>{" "}
              e guarde na sua pasta de usuário.
            </Text>
            <Text size="sm">
              3. No Claude Desktop, abra Configurações (Settings),
              Desenvolvedor (Developer), Editar configuração (Edit Config). Cole no arquivo{" "}
              <Code>claude_desktop_config.json</Code>, com o caminho em que você
              guardou o conector. {mergeFile}
            </Text>
            <Snippet
              build={(value) => claudeDesktopConfig(system, address, value)}
              token={token}
              label="Copiar configuração"
            />
            <Text size="sm">
              {tokenInFile} Feche e abra o Claude Desktop.
            </Text>
          </Stack>
        </Tabs.Panel>

        <Tabs.Panel value="others" pt="md">
          <Stack gap="sm">
            <Text size="sm">
              Escolha um servidor MCP do tipo HTTP (Streamable HTTP) e preencha
              o endereço e o cabeçalho. Cole o token só no campo do cabeçalho,
              nunca na conversa.
            </Text>
            <Snippet build={() => address} label="Copiar endereço" />
            <Snippet
              build={(value) => `Authorization: Bearer ${value}`}
              token={token}
              label="Copiar cabeçalho"
            />
          </Stack>
        </Tabs.Panel>
      </Tabs>
    </Stack>
  );
}
