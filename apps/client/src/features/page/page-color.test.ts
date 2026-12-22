import { describe, expect, it } from "vitest";
import {
  PAGE_COLORS,
  PAGE_KIND_COLORS,
  isPageColor,
  pageColorVar,
  resolvePageColor,
} from "./page-color";

describe("resolvePageColor", () => {
  it("uses the automatic color of the page type", () => {
    expect(resolvePageColor({})).toMatchObject({
      color: PAGE_KIND_COLORS.page,
      kind: "page",
      automatic: true,
      passDown: null,
    });
    expect(resolvePageColor({ hasChildren: true })).toMatchObject({
      color: PAGE_KIND_COLORS.folder,
      kind: "folder",
      automatic: true,
    });
  });

  it("inherits the parent color when the page has none", () => {
    expect(resolvePageColor({ inheritedColor: "pink" })).toMatchObject({
      color: "pink",
      passDown: "pink",
      automatic: false,
    });
  });

  it("prefers the page's own color", () => {
    expect(
      resolvePageColor({ color: "teal", inheritedColor: "pink" }),
    ).toMatchObject({ color: "teal", passDown: "teal" });
  });

  it("ignores unknown colors", () => {
    expect(resolvePageColor({ color: "#f00" }).color).toBe(
      PAGE_KIND_COLORS.page,
    );
    expect(isPageColor("red")).toBe(true);
    expect(isPageColor("magenta")).toBe(false);
  });

  it("inherits custom hex colors and keeps invalid values out of CSS", () => {
    expect(resolvePageColor({ inheritedColor: "#F0ff01" }).passDown).toBe(
      "#F0ff01",
    );
    expect(
      resolvePageColor({ color: "#112233", inheritedColor: "pink" }).color,
    ).toBe("#112233");
    expect(isPageColor("#112233\n")).toBe(false);
    expect(isPageColor("#11223344")).toBe(false);
  });

  it("uses different accessible accents for extreme hex colors", () => {
    expect(pageColorVar("#FFFFFF")).toMatch(
      /^light-dark\(rgb\((?!255 )\d+ \d+ \d+\), rgb\(255 255 255\)\)$/,
    );
    expect(pageColorVar("#000000")).toMatch(
      /^light-dark\(rgb\(0 0 0\), rgb\((?!0 )\d+ \d+ \d+\)\)$/,
    );
  });

  it("offers 10 colors and a CSS variable for each", () => {
    expect(PAGE_COLORS).toHaveLength(10);
    expect(pageColorVar("blue")).toBe("var(--dogy-page-blue)");
  });
});
