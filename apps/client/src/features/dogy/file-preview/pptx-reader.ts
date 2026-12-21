import JSZip from "jszip";
import {
  all,
  attr,
  imageUrl,
  kid,
  kids,
  numAttr,
  openZip,
  path,
  readRels,
  readXml,
  relAttr,
  Relationship,
} from "./ooxml";

// Dogy: reads an .pptx file into simple slides (boxes, text, pictures, tables).
// It is a quick look, not a perfect copy: animations, charts, SmartArt and effects are left out.

export type SlideRun = {
  text: string;
  sizePt: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  font?: string;
  breakAfter?: boolean;
};

export type SlideParagraph = {
  runs: SlideRun[];
  align: "left" | "center" | "right" | "justify";
  bullet?: string;
  level: number;
  sizePt: number;
};

type Box = { x: number; y: number; w: number; h: number; rot?: number };

export type SlideShape = Box & {
  kind: "shape";
  fill?: string;
  image?: string | null;
  line?: string;
  lineWidthPt?: number;
  geometry?: "ellipse" | "round" | "rect";
  paragraphs: SlideParagraph[];
  anchor: "top" | "middle" | "bottom";
  insets: { l: number; t: number; r: number; b: number };
  fontScale: number;
};

export type SlideImage = Box & { kind: "image"; src: string | null };

export type SlideTable = Box & { kind: "table"; rows: SlideParagraph[][][] };

export type SlideOther = Box & { kind: "other"; label: "chart" | "diagram" | "media" | "object" };

export type SlideItem = SlideShape | SlideImage | SlideTable | SlideOther;

export type Slide = {
  number: number;
  hidden: boolean;
  background: { color?: string; image?: string | null };
  items: SlideItem[];
  notes: string;
};

export type Presentation = {
  width: number;
  height: number;
  slides: Slide[];
  // blob: addresses of the pictures; free them when the viewer closes.
  urls: string[];
};

export const MAX_SLIDES = 300;
const EMU_PER_PT = 12700;
const DEFAULT_INSETS = { l: 91440, t: 45720, r: 91440, b: 45720 };

/* ---------- colors ---------- */

type Theme = Record<string, string>;

const PRESET_COLORS: Record<string, string> = {
  black: "000000",
  white: "FFFFFF",
  red: "FF0000",
  green: "008000",
  blue: "0000FF",
  yellow: "FFFF00",
  gray: "808080",
  orange: "FFA500",
};

function hexToRgb(hex: string): [number, number, number] {
  const n = parseInt(hex.slice(0, 6), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) return [l * 255, l * 255, l * 255];
  const hue = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  return [hue(p, q, h + 1 / 3) * 255, hue(p, q, h) * 255, hue(p, q, h - 1 / 3) * 255];
}

function clamp01(v: number) {
  return Math.max(0, Math.min(1, v));
}

// Applies lumMod, lumOff, tint, shade and alpha, the changes PowerPoint uses most.
export function applyColorMods(hex: string, el: Element): string {
  let [r, g, b] = hexToRgb(hex);
  let alpha = 1;
  for (const mod of Array.from(el.children)) {
    const val = (numAttr(mod, "val") ?? 100000) / 100000;
    switch (mod.localName) {
      case "lumMod":
      case "lumOff": {
        const [h, s, l] = rgbToHsl(r, g, b);
        const nl = mod.localName === "lumMod" ? l * val : l + val;
        [r, g, b] = hslToRgb(h, s, clamp01(nl));
        break;
      }
      case "tint":
        r = r + (255 - r) * (1 - val);
        g = g + (255 - g) * (1 - val);
        b = b + (255 - b) * (1 - val);
        break;
      case "shade":
        r *= val;
        g *= val;
        b *= val;
        break;
      case "alpha":
        alpha = clamp01(val);
        break;
    }
  }
  const to = (v: number) => Math.round(Math.max(0, Math.min(255, v)));
  if (alpha < 1) return `rgba(${to(r)}, ${to(g)}, ${to(b)}, ${Number(alpha.toFixed(3))})`;
  return `#${[r, g, b].map((v) => to(v).toString(16).padStart(2, "0")).join("")}`;
}

// Reads the color inside a fill-like element (<a:solidFill>, <a:fontRef>, ...).
export function readColor(holder: Element | null, theme: Theme): string | undefined {
  if (!holder) return undefined;
  for (const c of Array.from(holder.children)) {
    let hex: string | undefined;
    switch (c.localName) {
      case "srgbClr":
        hex = attr(c, "val") || undefined;
        break;
      case "sysClr":
        hex = attr(c, "lastClr") || (attr(c, "val") === "window" ? "FFFFFF" : "000000");
        break;
      case "schemeClr":
        hex = theme[attr(c, "val") || ""];
        break;
      case "prstClr":
        hex = PRESET_COLORS[attr(c, "val") || ""];
        break;
      case "scrgbClr": {
        const p = (k: string) => Math.round(((numAttr(c, k) ?? 0) / 100000) * 255);
        hex = [p("r"), p("g"), p("b")].map((v) => v.toString(16).padStart(2, "0")).join("");
        break;
      }
      default:
        continue;
    }
    if (!hex || !/^[0-9a-fA-F]{6}$/.test(hex)) return undefined;
    return applyColorMods(hex, c);
  }
  return undefined;
}

async function readTheme(zip: JSZip, themePath: string | undefined, master: Document | null): Promise<Theme> {
  const theme: Theme = {};
  const doc = themePath ? await readXml(zip, themePath) : null;
  const scheme = doc ? all(doc, "clrScheme")[0] : null;
  if (scheme) {
    for (const c of Array.from(scheme.children)) {
      const v = kid(c, "srgbClr");
      const sys = kid(c, "sysClr");
      const hex = v ? attr(v, "val") : sys ? attr(sys, "lastClr") : null;
      if (hex) theme[c.localName] = hex;
    }
  }
  // The master says which theme color is "text" and "background".
  const map = path(master, "clrMap");
  const alias: Record<string, string> = { bg1: "lt1", tx1: "dk1", bg2: "lt2", tx2: "dk2" };
  for (const [key, fallback] of Object.entries(alias)) {
    const target = attr(map, key) || fallback;
    if (theme[target]) theme[key] = theme[target];
  }
  theme.phClr = theme.phClr ?? theme.accent1 ?? "4472C4";
  return theme;
}

/* ---------- placeholders and text styles ---------- */

type Placeholder = { type: string; idx: string | null; el: Element };

function placeholderOf(el: Element): { type: string; idx: string | null } | null {
  const nv = Array.from(el.children).find((c) => c.localName.startsWith("nv"));
  const ph = path(nv, "nvPr", "ph");
  if (!ph) return null;
  return { type: attr(ph, "type") || "obj", idx: attr(ph, "idx") };
}

function collectPlaceholders(doc: Document | null): Placeholder[] {
  const tree = path(doc, "cSld", "spTree");
  const out: Placeholder[] = [];
  for (const el of Array.from(tree?.children ?? [])) {
    const ph = placeholderOf(el);
    if (ph) out.push({ ...ph, el });
  }
  return out;
}

const TYPE_FALLBACK: Record<string, string> = { ctrTitle: "title", subTitle: "body", obj: "body" };

function findPlaceholder(list: Placeholder[], ph: { type: string; idx: string | null }, byIdx: boolean) {
  if (byIdx && ph.idx !== null) {
    const hit = list.find((p) => p.idx === ph.idx);
    if (hit) return hit.el;
  }
  const exact = list.find((p) => p.type === ph.type);
  if (exact) return exact.el;
  const alt = TYPE_FALLBACK[ph.type];
  return alt ? list.find((p) => p.type === alt)?.el ?? null : null;
}

type Context = {
  zip: JSZip;
  theme: Theme;
  urls: string[];
  layoutPh: Placeholder[];
  masterPh: Placeholder[];
  masterStyles: Element | null;
};

type ShapeStyle = {
  // From the most specific to the most general: shape, layout, master, master text style.
  lists: (Element | null)[];
  bodyPrs: (Element | null)[];
  fontRef?: string;
  fontColor?: string;
};

function levelProps(list: Element | null, level: number): Element | null {
  return kid(list, `lvl${level + 1}pPr`);
}

function textStyleFor(type: string | null, ctx: Context): Element | null {
  if (!type) return path(ctx.masterStyles, "otherStyle");
  if (type === "title" || type === "ctrTitle") return path(ctx.masterStyles, "titleStyle");
  if (type === "body" || type === "subTitle" || type === "obj") return path(ctx.masterStyles, "bodyStyle");
  return path(ctx.masterStyles, "otherStyle");
}

/* ---------- geometry ---------- */

type Transform = (b: Box) => Box;

const identity: Transform = (b) => b;

function readXfrm(xfrm: Element | null): Box | null {
  const off = kid(xfrm, "off");
  const ext = kid(xfrm, "ext");
  if (!off || !ext) return null;
  const rot = numAttr(xfrm, "rot");
  return {
    x: numAttr(off, "x") ?? 0,
    y: numAttr(off, "y") ?? 0,
    w: numAttr(ext, "cx") ?? 0,
    h: numAttr(ext, "cy") ?? 0,
    ...(rot ? { rot: rot / 60000 } : {}),
  };
}

function groupTransform(grpSpPr: Element | null, outer: Transform): Transform {
  const xfrm = kid(grpSpPr, "xfrm");
  const box = readXfrm(xfrm);
  const chOff = kid(xfrm, "chOff");
  const chExt = kid(xfrm, "chExt");
  if (!box || !chOff || !chExt) return outer;
  const cx = numAttr(chOff, "x") ?? 0;
  const cy = numAttr(chOff, "y") ?? 0;
  const sx = box.w / (numAttr(chExt, "cx") || box.w || 1);
  const sy = box.h / (numAttr(chExt, "cy") || box.h || 1);
  return (b) =>
    outer({
      ...b,
      x: box.x + (b.x - cx) * sx,
      y: box.y + (b.y - cy) * sy,
      w: b.w * sx,
      h: b.h * sy,
    });
}

/* ---------- text ---------- */

const ALIGN: Record<string, SlideParagraph["align"]> = {
  l: "left",
  ctr: "center",
  r: "right",
  just: "justify",
  dist: "justify",
};

function firstDefined<T>(values: (T | undefined | null)[]): T | undefined {
  for (const v of values) if (v !== undefined && v !== null) return v;
  return undefined;
}

function boolAttr(el: Element | null, name: string): boolean | undefined {
  const v = attr(el, name);
  if (v === null) return undefined;
  return v === "1" || v === "true";
}

function readParagraphs(txBody: Element | null, style: ShapeStyle, ctx: Context): SlideParagraph[] {
  if (!txBody) return [];
  const lists = [kid(txBody, "lstStyle"), ...style.lists];
  const paragraphs: SlideParagraph[] = [];

  for (const p of kids(txBody, "p")) {
    const pPr = kid(p, "pPr");
    const level = Math.min(8, numAttr(pPr, "lvl") ?? 0);
    const levels = [pPr, ...lists.map((l) => levelProps(l, level))];
    const defaults = levels.map((l) => kid(l, "defRPr"));

    const prop = <T>(read: (rPr: Element | null) => T | undefined, rPr: Element | null) =>
      firstDefined([read(rPr), ...defaults.map(read)]);

    const sizeOf = (rPr: Element | null) => {
      const sz = prop((e) => numAttr(e, "sz") ?? undefined, rPr);
      return sz ? sz / 100 : 18;
    };

    const runs: SlideRun[] = [];
    for (const child of Array.from(p.children)) {
      const name = child.localName;
      if (name !== "r" && name !== "fld" && name !== "br") continue;
      const rPr = kid(child, "rPr");
      if (name === "br") {
        if (runs.length) runs[runs.length - 1].breakAfter = true;
        else runs.push({ text: "", sizePt: sizeOf(rPr), breakAfter: true });
        continue;
      }
      const text = kid(child, "t")?.textContent ?? "";
      // The shape's own style (fontRef) wins over the master text styles.
      const readFill = (e: Element | null) => readColor(kid(e, "solidFill"), ctx.theme);
      const color = firstDefined([
        readFill(rPr),
        readFill(defaults[0]),
        readFill(defaults[1]),
        style.fontRef,
        ...defaults.slice(2).map(readFill),
        style.fontColor,
      ]);
      const font = prop((e) => {
        const latin = kid(e, "latin");
        const face = attr(latin, "typeface");
        return face && !face.startsWith("+") ? face : undefined;
      }, rPr);
      const u = prop((e) => attr(e, "u") ?? undefined, rPr);
      const strike = prop((e) => attr(e, "strike") ?? undefined, rPr);
      runs.push({
        text,
        sizePt: sizeOf(rPr),
        bold: prop((e) => boolAttr(e, "b"), rPr),
        italic: prop((e) => boolAttr(e, "i"), rPr),
        underline: !!u && u !== "none",
        strike: !!strike && strike !== "noStrike",
        ...(color ? { color } : {}),
        ...(font ? { font } : {}),
      });
    }

    const algn = firstDefined(levels.map((l) => attr(l, "algn") ?? undefined));
    let bullet: string | undefined;
    for (const l of levels) {
      if (!l) continue;
      if (kid(l, "buNone")) break;
      const ch = kid(l, "buChar");
      if (ch) {
        bullet = attr(ch, "char") || "•";
        break;
      }
      if (kid(l, "buAutoNum")) {
        bullet = "#";
        break;
      }
    }
    const hasText = runs.some((r) => r.text.trim() !== "");
    paragraphs.push({
      runs,
      align: ALIGN[algn ?? "l"] ?? "left",
      ...(bullet && hasText ? { bullet } : {}),
      level,
      sizePt: runs[0]?.sizePt ?? sizeOf(kid(p, "endParaRPr")),
    });
  }

  // Numbered lists: replace "#" with 1., 2., 3. per level.
  const counters: number[] = [];
  for (const para of paragraphs) {
    if (para.bullet === "#") {
      counters[para.level] = (counters[para.level] ?? 0) + 1;
      counters.length = para.level + 1;
      para.bullet = `${counters[para.level]}.`;
    } else if (!para.bullet) {
      counters.length = 0;
    }
  }
  return paragraphs;
}

/* ---------- shapes ---------- */

function relTarget(rels: Map<string, Relationship>, id: string | null): string | null {
  if (!id) return null;
  const rel = rels.get(id);
  return rel && !rel.external ? rel.target : null;
}

async function readFillImage(
  blipFill: Element | null,
  rels: Map<string, Relationship>,
  ctx: Context,
): Promise<string | null> {
  const blip = kid(blipFill, "blip");
  const target = relTarget(rels, relAttr(blip, "embed"));
  return target ? imageUrl(ctx.zip, target, ctx.urls) : null;
}

type ReadOptions = {
  rels: Map<string, Relationship>;
  ctx: Context;
  // Shapes from the layout and master: their placeholders are prompts, not content.
  decorationOnly: boolean;
};

async function readShape(el: Element, transform: Transform, opt: ReadOptions): Promise<SlideItem | null> {
  const { ctx, rels } = opt;
  const ph = placeholderOf(el);
  if (ph && opt.decorationOnly) return null;
  if (ph && ["dt", "ftr", "sldNum", "hdr"].includes(ph.type)) {
    // Date, footer and slide number only show when the slide has text for them.
    const hasText = all(el, "t").some((t) => (t.textContent ?? "").trim() !== "");
    if (!hasText) return null;
  }

  const layoutEl = ph ? findPlaceholder(ctx.layoutPh, ph, true) : null;
  const masterEl = ph ? findPlaceholder(ctx.masterPh, ph, false) : null;
  const spPr = kid(el, "spPr");

  const box =
    readXfrm(kid(spPr, "xfrm")) ??
    readXfrm(path(layoutEl, "spPr", "xfrm")) ??
    readXfrm(path(masterEl, "spPr", "xfrm"));
  if (!box) return null;
  const placed = transform(box);

  if (el.localName === "pic") {
    return { kind: "image", ...placed, src: await readFillImage(kid(el, "blipFill"), rels, ctx) };
  }

  const styleEl = kid(el, "style");
  const fillSources = [spPr, path(layoutEl, "spPr"), path(masterEl, "spPr")];
  let fill: string | undefined;
  let image: string | null = null;
  for (const src of fillSources) {
    if (!src) continue;
    if (kid(src, "noFill")) break;
    const solid = kid(src, "solidFill");
    if (solid) {
      fill = readColor(solid, ctx.theme);
      break;
    }
    const grad = kid(src, "gradFill");
    if (grad) {
      fill = readColor(all(grad, "gs")[0] ?? null, ctx.theme);
      break;
    }
    const blip = kid(src, "blipFill");
    if (blip) {
      image = await readFillImage(blip, rels, ctx);
      break;
    }
  }
  const fillRef = kid(styleEl, "fillRef");
  if (!fill && !image && !kid(spPr, "noFill") && fillRef && (numAttr(fillRef, "idx") ?? 0) > 0) {
    fill = readColor(fillRef, ctx.theme);
  }

  const ln = kid(spPr, "ln");
  let line: string | undefined;
  if (ln && !kid(ln, "noFill")) line = readColor(kid(ln, "solidFill"), ctx.theme);
  const lnRef = kid(styleEl, "lnRef");
  if (!line && !(ln && kid(ln, "noFill")) && lnRef && (numAttr(lnRef, "idx") ?? 0) > 0) {
    line = readColor(lnRef, ctx.theme);
  }
  const lineWidthPt = line ? (numAttr(ln, "w") ?? 9525) / EMU_PER_PT : undefined;

  const prst = attr(kid(spPr, "prstGeom"), "prst");
  const geometry = prst === "ellipse" ? "ellipse" : prst === "roundRect" ? "round" : "rect";

  const style: ShapeStyle = {
    lists: [
      path(layoutEl, "txBody", "lstStyle"),
      path(masterEl, "txBody", "lstStyle"),
      ph ? textStyleFor(ph.type, ctx) : el.localName === "sp" && kid(el, "txBody") ? path(ctx.masterStyles, "otherStyle") : null,
    ],
    bodyPrs: [path(el, "txBody", "bodyPr"), path(layoutEl, "txBody", "bodyPr"), path(masterEl, "txBody", "bodyPr")],
    fontRef: readColor(kid(styleEl, "fontRef"), ctx.theme),
    // Last resort: the theme text color.
    fontColor: ctx.theme.tx1 ? `#${ctx.theme.tx1}` : undefined,
  };

  const paragraphs = readParagraphs(kid(el, "txBody"), style, ctx);
  const anchorAttr = firstDefined(style.bodyPrs.map((b) => attr(b, "anchor") ?? undefined));
  const insets = { ...DEFAULT_INSETS };
  for (const side of ["l", "t", "r", "b"] as const) {
    const v = firstDefined(style.bodyPrs.map((b) => numAttr(b, `${side}Ins`) ?? undefined));
    if (v !== undefined) insets[side] = v;
  }
  const autofit = path(el, "txBody", "bodyPr", "normAutofit");
  const fontScale = (numAttr(autofit, "fontScale") ?? 100000) / 100000;

  const hasText = paragraphs.some((p) => p.runs.some((r) => r.text.trim() !== ""));
  if (!hasText && !fill && !image && !line) return null;

  return {
    kind: "shape",
    ...placed,
    ...(fill ? { fill } : {}),
    ...(image ? { image } : {}),
    ...(line ? { line, lineWidthPt } : {}),
    geometry,
    paragraphs: hasText ? paragraphs : [],
    anchor: anchorAttr === "ctr" ? "middle" : anchorAttr === "b" ? "bottom" : "top",
    insets,
    fontScale,
  };
}

async function readFrame(el: Element, transform: Transform, opt: ReadOptions): Promise<SlideItem | null> {
  if (opt.decorationOnly && placeholderOf(el)) return null;
  const box = readXfrm(kid(el, "xfrm"));
  if (!box) return null;
  const placed = transform(box);
  const data = path(el, "graphic", "graphicData");
  const tbl = kid(data, "tbl");
  if (tbl) {
    const style: ShapeStyle = { lists: [path(opt.ctx.masterStyles, "otherStyle")], bodyPrs: [] };
    const rows = kids(tbl, "tr").map((tr) =>
      kids(tr, "tc")
        .filter((tc) => attr(tc, "hMerge") !== "1" && attr(tc, "vMerge") !== "1")
        .map((tc) => readParagraphs(kid(tc, "txBody"), style, opt.ctx)),
    );
    return { kind: "table", ...placed, rows };
  }
  const uri = attr(data, "uri") || "";
  const label = uri.includes("chart") ? "chart" : uri.includes("diagram") ? "diagram" : "object";
  return { kind: "other", ...placed, label };
}

async function readTree(parent: Element | null, transform: Transform, opt: ReadOptions): Promise<SlideItem[]> {
  const items: SlideItem[] = [];
  for (const el of Array.from(parent?.children ?? [])) {
    switch (el.localName) {
      case "sp":
      case "pic":
      case "cxnSp": {
        const item = await readShape(el, transform, opt);
        if (item) items.push(item);
        break;
      }
      case "grpSp":
        items.push(...(await readTree(el, groupTransform(kid(el, "grpSpPr"), transform), opt)));
        break;
      case "graphicFrame": {
        const item = await readFrame(el, transform, opt);
        if (item) items.push(item);
        break;
      }
      case "AlternateContent": {
        const fallback = kid(el, "Fallback") ?? kid(el, "Choice");
        items.push(...(await readTree(fallback, transform, opt)));
        break;
      }
    }
  }
  return items;
}

async function readBackground(
  doc: Document | null,
  rels: Map<string, Relationship>,
  ctx: Context,
): Promise<Slide["background"] | null> {
  const bg = path(doc, "cSld", "bg");
  if (!bg) return null;
  const bgPr = kid(bg, "bgPr");
  if (bgPr) {
    const solid = kid(bgPr, "solidFill");
    if (solid) return { color: readColor(solid, ctx.theme) };
    const grad = kid(bgPr, "gradFill");
    if (grad) return { color: readColor(all(grad, "gs")[0] ?? null, ctx.theme) };
    const blip = kid(bgPr, "blipFill");
    if (blip) return { image: await readFillImage(blip, rels, ctx) };
  }
  const ref = kid(bg, "bgRef");
  if (ref) return { color: readColor(ref, ctx.theme) };
  return null;
}

function relOfType(rels: Map<string, Relationship>, suffix: string): Relationship | undefined {
  for (const rel of rels.values()) if (rel.type.endsWith(suffix) && !rel.external) return rel;
  return undefined;
}

async function readNotes(zip: JSZip, rels: Map<string, Relationship>): Promise<string> {
  const rel = relOfType(rels, "/notesSlide");
  if (!rel) return "";
  const doc = await readXml(zip, rel.target);
  if (!doc) return "";
  const body = collectPlaceholders(doc).find((p) => p.type === "body");
  if (!body) return "";
  return kids(kid(body.el, "txBody"), "p")
    .map((p) => all(p, "t").map((t) => t.textContent ?? "").join(""))
    .join("\n")
    .trim();
}

type MasterData = {
  doc: Document | null;
  rels: Map<string, Relationship>;
  theme: Theme;
  placeholders: Placeholder[];
};

export async function readPresentation(data: ArrayBuffer | Uint8Array): Promise<Presentation> {
  const zip = await openZip(data);
  const presPath = "ppt/presentation.xml";
  const pres = await readXml(zip, presPath);
  if (!pres) throw new Error("not-a-presentation");

  const size = path(pres, "sldSz");
  const width = numAttr(size, "cx") ?? 12192000;
  const height = numAttr(size, "cy") ?? 6858000;
  const presRels = await readRels(zip, presPath);
  const urls: string[] = [];
  const masters = new Map<string, MasterData>();

  const slideIds = kids(path(pres, "sldIdLst"), "sldId").slice(0, MAX_SLIDES);
  const slides: Slide[] = [];

  for (const [i, sldId] of slideIds.entries()) {
    const slidePath = relTarget(presRels, relAttr(sldId, "id"));
    if (!slidePath) continue;
    const slideDoc = await readXml(zip, slidePath);
    if (!slideDoc) continue;
    const slideRels = await readRels(zip, slidePath);

    const layoutPath = relOfType(slideRels, "/slideLayout")?.target;
    const layoutDoc = layoutPath ? await readXml(zip, layoutPath) : null;
    const layoutRels = layoutPath ? await readRels(zip, layoutPath) : new Map<string, Relationship>();

    const masterPath = relOfType(layoutRels, "/slideMaster")?.target ?? "";
    let master = masters.get(masterPath);
    if (!master) {
      const doc = masterPath ? await readXml(zip, masterPath) : null;
      const rels = masterPath ? await readRels(zip, masterPath) : new Map<string, Relationship>();
      const theme = await readTheme(zip, relOfType(rels, "/theme")?.target, doc);
      master = { doc, rels, theme, placeholders: collectPlaceholders(doc) };
      masters.set(masterPath, master);
    }

    const ctx: Context = {
      zip,
      theme: master.theme,
      urls,
      layoutPh: collectPlaceholders(layoutDoc),
      masterPh: master.placeholders,
      masterStyles: path(master.doc, "txStyles"),
    };

    const items: SlideItem[] = [];
    const showMaster =
      attr(slideDoc.documentElement, "showMasterSp") !== "0" &&
      attr(layoutDoc?.documentElement, "showMasterSp") !== "0";
    if (showMaster && master.doc) {
      items.push(
        ...(await readTree(path(master.doc, "cSld", "spTree"), identity, {
          rels: master.rels,
          ctx,
          decorationOnly: true,
        })),
      );
    }
    if (layoutDoc) {
      items.push(
        ...(await readTree(path(layoutDoc, "cSld", "spTree"), identity, {
          rels: layoutRels,
          ctx,
          decorationOnly: true,
        })),
      );
    }
    items.push(
      ...(await readTree(path(slideDoc, "cSld", "spTree"), identity, {
        rels: slideRels,
        ctx,
        decorationOnly: false,
      })),
    );

    const background =
      (await readBackground(slideDoc, slideRels, ctx)) ??
      (await readBackground(layoutDoc, layoutRels, ctx)) ??
      (await readBackground(master.doc, master.rels, ctx)) ?? { color: "#ffffff" };

    slides.push({
      number: i + 1,
      hidden: attr(slideDoc.documentElement, "show") === "0",
      background,
      items,
      notes: await readNotes(zip, slideRels),
    });
  }

  return { width, height, slides, urls };
}

export function freePresentation(p: Presentation | null | undefined) {
  for (const url of p?.urls ?? []) URL.revokeObjectURL(url);
}
