import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { GraphView, type MapEdge, type MapNode } from "./graph-view";

const nodes: MapNode[] = [
  ["root", "Portal"],
  ["docs", "Cadastro"],
  ["work", "Permissões"],
  ["other", "Relatórios"],
].map(([id, label]) => ({
  id,
  label,
  type: "doc",
  url: `/${id}`,
  isExample: false,
  projectId: "project",
  projectColor: "#12806D",
  spaceId: "space",
  spaceSlug: "space",
  spaceName: "Operações",
}));
const edges: MapEdge[] = [
  { sourceId: "root", targetId: "docs", kind: "subpagina" },
  { sourceId: "root", targetId: "work", kind: "ligacao" },
];
const graph = { nodes, edges };

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({
      matches: true,
      addEventListener() {},
      removeEventListener() {},
    })),
  );
  vi.spyOn(SVGElement.prototype, "getBoundingClientRect").mockReturnValue(
    new DOMRect(0, 0, 800, 600),
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue({
    measureText: (text: string) => ({ width: text.length * 7 }),
  } as CanvasRenderingContext2D);
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function renderMap(selectedId?: string) {
  const onSelect = vi.fn();
  const onOpen = vi.fn();
  const view = render(
    <MantineProvider env="test">
      <GraphView
        graph={graph}
        selectedId={selectedId}
        onSelect={onSelect}
        onOpen={onOpen}
      />
    </MantineProvider>,
  );
  return {
    ...view,
    onSelect,
    onOpen,
    labels: () =>
      Array.from(
        view.container.querySelectorAll<SVGTextElement>("[data-label]"),
      ),
  };
}

it("starts without names, fades them with zoom, and can show every name", () => {
  const { labels } = renderMap();
  expect(labels()).toHaveLength(0);

  fireEvent.click(screen.getByRole("button", { name: "Aproximar" }));
  const opacity = Number(labels()[0]?.style.opacity);
  expect(opacity).toBeGreaterThan(0);
  expect(opacity).toBeLessThan(1);
  fireEvent.click(screen.getByRole("button", { name: "Afastar" }));
  expect(labels()).toHaveLength(0);

  const toggle = screen.getByRole("button", { name: "Mostrar todos os nomes" });
  fireEvent.click(toggle);
  expect(toggle.getAttribute("aria-pressed")).toBe("true");
  expect(labels()).toHaveLength(nodes.length);
  fireEvent.click(toggle);
  expect(labels()).toHaveLength(0);
});

function pointer(
  target: Element,
  type: string,
  pointerType: "mouse" | "touch",
) {
  const event = new MouseEvent(type, { bubbles: true });
  Object.assign(event, { pointerType, pointerId: 1, isPrimary: true });
  fireEvent(target, event);
}

it("highlights only the hovered node and its direct links and sizes nodes by degree", () => {
  const { container, labels, onSelect } = renderMap();
  const portal = screen.getByRole("button", { name: /Portal/ });
  const docs = screen.getByRole("button", { name: /Cadastro/ });
  const other = screen.getByRole("button", { name: /Relatórios/ });
  expect(
    Number(portal.querySelector("circle")?.getAttribute("r")),
  ).toBeGreaterThan(Number(docs.querySelector("circle")?.getAttribute("r")));
  pointer(portal, "pointerover", "mouse");
  expect(labels().map((label) => label.textContent)).toEqual(["Portal"]);
  expect(docs.hasAttribute("data-faded")).toBe(false);
  expect(other.hasAttribute("data-faded")).toBe(true);
  expect(container.querySelectorAll("line[data-strong]")).toHaveLength(2);
  fireEvent.keyDown(portal, { key: " " });
  expect(onSelect).toHaveBeenCalledWith(nodes[0]);
  pointer(portal, "pointerout", "mouse");
  expect(labels()).toHaveLength(0);
});

it("selects on touch and keeps the selected name visible", () => {
  const { labels, onSelect, onOpen, rerender } = renderMap();
  const docs = screen.getByRole("button", { name: /Cadastro/ });
  const svg = screen.getByRole("group", { name: "Grafo de ligações" });
  Object.defineProperty(svg, "setPointerCapture", { value: vi.fn() });
  pointer(docs, "pointerdown", "touch");
  pointer(svg, "pointerup", "touch");
  expect(onSelect).toHaveBeenCalledWith(nodes[1]);
  rerender(
    <MantineProvider env="test">
      <GraphView
        graph={graph}
        selectedId="docs"
        onSelect={onSelect}
        onOpen={onOpen}
      />
    </MantineProvider>,
  );
  expect(labels().map((label) => label.textContent)).toEqual(["Cadastro"]);
  fireEvent.keyDown(screen.getByRole("button", { name: /Cadastro/ }), {
    key: "Enter",
  });
  expect(onOpen).toHaveBeenCalledWith(nodes[1]);
});
