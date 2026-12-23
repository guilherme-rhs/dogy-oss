export interface TextPart {
  kind: "text" | "mention" | "link";
  text: string;
}

const LETTER = /[\p{L}\p{N}_]/u;

/** One character in, one character out, so that the positions stay the same. */
const plain = (text: string) =>
  [...text]
    .map((letter) => {
      const base = letter.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
      return base.length === letter.length ? base : letter;
    })
    .join("");

/** The full names, and the first names that only one has. Same rule as the server. */
function callableNames(names: string[]) {
  const all = names.map((name) => plain(name.trim())).filter(Boolean);
  const firsts = all.map((name) => name.split(/\s+/)[0]);
  const unique = firsts.filter(
    (first) => firsts.filter((one) => one === first).length === 1,
  );
  return [...new Set([...all, ...unique])].sort((a, b) => b.length - a.length);
}

const LINK = /https?:\/\/[^\s<>"']+/g;

function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  let from = 0;
  for (const match of text.matchAll(LINK)) {
    // "Veja https://dogy.test." ends at the address, not at the full stop.
    const url = match[0].replace(/[.,;:!?)\]]+$/, "");
    if (match.index > from) {
      parts.push({ kind: "text", text: text.slice(from, match.index) });
    }
    parts.push({ kind: "link", text: url });
    from = match.index + url.length;
  }
  if (from < text.length) parts.push({ kind: "text", text: text.slice(from) });
  return parts;
}

/** Plain text with the calls and the web addresses marked. */
export function splitMessage(text: string, names: string[]): TextPart[] {
  const callable = callableNames(names);
  const body = plain(text);
  const parts: TextPart[] = [];
  let from = 0;
  for (let at = body.indexOf("@"); at !== -1; at = body.indexOf("@", at + 1)) {
    if (at > 0 && LETTER.test(body[at - 1])) continue;
    const name = callable.find(
      (one) =>
        body.startsWith(one, at + 1) &&
        !LETTER.test(body[at + 1 + one.length] ?? ""),
    );
    if (!name) continue;
    const end = at + 1 + name.length;
    parts.push(...splitLinks(text.slice(from, at)));
    parts.push({ kind: "mention", text: text.slice(at, end) });
    from = end;
  }
  return [...parts, ...splitLinks(text.slice(from))];
}

/** The "@ass" that the person is typing right before the cursor. */
export function mentionAt(text: string, cursor: number) {
  const before = text.slice(0, cursor);
  const at = before.lastIndexOf("@");
  if (at === -1 || (at > 0 && LETTER.test(before[at - 1]))) return null;
  const query = before.slice(at + 1);
  if (query.length > 40 || query.includes("\n")) return null;
  return { at, query };
}

/** Who fits what was typed. A finished name with text after it fits nobody. */
export function matchNames<T extends { name: string }>(
  all: T[],
  query: string,
) {
  const wanted = plain(query);
  return all.filter(({ name }) => {
    const one = plain(name);
    return (
      one.startsWith(wanted) ||
      (wanted.length > 0 &&
        one.split(/\s+/).some((word) => word.startsWith(wanted)))
    );
  });
}
