import { describe, expect, it } from "vitest";
import { centerSquare, iconImagePath, isIconImageFile, rootIconImage } from "./page-icon-image";

describe("page icon picture", () => {
  it("shows the picture only on a top-level page", () => {
    const url = "/api/files/0198c3b2-0000-7000-8000-000000000001/logo.png";
    expect(rootIconImage({ iconImage: url, parentPageId: null })).toBe(url);
    expect(rootIconImage({ iconImage: url })).toBe(url);
    expect(rootIconImage({ iconImage: url, parentPageId: "parent" })).toBeNull();
    expect(rootIconImage({ iconImage: null, parentPageId: null })).toBeNull();
    expect(rootIconImage(undefined)).toBeNull();
  });

  it("accepts PNG, JPG, WebP and SVG pictures up to 1 MB", () => {
    expect(isIconImageFile({ type: "image/png", size: 1000 })).toBe(true);
    expect(isIconImageFile({ type: "image/webp", size: 1000 })).toBe(true);
    expect(isIconImageFile({ type: "image/svg+xml", size: 1000 })).toBe(true);
    expect(isIconImageFile({ type: "image/gif", size: 1000 })).toBe(false);
    expect(isIconImageFile({ type: "text/html", size: 1000 })).toBe(false);
    expect(isIconImageFile({ type: "image/png", size: 0 })).toBe(false);
    expect(isIconImageFile({ type: "image/jpeg", size: 1024 * 1024 })).toBe(true);
    expect(isIconImageFile({ type: "image/jpeg", size: 1024 * 1024 + 1 })).toBe(false);
  });

  it("saves the path of the upload, never its full address", () => {
    const id = "0198c3b2-0000-7000-8000-000000000001";
    const upload = { id, fileName: "minha marca.png", url: `http://localhost/api/files/${id}/x` };
    expect(iconImagePath(upload)).toBe(`/api/files/${id}/minha%20marca.png`);
    expect(iconImagePath({ id })).toBeNull();
    expect(iconImagePath(undefined)).toBeNull();
  });

  it("cuts the centered square of the picture", () => {
    expect(centerSquare(400, 200)).toEqual({ x: 100, y: 0, side: 200 });
    expect(centerSquare(120, 300)).toEqual({ x: 0, y: 90, side: 120 });
    expect(centerSquare(64, 64)).toEqual({ x: 0, y: 0, side: 64 });
  });
});
