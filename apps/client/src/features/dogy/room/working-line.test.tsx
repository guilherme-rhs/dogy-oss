import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { RoomAgent } from "./room-api";
import { WorkingLine } from "./working-line";

const agent = (name: string, working: RoomAgent["working"]) =>
  ({ id: name, name, working }) as RoomAgent;

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

it("shows only the agents at work, and what each one does", () => {
  render(
    <WorkingLine
      readAt={Date.now()}
      agents={[
        agent("Tonin", { text: "", leftMs: 9_000 }),
        agent("Bia", { text: "lendo as tarefas", leftMs: 9_000 }),
        agent("Parado", null),
      ]}
    />,
  );
  const line = screen.getByRole("status").textContent;
  expect(line).toContain("Tonin está trabalhando…");
  expect(line).toContain("Bia está trabalhando: lendo as tarefas");
  expect(line).not.toContain("Parado");
});

it("goes away by itself when the time ends", () => {
  render(
    <WorkingLine
      readAt={Date.now()}
      agents={[
        agent("Tonin", { text: "", leftMs: 1_000 }),
        agent("Bia", { text: "", leftMs: 3_000 }),
      ]}
    />,
  );
  act(() => void vi.advanceTimersByTime(1_100));
  expect(screen.getByRole("status").textContent).toBe("Bia está trabalhando…");
  act(() => void vi.advanceTimersByTime(2_000));
  expect(screen.getByRole("status").textContent).toBe("");
});

it("counts the ones that do not fit", () => {
  render(
    <WorkingLine
      readAt={Date.now()}
      agents={["A", "B", "C", "D", "E"].map((name) =>
        agent(name, { text: "", leftMs: 9_000 }),
      )}
    />,
  );
  expect(screen.getByText("Mais 2 agentes estão trabalhando")).toBeTruthy();
});
