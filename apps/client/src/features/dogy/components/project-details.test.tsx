import { MantineProvider } from "@mantine/core";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeAll, expect, it, vi } from "vitest";
import type { Project } from "../dogy-api";
import { ProjectDetails } from "./project-details";

const project: Project = {
  id: "project",
  name: "Portal do cliente",
  spaceId: "space",
  spaceSlug: "example",
  spaceName: "Example",
  pageId: "root",
  pageSlugId: "root",
  icon: null,
  iconImage: null,
  color: null,
  ownerName: "Ana",
  summary: null,
  isExample: false,
  createdAt: "2026-12-22",
  currentFeatureId: null,
  total: 0,
  done: 0,
  percent: 0,
  active: 0,
  features: [
    {
      id: "feature",
      name: "Área de cadastro",
      pageId: "feature-page",
      pageSlugId: "feature-page",
      position: 0,
      total: 0,
      done: 0,
      percent: 0,
      active: 0,
    },
  ],
};

vi.mock("../dogy-api", () => ({
  useItems: () => ({ data: [] }),
  useProjectDocs: () => ({ data: [] }),
  useUpdateProject: () => ({}),
  useDeleteProject: () => ({}),
  useCreateFeature: () => ({}),
  useDeleteFeature: () => ({}),
}));

vi.mock("../work/use-refresh-page-tree", () => ({
  useRefreshPageTree: () => vi.fn(),
}));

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
});

it("keeps the three groups collapsible, uses SVG controls and renders a single document tree", () => {
  render(
    <MantineProvider env="test">
      <MemoryRouter>
        <ProjectDetails
          project={project}
          spaceId="space"
          spaceSlug="example"
          readOnly
          onClose={vi.fn()}
        />
      </MemoryRouter>
    </MantineProvider>,
  );

  const planned = screen
    .getByRole("heading", { name: "Planejados" })
    .closest("details");
  expect(planned?.open).toBe(true);
  expect(planned?.querySelector("summary svg")).not.toBeNull();
  expect(within(planned!).getByText("Área de cadastro")).toBeTruthy();
  const page = screen.getByRole("link", {
    name: "Abrir página de Área de cadastro",
  });
  expect(page.querySelector("svg")).not.toBeNull();
  fireEvent.click(planned!.querySelector("summary")!);
  expect(planned?.open).toBe(false);

  for (const name of ["Em andamento", "Concluídos"]) {
    const group = screen.getByRole("heading", { name }).closest("details")!;
    expect(within(group).getByText("Nenhum módulo")).toBeTruthy();
  }
  expect(
    screen.getAllByRole("complementary", { name: "Documentos" }),
  ).toHaveLength(1);
});
