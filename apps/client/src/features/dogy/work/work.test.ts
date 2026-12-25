import { describe, expect, it } from "vitest";
import type { WorkItem } from "../dogy-api";
import { BOARD_COLUMNS, columnOf, columnLabel, placeIn } from "./board-columns";
import {
  DEFAULT_FILTERS,
  filterItems,
  NOBODY,
  peopleOf,
  sortItems,
  withDefaults,
} from "./work-filters";

let next = 1;
const item = (fields: Partial<WorkItem> = {}): WorkItem => {
  const number = next++;
  return {
    id: `id-${number}`,
    number,
    type: "tarefa",
    title: `Item ${number}`,
    description: null,
    status: "a_fazer",
    priority: "media",
    assigneeName: null,
    dueDate: null,
    startDate: null,
    projectId: null,
    featureId: null,
    position: number * 1000,
    isExample: false,
    spaceId: "s",
    spaceSlug: "s",
    spaceName: "S",
    ...fields,
  };
};

describe("automatic columns", () => {
  it("puts a card to do with no planned start in Não planejado", () => {
    expect(columnOf(item())).toBe("nao_planejado");
    expect(columnLabel(item())).toBe("Não planejado");
  });

  it("puts a card to do with a planned start in Planejado", () => {
    expect(columnOf(item({ startDate: "2026-12-30" }))).toBe("planejado");
  });

  it("keeps other statuses in their own columns, date or not", () => {
    expect(columnOf(item({ status: "fazendo", startDate: "2026-12-30" }))).toBe(
      "fazendo",
    );
    expect(columnLabel(item({ status: "fazendo" }))).toBe("Em andamento");
    expect(columnOf(item({ status: "revisao" }))).toBe("revisao");
    expect(columnLabel(item({ status: "feito" }))).toBe("Finalizado");
  });

  it("has five columns, with Fazendo and Em andamento as one", () => {
    expect(BOARD_COLUMNS.map(({ label }) => label)).toEqual([
      "Não planejado",
      "Planejado",
      "Em andamento",
      "Revisão",
      "Finalizado",
    ]);
  });

  it("dropping in Planejado with no date sets today", () => {
    expect(placeIn("planejado", item(), "2026-12-21")).toEqual({
      status: "a_fazer",
      startDate: "2026-12-21",
    });
  });

  it("dropping a late card in Planejado never starts it after its due date", () => {
    expect(
      placeIn("planejado", item({ dueDate: "2026-12-10" }), "2026-12-21"),
    ).toEqual({ status: "a_fazer", startDate: "2026-12-10" });
  });

  it("opens a filter saved with the old planned date by the planned start", () => {
    const old = { sortBy: "plannedDate", descending: true } as never;
    expect(withDefaults(old)).toMatchObject({ sortBy: "startDate", descending: true });
  });

  it("dropping in Planejado keeps a date the card already has", () => {
    expect(
      placeIn("planejado", item({ status: "fazendo", startDate: "2027-01-05" }), "2026-12-21"),
    ).toEqual({ status: "a_fazer", startDate: "2027-01-05" });
  });

  it("dropping in Não planejado removes the date", () => {
    expect(
      placeIn("nao_planejado", item({ startDate: "2027-01-05" }), "2026-12-21"),
    ).toEqual({ status: "a_fazer", startDate: null });
  });

  it("other columns set the status and keep the date", () => {
    expect(
      placeIn("revisao", item({ startDate: "2027-01-05" }), "2026-12-21"),
    ).toEqual({ status: "revisao", startDate: "2027-01-05" });
  });
});

describe("filters", () => {
  const ana = item({ assigneeName: "Ana", priority: "urgente", projectId: "p1", featureId: "f1" });
  const bia = item({ assigneeName: "Bia", priority: "baixa", projectId: "p1" });
  const nobody = item({ priority: "alta", projectId: "p2", type: "bug" });
  const all = [ana, bia, nobody];

  it("with no filter, shows everything", () => {
    expect(filterItems(all, DEFAULT_FILTERS)).toEqual(all);
  });

  it("filters by one or more priorities", () => {
    expect(filterItems(all, { ...DEFAULT_FILTERS, priorities: ["urgente"] })).toEqual([ana]);
    expect(
      filterItems(all, { ...DEFAULT_FILTERS, priorities: ["urgente", "alta"] }),
    ).toEqual([ana, nobody]);
  });

  it("filters by one or more people, and by nobody", () => {
    expect(filterItems(all, { ...DEFAULT_FILTERS, people: ["Bia"] })).toEqual([bia]);
    expect(filterItems(all, { ...DEFAULT_FILTERS, people: ["Ana", NOBODY] })).toEqual([
      ana,
      nobody,
    ]);
  });

  it("filters by project and by feature", () => {
    expect(filterItems(all, { ...DEFAULT_FILTERS, projectId: "p1" })).toEqual([ana, bia]);
    expect(
      filterItems(all, { ...DEFAULT_FILTERS, projectId: "p1", featureId: "f1" }),
    ).toEqual([ana]);
  });

  it("joins filters and the search text", () => {
    expect(
      filterItems(all, { ...DEFAULT_FILTERS, projectId: "p1", search: "bia" }),
    ).toEqual([bia]);
    expect(filterItems(all, { ...DEFAULT_FILTERS, type: "bug" })).toEqual([nobody]);
  });

  it("fills in what an older saved filter lacks", () => {
    expect(withDefaults({ search: "x" })).toEqual({ ...DEFAULT_FILTERS, search: "x" });
    expect(withDefaults(null)).toEqual(DEFAULT_FILTERS);
  });

  it("lists the people once each, by name", () => {
    expect(peopleOf([bia, ana, item({ assigneeName: "Ana " }), nobody])).toEqual([
      "Ana",
      "Bia",
    ]);
  });
});

describe("order", () => {
  const low = item({ priority: "baixa", assigneeName: "Zé", dueDate: "2027-02-01" });
  const urgent = item({ priority: "urgente", status: "revisao", startDate: "2027-01-10" });
  const high = item({ priority: "alta", assigneeName: "Ana", startDate: "2027-01-02" });
  const medium = item({ priority: "media", status: "feito", dueDate: "2027-01-15" });
  const all = [low, urgent, high, medium];

  it("by priority: urgente, alta, média, baixa", () => {
    expect(sortItems(all, "priority").map((i) => i.priority)).toEqual([
      "urgente",
      "alta",
      "media",
      "baixa",
    ]);
    expect(sortItems(all, "priority", true).map((i) => i.priority)).toEqual([
      "baixa",
      "media",
      "alta",
      "urgente",
    ]);
  });

  it("by date, with no date last", () => {
    expect(sortItems(all, "startDate")).toEqual([high, urgent, low, medium]);
    expect(sortItems(all, "dueDate")).toEqual([medium, low, urgent, high]);
    expect(sortItems(all, "dueDate", true)).toEqual([low, medium, urgent, high]);
  });

  it("by status, in the order of the columns", () => {
    expect(sortItems(all, "status")).toEqual([low, high, urgent, medium]);
  });

  it("by person, with nobody last", () => {
    expect(sortItems(all, "assignee")).toEqual([high, low, urgent, medium]);
  });

  it("manual keeps the order of the board and does not change the list", () => {
    const copy = [...all];
    expect(sortItems([medium, low], "manual")).toEqual([low, medium]);
    sortItems(all, "priority");
    expect(all).toEqual(copy);
  });
});
