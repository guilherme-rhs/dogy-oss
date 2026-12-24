import { MantineProvider } from "@mantine/core";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeAll, expect, it, vi } from "vitest";
import { searchSpotlight } from "../constants";
import { SearchSpotlight } from "./search-spotlight";

const api = vi.hoisted(() => ({
  useSearchItems: vi.fn((_params: unknown, enabled: boolean) => ({
    data: enabled
      ? Array.from({ length: 7 }, (_, n) => ({
          id: `task-${n}`,
          number: n + 1,
          title: `Forno ${n + 1}`,
          status: "fazendo",
          spaceName: "Loja",
          spaceSlug: "loja",
        }))
      : undefined,
    isFetching: false,
  })),
  useUnifiedSearch: vi.fn((_params: unknown, enabled: boolean) => ({
    data: enabled
      ? [{ id: "page", slugId: "p1", title: "Manual do forno", updatedAt: "2026-12-01T12:00:00Z", space: { slug: "loja", name: "Loja" } }]
      : undefined,
    isFetching: false,
  })),
}));

vi.mock("@/features/dogy/dogy-api", () => ({ useSearchItems: api.useSearchItems }));
vi.mock("../hooks/use-unified-search.ts", () => ({ useUnifiedSearch: api.useUnifiedSearch }));
vi.mock("@/features/space/queries/space-query", () => ({
  useGetSpacesQuery: () => ({ data: { items: [] } }),
  useUnlistedSpaceQuery: () => ({}),
}));
vi.mock("@/features/space/components/space-filter-menu", () => ({ SpaceFilterMenu: () => null }));
vi.mock("./label-filter-menu", () => ({ LabelFilterMenu: () => null }));
vi.mock("@/features/search/components/creator-filter-menu", () => ({ CreatorFilterMenu: () => null }));
vi.mock("react-i18next", async (original) => ({
  ...(await original<object>()),
  useTranslation: () => ({ t: (key: string) => key }),
}));

beforeAll(() => {
  Element.prototype.scrollIntoView ??= () => {};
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
});
afterEach(() => {
  act(() => searchSpotlight.close());
  cleanup();
});

const search = async () => {
  render(
    <MantineProvider env="test">
      <MemoryRouter>
        <SearchSpotlight />
      </MemoryRouter>
    </MantineProvider>,
  );
  act(() => searchSpotlight.open());
  fireEvent.change(await screen.findByLabelText("Search"), { target: { value: "forno" } });
  await screen.findByText("Forno 1");
};
const pickType = async (from: string, to: string) => {
  fireEvent.click(screen.getByRole("button", { name: `Type: ${from}` }));
  fireEvent.click(await screen.findByRole("menuitemradio", { name: to }));
};

it("finds tasks and pages at once, with a link to the task", async () => {
  await search();
  expect(screen.getByText("Manual do forno")).toBeTruthy();
  expect(screen.getAllByText(/^Forno \d$/)).toHaveLength(5);
  expect(screen.getByText("Forno 1").closest("a").getAttribute("href")).toBe(
    "/s/loja/gestao?item=task-0",
  );
});

it("shows one type when it is picked", async () => {
  await search();
  await pickType("All", "Tasks");
  expect(screen.queryByText("Manual do forno")).toBeNull();
  expect(screen.getAllByText(/^Forno \d$/)).toHaveLength(7);
  await pickType("Tasks", "Pages");
  expect(screen.getByText("Manual do forno")).toBeTruthy();
  expect(screen.queryByText("Forno 1")).toBeNull();
});
