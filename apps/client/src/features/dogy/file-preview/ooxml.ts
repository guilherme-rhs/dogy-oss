import JSZip from "jszip";

// Dogy: small helpers to read the XML parts inside Office files (.docx, .pptx, .xlsx).

export async function openZip(data: ArrayBuffer | Uint8Array): Promise<JSZip> {
  return JSZip.loadAsync(data);
}

export async function readXml(zip: JSZip, path: string): Promise<Document | null> {
  const file = zip.file(normalizePath(path));
  if (!file) return null;
  const text = await file.async("string");
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.getElementsByTagName("parsererror").length > 0) return null;
  return doc;
}

// Direct children with this local name (prefix ignored).
export function kids(el: Element | Document | null | undefined, name: string): Element[] {
  if (!el) return [];
  const parent = el instanceof Document ? el.documentElement : el;
  if (!parent) return [];
  const out: Element[] = [];
  for (const child of Array.from(parent.children)) {
    if (child.localName === name) out.push(child);
  }
  return out;
}

export function kid(el: Element | Document | null | undefined, name: string): Element | null {
  return kids(el, name)[0] ?? null;
}

// Follows a path of local names: path(sp, "spPr", "xfrm", "off").
export function path(el: Element | Document | null | undefined, ...names: string[]): Element | null {
  let cur: Element | Document | null | undefined = el;
  for (const name of names) {
    cur = kid(cur, name);
    if (!cur) return null;
  }
  return cur as Element;
}

export function all(el: Element | Document | null | undefined, name: string): Element[] {
  if (!el) return [];
  return Array.from(el.getElementsByTagNameNS("*", name));
}

// Attribute by local name, so "r:id" and "r:embed" work whatever the prefix is.
export function attr(el: Element | null | undefined, name: string): string | null {
  if (!el) return null;
  const direct = el.getAttribute(name);
  if (direct !== null) return direct;
  for (const a of Array.from(el.attributes)) {
    if (a.localName === name) return a.value;
  }
  return null;
}

// Relationship attributes (r:id, r:embed). <p:sldId> also has a plain "id", so the
// relationships namespace must win.
export function relAttr(el: Element | null | undefined, name: string): string | null {
  if (!el) return null;
  for (const a of Array.from(el.attributes)) {
    if (a.localName === name && (a.namespaceURI || "").endsWith("/relationships")) return a.value;
  }
  const prefixed = el.getAttribute(`r:${name}`);
  return prefixed ?? attr(el, name);
}

export function numAttr(el: Element | null | undefined, name: string): number | null {
  const v = attr(el, name);
  if (v === null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

export function normalizePath(p: string): string {
  const parts: string[] = [];
  for (const part of p.replace(/\\/g, "/").split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") parts.pop();
    else parts.push(part);
  }
  return parts.join("/");
}

function dirOf(p: string): string {
  const i = p.lastIndexOf("/");
  return i < 0 ? "" : p.slice(0, i);
}

export function relsPathFor(partPath: string): string {
  const dir = dirOf(partPath);
  const base = partPath.slice(dir.length ? dir.length + 1 : 0);
  return normalizePath(`${dir}/_rels/${base}.rels`);
}

export type Relationship = { id: string; type: string; target: string; external: boolean };

// Relationships of a part, with targets resolved to paths inside the zip.
export async function readRels(zip: JSZip, partPath: string): Promise<Map<string, Relationship>> {
  const map = new Map<string, Relationship>();
  const doc = await readXml(zip, relsPathFor(partPath));
  if (!doc) return map;
  for (const rel of kids(doc, "Relationship")) {
    const id = attr(rel, "Id");
    const target = attr(rel, "Target") || "";
    if (!id) continue;
    const external = attr(rel, "TargetMode") === "External";
    const resolved = external
      ? target
      : target.startsWith("/")
        ? normalizePath(target)
        : normalizePath(`${dirOf(partPath)}/${target}`);
    map.set(id, { id, type: attr(rel, "Type") || "", target: resolved, external });
  }
  return map;
}

const IMAGE_TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  bmp: "image/bmp",
  webp: "image/webp",
  svg: "image/svg+xml",
};

export function imageMime(p: string): string | null {
  const ext = p.split(".").pop()?.toLowerCase() || "";
  return IMAGE_TYPES[ext] ?? null;
}

// Pictures become blob: addresses; the caller frees them with URL.revokeObjectURL.
export async function imageUrl(zip: JSZip, p: string, urls: string[]): Promise<string | null> {
  const mime = imageMime(p);
  const file = zip.file(normalizePath(p));
  if (!mime || !file) return null;
  const bytes = await file.async("uint8array");
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  urls.push(url);
  return url;
}
