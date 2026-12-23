import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { MantineProvider } from "@mantine/core";
import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ProjectIcon } from "@/features/dogy/components/project-icon";
import { getPageIcon } from "@/lib/utils";
import { PageListIcon } from "./page-list-icon";
import {
  PageSymbol,
  pageSymbols,
  pageSymbolText,
  pageSymbolValue,
} from "./page-symbol";

Object.defineProperty(window, "matchMedia", {
  value: () => ({
    matches: false,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
  }),
});

const SRC = join(process.cwd(), "src");
const show = (node: React.ReactNode) =>
  render(
    <MantineProvider withCssVariables={false} withGlobalClasses={false}>
      {node}
    </MantineProvider>,
  ).container;

/** Every shared way to draw the icon of a page or project. */
const drawings: [string, (icon: string) => React.ReactNode][] = [
  ["PageSymbol", (icon) => <PageSymbol value={icon} />],
  ["PageListIcon", (icon) => <PageListIcon icon={icon} />],
  ["getPageIcon", (icon) => getPageIcon(icon)],
  [
    "ProjectIcon",
    (icon) => <ProjectIcon project={{ icon, iconImage: null, color: null }} />,
  ],
];

describe.each(drawings)("%s", (_name, draw) => {
  it.each(["tabler:users", "tabler:folder", "tabler:naoexiste", "outro:x", "folder"])(
    "draws %s and never shows the code",
    (icon) => {
      const view = show(draw(icon));
      expect(view.querySelectorAll("svg")).toHaveLength(1);
      expect(view.textContent).not.toMatch(/[a-z]/i);
    },
  );

  it.each(["🚀", "1️⃣", "🇧🇷"])("keeps the emoji %s", (icon) => {
    const view = show(draw(icon));
    expect(view.textContent).toContain(icon);
    expect(view.querySelector("svg")).toBeNull();
  });
});

describe("saved pictures and pages without icon", () => {
  it("prefers the picture", () => {
    const view = show(<PageListIcon icon="tabler:users" iconImage="/a.png" />);
    expect(view.querySelector("img")?.getAttribute("src")).toBe("/a.png");
    expect(view.textContent).not.toContain("tabler:");
  });

  it("draws the default icon", () => {
    expect(show(<PageListIcon icon={null} />).querySelector("svg")).toBeTruthy();
  });
});

describe("pageSymbolText", () => {
  it("only gives what text can show", () => {
    expect(pageSymbolText("🚀")).toBe("🚀");
    for (const icon of ["tabler:users", "tabler:naoexiste", "", null, undefined])
      expect(pageSymbolText(icon)).toBe("");
  });
});

it("names every icon of the picker without broken accents", () => {
  for (const [name, label] of pageSymbols) {
    expect(label).toMatch(/^[A-Za-zÀ-ú ]+$/);
    expect(
      show(<PageSymbol value={pageSymbolValue(name)} />).querySelector("svg"),
    ).toBeTruthy();
  }
});

describe("source code", () => {
  // Their `icon` is a ready element, not the saved code of a page.
  const readyElements = [
    "features/space/components/space-home-page-select.tsx",
  ];
  const rules = [
    // <span>{page.icon}</span>, {page.icon || "x"}, {page.icon ? page.icon : …}
    /(?<![=$])\{\s*[\w.?!]+\.icon\s*(\}|\|\||\?\?)/,
    /(?<![=$])\{[^{}]*\?\s*[\w.?!]+\.icon\s*:/,
    // `${page.icon} ${page.title}`
    /\$\{\s*[\w.?!]+\.icon\b/,
    // page.icon + " " + page.title
    /\.icon\s*\+\s*["'`]/,
    /["']tabler:/,
  ];
  const breaks = (code: string) => rules.some((rule) => rule.test(code));

  it("notices raw icons", () => {
    expect(breaks("<span>{page.icon}</span>")).toBe(true);
    expect(breaks('{page?.icon || "x"}')).toBe(true);
    expect(breaks("<b>{page.icon ? page.icon : null}</b>")).toBe(true);
    expect(breaks("`${page.icon} ${page.title}`")).toBe(true);
    expect(breaks("<PageSymbol value={page.icon} />")).toBe(false);
  });

  it("never shows the saved icon of a page as text", () => {
    const files = readdirSync(SRC, { recursive: true, encoding: "utf8" })
      .map((file) => file.replaceAll("\\", "/"))
      .filter(
        (file) =>
          /\.tsx?$/.test(file) &&
          !/\.test\.tsx?$/.test(file) &&
          !file.endsWith("common/page-symbol.tsx") &&
          !readyElements.includes(file),
      );
    expect(files.length).toBeGreaterThan(100);
    const raw = files.filter((file) =>
      breaks(readFileSync(join(SRC, file), "utf8")),
    );
    expect(raw).toEqual([]);
  });
});
