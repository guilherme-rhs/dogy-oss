import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { AgentsPanel } from "./agents-panel";
import { gainsAccess, TEMPLATES } from "./agent-spec";
import type { Agent, AgentList } from "./agents-api";
import type { Engine } from "./engine-api";
import { ConnectAgent, findConnected } from "./connect-agent";

const api = vi.hoisted(() => ({
  list: undefined as unknown,
  update: vi.fn(),
  save: vi.fn(),
  engine: undefined as unknown,
  login: vi.fn(),
}));
vi.mock("./agents-api", async (original) => ({
  ...(await original<object>()),
  useAgents: () => ({ data: api.list, isFetchedAfterMount: true }),
  useUpdateAgent: () => ({ mutate: api.update }),
  useSaveWebhook: () => ({ mutate: api.save }),
}));

vi.mock("./engine-api", async (original) => ({
  ...(await original<object>()),
  useEngine: () => ({ data: api.engine }),
  useClaudeLogin: () => ({ mutate: api.login }),
  useAgentRuns: () => ({
    data: {
      days: 30,
      total: 12,
      errors: 1,
      averageSeconds: 75,
      last: [
        {
          id: "r1",
          state: "erro",
          error: "tempo",
          seconds: 300,
          createdAt: "2026-12-23T12:00:00.000Z",
        },
      ],
    },
  }),
}));

// These bring the whole application along.
vi.mock("../components/access-tokens", () => ({}));
vi.mock("../components/connect-program", () => ({}));

Object.assign(window, {
  matchMedia: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
});

// The text area that grows asks for the fonts.
Object.assign(document, {
  fonts: { addEventListener() {}, removeEventListener() {} },
});
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};

const START = "2026-12-23T12:00:00.000Z";
const LATER = "2026-12-23T12:00:20.000Z";
const agent = (changes: Partial<Agent> = {}) =>
  ({
    id: "a1",
    name: "Assistente",
    program: "claude-code",
    canCreate: false,
    canEdit: false,
    spaceIds: ["loja"],
    isMine: true,
    runsIn: "externo",
    connectedAt: LATER,
    lastSeenAt: LATER,
    ...changes,
  }) as Agent;
const list = (
  agents: Agent[],
  changes: Partial<AgentList> = {},
): AgentList => ({
  agents,
  spaces: [],
  mcpUrl: "https://dogy.padaria.test/mcp",
  isMcpEnabled: true,
  now: START,
  ...changes,
});
const wizard = () => (
  <MantineProvider env="test">
    <QueryClientProvider client={new QueryClient()}>
      <ConnectAgent onClose={() => {}} onOpenSpec={() => {}} />
    </QueryClientProvider>
  </MantineProvider>
);

const engine = (changes: Partial<Engine> = {}): Engine => ({
  isInstalled: true,
  enabled: true,
  account: "login",
  login: "pc",
  plan: "Claude Pro",
  isConnecting: false,
  connectFailed: false,
  hasKey: false,
  keySavedAt: null,
  isConnected: true,
  limitedUntil: null,
  loginLine: null,
  ...changes,
});
const panel = () => (
  <MantineProvider env="test">
    <QueryClientProvider client={new QueryClient()}>
      <AgentsPanel />
    </QueryClientProvider>
  </MantineProvider>
);

beforeEach(() => {
  api.list = list([]);
  api.engine = engine();
  api.login.mockClear();
  api.update.mockClear();
});

it("connects and disconnects the Claude account", () => {
  api.engine = engine({ isConnected: false, plan: null, login: "nenhum" });
  const { rerender } = render(panel());
  fireEvent.click(screen.getByRole("button", { name: "Conectar com Claude" }));
  expect(api.login).toHaveBeenLastCalledWith("conectar");
  fireEvent.click(screen.getByRole("button", { name: "Usar o login dele" }));
  expect(api.login).toHaveBeenLastCalledWith("usar_pc");
  api.engine = engine({ isConnected: false, isConnecting: true });
  rerender(panel());
  expect(screen.getByRole("status").textContent).toContain(
    "Entre na sua conta",
  );
  api.engine = engine({ login: "dogy" });
  rerender(panel());
  expect(screen.getByText("Conta Claude conectada (plano Pro)")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Desconectar" }));
  expect(api.login).toHaveBeenLastCalledWith("desconectar");
});

it("offers only the key to a person who is not the owner of the computer", () => {
  api.engine = engine({ account: "chave", isConnected: false, plan: null });
  render(panel());
  expect(screen.getByLabelText("Chave de API da Anthropic")).toBeTruthy();
  expect(
    screen.queryByRole("button", { name: "Conectar com Claude" }),
  ).toBeNull();
});

it("shows where the agent runs, and how much it worked", async () => {
  api.list = list([agent({ runsIn: "interno", repliesAtOnce: true })], {
    spaces: [{ id: "loja", name: "Loja" }],
  });
  api.engine = engine({ enabled: false });
  render(panel());
  // It does not promise an answer that would not come.
  expect(screen.getByText("Motor desligado")).toBeTruthy();
  expect(screen.queryByText("Responde na hora")).toBeNull();
  fireEvent.click(screen.getByRole("button", { name: /Mais opções/ }));
  fireEvent.click(await screen.findByText("Ficha do agente"));
  expect(screen.queryByText("Novo token")).toBeNull();
  expect(screen.getByText("1 min 15 s")).toBeTruthy();
  expect(screen.getByText("Passou de 5 minutos")).toBeTruthy();
  fireEvent.click(screen.getByRole("radio", { name: /Agente externo/ }));
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(api.update.mock.calls[0][0]).toMatchObject({
    runsIn: "externo",
    autoReply: undefined,
  });
});

it("gives each program one block with the address of this installation", () => {
  render(wizard());
  const has = (text: string) =>
    expect(document.querySelector("pre").textContent).toBe(text);
  has(
    "claude mcp add --transport http --scope user dogy https://dogy.padaria.test/mcp",
  );
  fireEvent.click(screen.getByRole("radio", { name: "Codex" }));
  has("codex mcp add dogy --url https://dogy.padaria.test/mcp");
  fireEvent.click(screen.getByRole("radio", { name: "Cursor" }));
  expect(JSON.parse(document.querySelector("pre").textContent)).toEqual({
    mcpServers: { dogy: { url: "https://dogy.padaria.test/mcp" } },
  });
  const link = new URL(
    screen.getByRole("link", { name: "Abrir no Cursor" }).getAttribute("href"),
  );
  expect(JSON.parse(atob(link.searchParams.get("config")))).toEqual({
    url: "https://dogy.padaria.test/mcp",
  });
});

it("says by itself that the agent connected", () => {
  const { rerender } = render(wizard());
  expect(screen.queryByText("Conectado")).toBeNull();
  api.list = list([agent({ lastSeenAt: null })], { now: LATER });
  rerender(wizard());
  expect(screen.getByText(/Acesso criado/)).toBeTruthy();
  api.list = list([agent()], { now: LATER });
  rerender(wizard());
  expect(screen.getByText("Conectado")).toBeTruthy();
  // The next step is right there.
  expect(screen.getByText("Só quando chamado")).toBeTruthy();
  fireEvent.click(screen.getByRole("button", { name: "Ativar" }));
  expect(api.save).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("URL do webhook"), {
    target: { value: "https://hook.test/x" },
  });
  fireEvent.change(screen.getByLabelText("Segredo"), {
    target: { value: "ficticio-123" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Ativar" }));
  expect(api.save.mock.calls[0][0]).toEqual({
    id: "a1",
    url: "https://hook.test/x",
    secret: "ficticio-123",
  });
  api.list = list([agent({ hasWebhook: true, repliesAtOnce: true })], {
    now: LATER,
  });
  rerender(wizard());
  expect(screen.getByText("Responde na hora")).toBeTruthy();
  expect(screen.queryByLabelText("Segredo")).toBeNull();
});

it("fills the sheet of the agent from a template", async () => {
  api.list = list([agent({ purpose: null, instructions: null })], {
    spaces: [{ id: "loja", name: "Loja" }],
  });
  render(
    <MantineProvider env="test">
      <QueryClientProvider client={new QueryClient()}>
        <AgentsPanel />
      </QueryClientProvider>
    </MantineProvider>,
  );
  fireEvent.click(screen.getByRole("button", { name: /Mais opções/ }));
  fireEvent.click(await screen.findByText("Ficha do agente"));
  fireEvent.click(screen.getByRole("button", { name: TEMPLATES[1].name }));
  // The template asks for more than the agent has.
  fireEvent.change(screen.getByLabelText("Sua senha"), {
    target: { value: "ficticia" },
  });
  fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
  expect(api.update.mock.calls[0][0]).toMatchObject({
    id: "a1",
    name: "Assistente",
    purpose: TEMPLATES[1].purpose,
    instructions: TEMPLATES[1].instructions,
    canCreate: true,
    canEdit: true,
    spaceIds: ["loja"],
    autoReply: undefined,
  });
});

it("does not take an old agent, nor one of another person, for the new one", () => {
  expect(
    findConnected([agent({ connectedAt: "2026-12-01T00:00:00.000Z" })], START),
  ).toBeUndefined();
  expect(findConnected([agent({ connectedAt: null })], START)).toBeUndefined();
  expect(findConnected([agent({ isMine: false })], START)).toBeUndefined();
});

it("warns about an address without HTTPS", () => {
  api.list = list([], { mcpUrl: "http://192.168.0.9:3000/mcp" });
  render(wizard());
  expect(screen.getByText(/não usa HTTPS/)).toBeTruthy();
});

it("asks for the password only when the agent gains something", () => {
  const values = {
    name: "",
    password: "",
    canCreate: false,
    canEdit: false,
    scope: "some" as const,
    spaceIds: ["loja"],
  };
  expect(gainsAccess(agent(), values)).toBe(false);
  expect(gainsAccess(agent(), { ...values, canEdit: true })).toBe(true);
  // Another space is a gain for one that only reads, too.
  expect(gainsAccess(agent(), { ...values, scope: "all" })).toBe(true);
  const editor = agent({ canEdit: true });
  expect(gainsAccess(editor, { ...values, canEdit: true })).toBe(false);
  expect(gainsAccess(editor, { ...values, canEdit: true, scope: "all" })).toBe(
    true,
  );
  expect(
    gainsAccess(editor, { ...values, canEdit: true, spaceIds: ["loja", "x"] }),
  ).toBe(true);
});
