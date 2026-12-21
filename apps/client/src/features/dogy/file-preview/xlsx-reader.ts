import JSZip from "jszip";
import { all, attr, kid, kids, numAttr, openZip, path, readRels, readXml, relAttr } from "./ooxml";

// Dogy: reads the values of an .xlsx file to show it as a table (no formulas run, no styles).

export type SheetCell = { text: string; colSpan?: number; rowSpan?: number; hidden?: boolean; numeric?: boolean };

export type Sheet = {
  name: string;
  rows: SheetCell[][];
  columnCount: number;
  totalRows: number;
  totalColumns: number;
  truncated: boolean;
};

export type Workbook = { sheets: Sheet[] };

export const MAX_SHEET_ROWS = 1000;
export const MAX_SHEET_COLUMNS = 60;

export function columnIndex(letters: string): number {
  let n = 0;
  for (const ch of letters.toUpperCase()) {
    const code = ch.charCodeAt(0);
    if (code < 65 || code > 90) break;
    n = n * 26 + (code - 64);
  }
  return n - 1;
}

export function columnName(index: number): string {
  let n = index + 1;
  let out = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    out = String.fromCharCode(65 + rem) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

export function parseRef(ref: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]+)\$?(\d+)$/.exec(ref.trim());
  if (!m) return null;
  return { col: columnIndex(m[1]), row: Number(m[2]) - 1 };
}

const BUILTIN_DATE_FORMATS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 45, 46, 47]);
const BUILTIN_PERCENT_FORMATS = new Set([9, 10]);

type NumberStyle = "date" | "time" | "datetime" | "percent" | "general";

export function styleOfFormat(id: number, code?: string): NumberStyle {
  if (BUILTIN_PERCENT_FORMATS.has(id)) return "percent";
  if (BUILTIN_DATE_FORMATS.has(id)) {
    if (id >= 18 && id <= 21) return "time";
    if (id === 45 || id === 46 || id === 47) return "time";
    if (id === 22) return "datetime";
    return "date";
  }
  if (!code) return "general";
  // Drop quoted text, escapes and [colors] before looking for date letters.
  const bare = code.replace(/"[^"]*"/g, "").replace(/\\./g, "").replace(/\[[^\]]*\]/g, "");
  if (bare.includes("%")) return "percent";
  const hasDate = /[dy]/i.test(bare) || /m{3,}/i.test(bare);
  const hasTime = /[hs]/i.test(bare);
  if (hasDate && hasTime) return "datetime";
  if (hasDate) return "date";
  if (hasTime) return "time";
  if (/^[^0#?]*m+[^0#?]*$/i.test(bare)) return "date";
  return "general";
}

function pad(n: number) {
  return String(n).padStart(2, "0");
}

// Excel counts days from 1899-12-30 (with its 1900 leap-year quirk built in).
export function formatSerialDate(serial: number, style: NumberStyle): string {
  const ms = Math.round((serial - 25569) * 86400 * 1000);
  const d = new Date(ms);
  if (Number.isNaN(d.getTime())) return String(serial);
  const date = `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()}`;
  const time = `${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  if (style === "time") return time;
  if (style === "datetime") return `${date} ${time}`;
  return date;
}

export function formatNumber(raw: string, style: NumberStyle, decimal = "."): string {
  const n = Number(raw);
  if (!Number.isFinite(n)) return raw;
  if (style === "date" || style === "time" || style === "datetime") return formatSerialDate(n, style);
  const text =
    style === "percent"
      ? `${Number((n * 100).toPrecision(12))}%`
      : String(Number(n.toPrecision(15)));
  return decimal === "." ? text : text.replace(".", decimal);
}

function textOf(el: Element | null): string {
  if (!el) return "";
  // Rich text: every <t> except the phonetic hints inside <rPh>.
  const own = kid(el, "t");
  const runs = kids(el, "r");
  if (!runs.length) return own?.textContent ?? "";
  return (own?.textContent ?? "") + runs.map((r) => kid(r, "t")?.textContent ?? "").join("");
}

async function readSharedStrings(zip: JSZip, p: string | undefined): Promise<string[]> {
  if (!p) return [];
  const doc = await readXml(zip, p);
  if (!doc) return [];
  return kids(doc, "si").map(textOf);
}

async function readNumberStyles(zip: JSZip, p: string | undefined): Promise<NumberStyle[]> {
  if (!p) return [];
  const doc = await readXml(zip, p);
  if (!doc) return [];
  const codes = new Map<number, string>();
  for (const f of all(path(doc, "numFmts"), "numFmt")) {
    const id = numAttr(f, "numFmtId");
    if (id !== null) codes.set(id, attr(f, "formatCode") || "");
  }
  return kids(path(doc, "cellXfs"), "xf").map((xf) => {
    const id = numAttr(xf, "numFmtId") ?? 0;
    return styleOfFormat(id, codes.get(id));
  });
}

function readSheet(
  doc: Document,
  name: string,
  shared: string[],
  styles: NumberStyle[],
  decimal: string,
): Sheet {
  const grid = new Map<number, Map<number, SheetCell>>();
  let maxRow = -1;
  let maxCol = -1;

  const rows = kids(path(doc, "sheetData"), "row");
  let nextRow = 0;
  for (const row of rows) {
    const r = (numAttr(row, "r") ?? nextRow + 1) - 1;
    nextRow = r + 1;
    let nextCol = 0;
    for (const c of kids(row, "c")) {
      const ref = attr(c, "r");
      const pos = ref ? parseRef(ref) : null;
      const col = pos ? pos.col : nextCol;
      nextCol = col + 1;
      const type = attr(c, "t") || "n";
      const v = kid(c, "v")?.textContent ?? "";
      let text = "";
      let numeric = false;
      if (type === "s") text = shared[Number(v)] ?? "";
      else if (type === "inlineStr") text = textOf(kid(c, "is"));
      else if (type === "str" || type === "e") text = v;
      else if (type === "b") text = v === "1" ? "TRUE" : v === "0" ? "FALSE" : v;
      else if (v !== "") {
        const s = numAttr(c, "s");
        const style = s !== null ? styles[s] ?? "general" : "general";
        text = formatNumber(v, style, decimal);
        numeric = style === "general" || style === "percent";
      }
      // Some programs save a formula without its result; show the formula itself.
      const formula = kid(c, "f")?.textContent;
      if (text === "" && v === "" && formula) text = `=${formula}`;
      if (text === "") continue;
      if (!grid.has(r)) grid.set(r, new Map());
      grid.get(r)!.set(col, numeric ? { text, numeric } : { text });
      if (r > maxRow) maxRow = r;
      if (col > maxCol) maxCol = col;
    }
  }

  const merges: { r: number; c: number; r2: number; c2: number }[] = [];
  for (const m of all(path(doc, "mergeCells"), "mergeCell")) {
    const [a, b] = (attr(m, "ref") || "").split(":");
    const start = a ? parseRef(a) : null;
    const end = b ? parseRef(b) : null;
    if (!start || !end) continue;
    merges.push({ r: start.row, c: start.col, r2: end.row, c2: end.col });
    maxRow = Math.max(maxRow, end.row);
    maxCol = Math.max(maxCol, end.col);
  }

  const totalRows = maxRow + 1;
  const totalColumns = maxCol + 1;
  const rowCount = Math.min(totalRows, MAX_SHEET_ROWS);
  const columnCount = Math.min(totalColumns, MAX_SHEET_COLUMNS);

  const out: SheetCell[][] = [];
  for (let r = 0; r < rowCount; r++) {
    const line: SheetCell[] = [];
    const src = grid.get(r);
    for (let c = 0; c < columnCount; c++) line.push(src?.get(c) ?? { text: "" });
    out.push(line);
  }

  for (const m of merges) {
    if (m.r >= rowCount || m.c >= columnCount) continue;
    const r2 = Math.min(m.r2, rowCount - 1);
    const c2 = Math.min(m.c2, columnCount - 1);
    const head = out[m.r][m.c];
    if (r2 > m.r) head.rowSpan = r2 - m.r + 1;
    if (c2 > m.c) head.colSpan = c2 - m.c + 1;
    for (let r = m.r; r <= r2; r++) {
      for (let c = m.c; c <= c2; c++) {
        if (r !== m.r || c !== m.c) out[r][c].hidden = true;
      }
    }
  }

  return {
    name,
    rows: out,
    columnCount,
    totalRows,
    totalColumns,
    truncated: totalRows > rowCount || totalColumns > columnCount,
  };
}

export async function readWorkbook(
  data: ArrayBuffer | Uint8Array,
  options: { decimal?: string } = {},
): Promise<Workbook> {
  const decimal = options.decimal ?? ".";
  const zip = await openZip(data);
  const workbookPath = "xl/workbook.xml";
  const workbook = await readXml(zip, workbookPath);
  if (!workbook) throw new Error("not-a-workbook");

  const rels = await readRels(zip, workbookPath);
  let sharedPath: string | undefined;
  let stylesPath: string | undefined;
  for (const rel of rels.values()) {
    if (rel.type.endsWith("/sharedStrings")) sharedPath = rel.target;
    if (rel.type.endsWith("/styles")) stylesPath = rel.target;
  }
  const [shared, styles] = await Promise.all([
    readSharedStrings(zip, sharedPath ?? "xl/sharedStrings.xml"),
    readNumberStyles(zip, stylesPath ?? "xl/styles.xml"),
  ]);

  const sheets: Sheet[] = [];
  for (const s of kids(path(workbook, "sheets"), "sheet")) {
    if (attr(s, "state") === "hidden" || attr(s, "state") === "veryHidden") continue;
    const rel = rels.get(relAttr(s, "id") || "");
    if (!rel || rel.external || !rel.type.endsWith("/worksheet")) continue;
    const doc = await readXml(zip, rel.target);
    if (!doc) continue;
    sheets.push(readSheet(doc, attr(s, "name") || `Sheet ${sheets.length + 1}`, shared, styles, decimal));
  }
  return { sheets };
}
