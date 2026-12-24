import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import type { WorkItem } from "../dogy-api";
import { TaskRow } from "./task-row";
import classes from "./home.module.css";

const item = {
  id: "t1", number: 1, title: "Conferir o estoque", description: null, position: 0,
  spaceId: "space", spaceSlug: "space", spaceName: "Loja", isExample: false,
  status: "a_fazer", priority: "media", type: "tarefa", dueDate: "2026-12-21",
  assigneeName: null, plannedDate: null, startDate: null, projectId: null, featureId: null,
  updatedAt: "2026-12-21T12:00:00",
} as WorkItem;

const show = (canEdit: boolean, onTake?: (item: WorkItem) => void, fields: Partial<WorkItem> = {}) =>
  render(
    <MantineProvider>
      <MemoryRouter>
        <ul>
          <TaskRow item={{ ...item, ...fields }} today="2026-12-22" canEdit={canEdit} onMove={vi.fn()} onTake={onTake} />
        </ul>
      </MemoryRouter>
    </MantineProvider>,
  );

beforeEach(() => {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: false, addEventListener() {}, removeEventListener() {} })),
  );
});

it("gives a free task the row that keeps room for Assumir", () => {
  const onTake = vi.fn();
  show(true, onTake);
  expect(screen.getByRole("listitem").classList.contains(classes.free)).toBe(true);
  fireEvent.click(screen.getByRole("button", { name: "Assumir Conferir o estoque" }));
  expect(onTake).toHaveBeenCalledWith(item);
});

it("uses the normal row when there is nothing to take", () => {
  show(true);
  expect(screen.getByRole("listitem").classList.contains(classes.free)).toBe(false);
  expect(screen.queryByRole("button", { name: /Assumir/ })).toBeNull();
});

it("keeps the title margin for readers, without any button", () => {
  const { container } = show(false, vi.fn());
  expect(screen.queryAllByRole("button")).toEqual([]);
  expect(screen.getByRole("listitem").firstElementChild).toBe(
    container.querySelector(`.${classes.lead}`),
  );
  expect(screen.getByText("Atrasada há 1 dia")).toBeTruthy();
});

it("says the planned day of a task with no due date", () => {
  show(true, undefined, { dueDate: null, plannedDate: "2026-12-30" });
  expect(screen.getByText("Planejada para 30/12")).toBeTruthy();
});
