import { MantineProvider } from "@mantine/core";
import { Notifications, notifications } from "@mantine/notifications";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { WorkItem } from "../dogy-api";
import { Board } from "./board";

const move = vi.hoisted(() => vi.fn());
vi.mock("../dogy-api", async (load) => ({
  ...(await load<object>()),
  useMoveItem: () => ({ mutateAsync: move }),
  useGraph: () => ({ data: undefined }),
  useProjects: () => ({ data: [] }),
}));

const item = {
  id: "t1", number: 1, title: "Assar o pão", description: null, position: 3000,
  spaceId: "space", spaceSlug: "space", spaceName: "Loja", isExample: false,
  status: "a_fazer", priority: "media", type: "tarefa", dueDate: "2027-01-20",
  assigneeName: null, startDate: "2026-12-27", projectId: null, featureId: null,
  updatedAt: "2026-12-21T12:00:00",
} as WorkItem;

const show = (fields: Partial<WorkItem> = {}) =>
  render(
    <MantineProvider env="test">
      <Notifications />
      <MemoryRouter>
        <Board spaceId="space" items={[{ ...item, ...fields }]} readOnly={false} onOpen={vi.fn()} onAdd={vi.fn()} />
      </MemoryRouter>
    </MantineProvider>,
  );

const moveTo = async (column: string) => {
  fireEvent.click(document.querySelector("[aria-haspopup=menu]"));
  fireEvent.click(await screen.findByRole("menuitem", { name: column }));
};

beforeEach(() => {
  notifications.clean();
  move.mockReset().mockResolvedValue(undefined);
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })),
  );
});

it("says that the planned start went away, and gives it back", async () => {
  show();
  await moveTo("Não planejado");
  expect(
    await screen.findByText(
      "“Assar o pão” foi para Não planejado. O início planejado (27/12/2026) foi retirado.",
    ),
  ).toBeTruthy();
  expect(move).toHaveBeenLastCalledWith({
    id: "t1", status: "a_fazer", startDate: null, position: 1000,
  });
  fireEvent.click(screen.getByRole("button", { name: "Desfazer" }));
  expect(move).toHaveBeenLastCalledWith({
    id: "t1", status: "a_fazer", startDate: "2026-12-27", position: 3000,
  });
});

it("gives back the column too", async () => {
  show({ status: "fazendo" });
  await moveTo("Não planejado");
  fireEvent.click(await screen.findByRole("button", { name: "Desfazer" }));
  expect(move.mock.lastCall[0]).toMatchObject({ status: "fazendo", startDate: "2026-12-27" });
});

it("says nothing when no date was lost or the move failed", async () => {
  const { unmount } = show({ status: "fazendo", startDate: null });
  await moveTo("Não planejado");
  await waitFor(() => expect(move).toHaveBeenCalledTimes(1));
  unmount();
  show();
  await moveTo("Revisão");
  await waitFor(() => expect(move).toHaveBeenCalledTimes(2));
  move.mockRejectedValue(new Error("no"));
  await moveTo("Não planejado");
  await waitFor(() => expect(move).toHaveBeenCalledTimes(3));
  await new Promise((done) => setTimeout(done, 50));
  expect(screen.queryByRole("button", { name: "Desfazer" })).toBeNull();
});
