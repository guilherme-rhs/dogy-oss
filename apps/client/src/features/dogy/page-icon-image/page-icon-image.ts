// Dogy: a top-level page can use an uploaded picture (a project logo) as its
// icon. The page color stays as it is; the picture only replaces the glyph.

export const ICON_IMAGE_TYPES = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/svg+xml",
];
export const ICON_IMAGE_MAX_SOURCE_BYTES = 1024 * 1024;
export const ICON_IMAGE_SIZE = 256;

type IconImageSource = {
  iconImage?: string | null;
  parentPageId?: string | null;
};

/** The picture to show, only for a page at the first level of its space. */
export function rootIconImage(page?: IconImageSource | null): string | null {
  if (!page?.iconImage || page.parentPageId) return null;
  return page.iconImage;
}

/**
 * The path the page keeps for an uploaded picture. The upload answers with a
 * full address (http://host/api/files/...), which the server does not accept.
 */
export function iconImagePath(
  file?: { id?: string; fileName?: string } | null,
): string | null {
  if (!file?.id || !file.fileName) return null;
  return `/api/files/${file.id}/${encodeURIComponent(file.fileName)}`;
}

export function isIconImageFile(file: { type: string; size: number }) {
  return (
    ICON_IMAGE_TYPES.includes(file.type) &&
    file.size > 0 &&
    file.size <= ICON_IMAGE_MAX_SOURCE_BYTES
  );
}

/** The centered square to cut from a width x height picture. */
export function centerSquare(width: number, height: number) {
  const side = Math.max(1, Math.min(width, height));
  return {
    x: Math.round((width - side) / 2),
    y: Math.round((height - side) / 2),
    side,
  };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.decoding = "async";
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("image did not load"));
    image.src = url;
  });
}

/**
 * Cuts the centered square of the picture and saves it as a small PNG
 * (transparent logos stay transparent). An SVG is drawn into the PNG as an
 * image, where its scripts and links never run, so only pixels go up.
 * Returns null when the browser cannot read the picture.
 */
export async function toSquareIconImage(file: File): Promise<File | null> {
  const url = URL.createObjectURL(file);
  try {
    const image = await loadImage(url);
    const width = image.naturalWidth || ICON_IMAGE_SIZE;
    const height = image.naturalHeight || ICON_IMAGE_SIZE;
    const crop = centerSquare(width, height);
    const isSvg = file.type === "image/svg+xml";
    const size = isSvg ? ICON_IMAGE_SIZE : Math.min(ICON_IMAGE_SIZE, crop.side);
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    if (!context) return null;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, crop.x, crop.y, crop.side, crop.side, 0, 0, size, size);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/png"),
    );
    if (!blob || blob.size > ICON_IMAGE_MAX_SOURCE_BYTES) return null;
    const name = file.name.replace(/\.[^.]+$/, "") || "icon";
    return new File([blob], `${name}.png`, { type: "image/png" });
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}
