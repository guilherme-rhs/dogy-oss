import { removeAccent } from '../../../common/helpers';

export interface Named {
  id: string;
  name: string;
}

const plain = (text: string) => removeAccent(text).toLowerCase();
const LETTER = /[\p{L}\p{N}_]/u;

/**
 * Who a text calls with "@name". Accents and capitals do not matter, and the
 * longest name wins: "@Ana Lima" does not call "Ana". A first name is enough
 * when only one has it.
 */
export function findMentions<T extends Named>(text: string, all: T[]): T[] {
  const body = plain(text);
  if (!body.includes('@')) return [];

  const names = new Map<string, T[]>();
  const add = (name: string, one: T) =>
    names.set(name, [...(names.get(name) ?? []), one]);
  for (const one of all) add(plain(one.name.trim()), one);
  const firsts = new Map<string, T[]>();
  for (const one of all) {
    const first = plain(one.name.trim()).split(/\s+/)[0];
    firsts.set(first, [...(firsts.get(first) ?? []), one]);
  }
  for (const [first, ones] of firsts) {
    if (ones.length === 1 && !names.has(first)) add(first, ones[0]);
  }
  const longestFirst = [...names.keys()]
    .filter(Boolean)
    .sort((a, b) => b.length - a.length);

  const found = new Set<T>();
  for (let at = body.indexOf('@'); at !== -1; at = body.indexOf('@', at + 1)) {
    // "ana@loja" is an address, not a call.
    if (at > 0 && LETTER.test(body[at - 1])) continue;
    const name = longestFirst.find(
      (one) =>
        body.startsWith(one, at + 1) &&
        !LETTER.test(body[at + 1 + one.length] ?? ''),
    );
    if (name) names.get(name).forEach((one) => found.add(one));
  }
  return [...found];
}
