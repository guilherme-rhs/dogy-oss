// Dogy: turns file bytes into text. Files saved by older Windows programs (common in
// Brazilian CSVs) are not UTF-8, so when UTF-8 fails we read them as Windows-1252.

export function decodeText(data: ArrayBuffer | Uint8Array): string {
  const bytes = data instanceof Uint8Array ? data : new Uint8Array(data);
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

// CSV files from Excel in Brazil use ";" because "," is the decimal mark.
export function guessDelimiter(text: string, fileName?: string): string {
  if (fileName?.toLowerCase().endsWith(".tsv")) return "\t";
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const count = (ch: string) => firstLine.split(ch).length - 1;
  const options = [",", ";", "\t", "|"];
  let best = ",";
  for (const ch of options) if (count(ch) > count(best)) best = ch;
  return best;
}
