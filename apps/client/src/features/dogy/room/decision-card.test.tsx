import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { DecisionCard } from "./decision-card";
import type { Decision } from "./room-api";

Object.assign(window, {
  matchMedia: () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }),
});

// The text field that grows waits for the fonts.
Object.assign(document, {
  fonts: { addEventListener() {}, removeEventListener() {} },
});

const mutate = vi.hoisted(() => vi.fn());
vi.mock("./room-api", () => ({
  useDecide: () => ({ mutate, isPending: false }),
}));

const show = (changes: Partial<Decision> = {}) =>
  render(
    <MantineProvider env="test">
      <DecisionCard
        decision={
          {
            id: "d1",
            action: "apagar",
            title: "Posso apagar a tarefa repetida?",
            reason: null,
            status: "pendente",
            note: null,
            result: null,
            isMine: true,
            ownerName: "Ana Lima",
            agentName: "Assistente",
            withSubpages: false,
            items: [
              {
                type: "task",
                id: "t1",
                below: 0,
                title: "Provar os sucos",
                slugId: null,
              },
              { type: "doc", id: "p1", below: 2, title: null, slugId: null },
            ],
            createdAt: "2026-12-20T12:00:00Z",
            decidedAt: null,
            expiresAt: "2026-12-27T12:00:00Z",
            ...changes,
          } as Decision
        }
      />
    </MantineProvider>,
  );
const button = (name: string) => screen.queryByRole("button", { name });

beforeEach(() => mutate.mockClear());

it("shows what really changes and sends the answer of the owner", () => {
  show();
  expect(screen.getByText("Tarefa: Provar os sucos")).toBeTruthy();
  expect(
    screen.getByText("Página: sem acesso para você e 2 páginas dentro dela"),
  ).toBeTruthy();
  expect(screen.getByText(/Tarefas e reuniões não têm volta/)).toBeTruthy();
  fireEvent.click(button("Aprovar"));
  expect(mutate).toHaveBeenCalledWith({
    id: "d1",
    answer: "aprovar",
    note: undefined,
  });
});

it("asks for a change only with words", () => {
  show();
  fireEvent.click(button("Pedir mudança"));
  expect((button("Enviar pedido") as HTMLButtonElement).disabled).toBe(true);
  fireEvent.change(screen.getByLabelText("O que o agente deve mudar?"), {
    target: { value: "Só a tarefa" },
  });
  fireEvent.click(button("Enviar pedido"));
  expect(mutate).toHaveBeenCalledWith({
    id: "d1",
    answer: "mudanca",
    note: "Só a tarefa",
  });
});

it("gives no button to who does not own the agent, nor after the answer", () => {
  const { unmount } = show({ isMine: false });
  expect(button("Aprovar")).toBeNull();
  expect(screen.getByText("Só Ana Lima decide este pedido.")).toBeTruthy();
  unmount();
  show({ status: "recusada", decidedAt: "2026-12-21T12:00:00Z" });
  expect(button("Aprovar")).toBeNull();
  expect(screen.getByText("Recusado")).toBeTruthy();
});

it("promises no control over what the agent does outside", () => {
  show({ action: "outra", items: [] });
  expect(screen.getByText(/O Dogy só avisa o agente/)).toBeTruthy();
});
