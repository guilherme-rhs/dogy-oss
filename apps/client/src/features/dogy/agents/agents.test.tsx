import { MantineProvider } from "@mantine/core";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { gainsAccess } from "./agents-panel";
import type { Agent, AgentList } from "./agents-api";
import { ConnectAgent, findConnected } from "./connect-agent";

const api = vi.hoisted(() => ({ list: undefined as unknown }));
vi.mock("./agents-api", async (original) => ({
  ...(await original<object>()),
  useAgents: () => ({ data: api.list, isFetchedAfterMount: true }),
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
      <ConnectAgent onClose={() => {}} />
    </QueryClientProvider>
  </MantineProvider>
);

beforeEach(() => {
  api.list = list([]);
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
