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
    expect(resolvePageColor({ color: "#ff0000" }).color).toBe(
      PAGE_KIND_COLORS.page,
    );
    expect(isPageColor("red")).toBe(true);
    expect(isPageColor("magenta")).toBe(false);
  });

  it("offers 10 colors and a CSS variable for each", () => {
    expect(PAGE_COLORS).toHaveLength(10);
    expect(pageColorVar("blue")).toBe("var(--dogy-page-blue)");
  });
});
