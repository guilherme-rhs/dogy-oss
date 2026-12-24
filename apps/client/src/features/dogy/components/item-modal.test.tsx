import { MantineProvider } from "@mantine/core";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import type { WorkItem } from "../dogy-api";
import { ItemModal } from "./item-modal";

const save = vi.hoisted(() => vi.fn(async () => ({})));

vi.mock("../dogy-api", () => ({
  useProjects: () => ({ data: [] }),
  useCreateItem: () => ({ mutateAsync: save }),
  useTaskFromExcerpt: () => ({ mutateAsync: save }),
  useUpdateItem: () => ({ mutateAsync: save }),
  useDeleteItem: () => ({}),
}));
vi.mock("./agent-changes", () => ({ AgentChanges: () => null }));
vi.mock("./links-panel", () => ({ LinksPanel: () => null }));
vi.mock("./person-field", () => ({ PersonField: () => null }));

beforeAll(() => {
  window.matchMedia ??= (media) => ({
    media,
    matches: false,
    onchange: null,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
    dispatchEvent: () => false,
  });
  globalThis.ResizeObserver ??= class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
  // jsdom has no fonts; the growing text field listens to them.
  if (!document.fonts)
    Object.defineProperty(document, "fonts", { value: new EventTarget() });
});
afterEach(() => {
  cleanup();
  save.mockClear();
});

const ERROR = "O início não pode ser depois do prazo";
const setDate = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

for (const [mode, id, button] of [
  ["creating", undefined, "Criar tarefa"],
  ["editing", "item", "Salvar"],
] as const) {
  const openWithError = async () => {
    const item = {
      ...(id && { id, number: 1 }),
      title: "Comprar a batedeira",
      startDate: "2027-01-12",
      dueDate: "2027-01-10",
    } as WorkItem;
    render(
      <MantineProvider env="test">
        <ItemModal spaceId="space" item={item} onClose={() => {}} />
      </MantineProvider>,
    );
    fireEvent.click(screen.getByRole("button", { name: button }));
    await screen.findByText(ERROR);
    expect(save).not.toHaveBeenCalled();
  };

  it.each([
    ["Prazo", "2027-01-22"],
    ["Prazo", "2027-01-12"],
    ["Prazo", ""],
    ["Início planejado", "2027-01-05"],
    ["Início planejado", ""],
  ])(`${mode}: a valid date in %s (%s) clears the error`, async (label, value) => {
    await openWithError();
    setDate(label, value);
    expect(screen.queryByText(ERROR)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: button }));
    await vi.waitFor(() => expect(save).toHaveBeenCalledOnce());
  });

  it(`${mode}: the error stays while the due date is still too early`, async () => {
    await openWithError();
    setDate("Prazo", "2027-01-11");
    expect(screen.getByText(ERROR)).toBeTruthy();
  });
}
