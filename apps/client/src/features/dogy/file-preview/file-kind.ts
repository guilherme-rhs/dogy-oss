// Dogy: decide how the side panel shows an attached file.

export type FileKind =
  | "pdf"
  | "docx"
  | "pptx"
  | "xlsx"
  | "csv"
  | "image"
  | "text"
  | "audio"
  | "video"
  | "legacy-office"
  | "other";

const BY_EXTENSION: Record<string, FileKind> = {
  pdf: "pdf",
  docx: "docx",
  docm: "docx",
  pptx: "pptx",
  pptm: "pptx",
  ppsx: "pptx",
  xlsx: "xlsx",
  xlsm: "xlsx",
  csv: "csv",
  tsv: "csv",
  png: "image",
  jpg: "image",
  jpeg: "image",
  gif: "image",
  webp: "image",
  bmp: "image",
  svg: "image",
  avif: "image",
  txt: "text",
  md: "text",
  markdown: "text",
  json: "text",
  log: "text",
  xml: "text",
  yaml: "text",
  yml: "text",
  mp3: "audio",
  wav: "audio",
  ogg: "audio",
  m4a: "audio",
  webm: "video",
  mp4: "video",
  mov: "video",
  doc: "legacy-office",
  ppt: "legacy-office",
  pps: "legacy-office",
  xls: "legacy-office",
  odt: "legacy-office",
  odp: "legacy-office",
  ods: "legacy-office",
  rtf: "legacy-office",
};

const BY_MIME: Record<string, FileKind> = {
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation":
    "pptx",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "application/msword": "legacy-office",
  "application/vnd.ms-powerpoint": "legacy-office",
  "application/vnd.ms-excel": "legacy-office",
};

export function fileExtension(name?: string | null): string {
  if (!name) return "";
  const clean = name.split(/[?#]/)[0];
  const dot = clean.lastIndexOf(".");
  if (dot < 0 || dot === clean.length - 1) return "";
  return clean.slice(dot + 1).toLowerCase();
}

export function getFileKind(name?: string | null, mime?: string | null): FileKind {
  const ext = fileExtension(name);
  if (ext && BY_EXTENSION[ext]) return BY_EXTENSION[ext];

  const type = (mime || "").toLowerCase().split(";")[0].trim();
  if (BY_MIME[type]) return BY_MIME[type];
  if (type.startsWith("image/")) return "image";
  if (type.startsWith("audio/")) return "audio";
  if (type.startsWith("video/")) return "video";
  if (type.startsWith("text/")) return "text";
  return "other";
}

// Kinds the browser cannot show by itself: the file is read here, in memory.
export const READ_IN_BROWSER: FileKind[] = ["docx", "pptx", "xlsx", "csv", "text"];

export const MAX_PREVIEW_BYTES = 40 * 1024 * 1024;
export const MAX_TEXT_BYTES = 2 * 1024 * 1024;

export function canPreview(kind: FileKind): boolean {
  return kind !== "other" && kind !== "legacy-office";
}
