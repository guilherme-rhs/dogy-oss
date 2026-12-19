import type { JSONContent } from '@tiptap/core';

type Attrs = Record<string, any>;

/** Attributes with an address that some block opens by itself. */
const ADDRESS = /^(src|url|webUrl|image|icon|iconUrl|thumbnail|poster)$/;
const COLOR =
  /^(#[\da-f]{3,8}|[a-z]+|(rgb|hsl)a?\([\d\s.,%/]+\)|var\(--[\w-]+\))$/i;
const WIDTH = /^[\d.]+(px|%|r?em|fr)?$/;
const INLINE = ['linkMention', 'integrationMention'];
const DRAWINGS = ['image', 'drawio', 'excalidraw'];

const OWN = 'https://dogy.invalid';

/**
 * Reads an address as a browser does, which also knows `//host` and `/\host`.
 * One that starts with neither a slash nor a whole origin is refused: what
 * `https:host` or `files/a` opens depends on the page that shows it.
 */
function parseAddress(address: string, appUrl: string): URL | null {
  try {
    const url = address.startsWith('/')
      ? new URL(address, OWN)
      : new URL(address);
    const path = url.pathname + url.search + url.hash;
    return url.origin === new URL(appUrl).origin ? new URL(OWN + path) : url;
  } catch {
    return null;
  }
}

/** Every address in the attributes, also inside lists of files. */
function addressesOf(attrs: unknown): [name: string, address: string][] {
  if (!attrs || typeof attrs !== 'object') return [];
  return Object.entries(attrs).flatMap(([name, value]) =>
    typeof value === 'string'
      ? ADDRESS.test(name) && value
        ? [[name, value] as [string, string]]
        : []
      : addressesOf(value),
  );
}

/** The address to save, when it opens only Dogy itself. */
function ownAddress(
  type: string,
  name: string,
  address: string,
  appUrl: string,
): string | null {
  if (DRAWINGS.includes(type) && /^data:image\//i.test(address)) return address;
  const url = parseAddress(address, appUrl);
  const isOwn =
    url?.origin === OWN &&
    (name === 'src'
      ? /^\/(api\/)?files\//.test(url.pathname)
      : !url.pathname.startsWith('//'));
  return isOwn ? url.pathname + url.search + url.hash : null;
}

/** The same attributes, with each address that `change` returns. */
function mapAddresses<T>(
  attrs: T,
  change: (name: string, address: string) => string,
): T {
  if (!attrs || typeof attrs !== 'object') return attrs;
  if (Array.isArray(attrs)) {
    return attrs.map((value) => mapAddresses(value, change)) as T;
  }
  return Object.fromEntries(
    Object.entries(attrs).map(([name, value]) => [
      name,
      typeof value === 'string'
        ? ADDRESS.test(name) && value
          ? change(name, value)
          : value
        : mapAddresses(value, change),
    ]),
  ) as T;
}

const signature = ({ type, attrs }: JSONContent) =>
  JSON.stringify([type, addressesOf(attrs)]);

const mentionKey = ({ attrs }: JSONContent) =>
  JSON.stringify([attrs?.id, attrs?.entityId]);

function walk(node: JSONContent, visit: (node: JSONContent) => void) {
  visit(node);
  node.content?.forEach((child) => walk(child, visit));
}

/** The same address as a link that opens only when a person clicks it. */
function asLink({ type, attrs }: JSONContent, appUrl: string): JSONContent {
  const addresses = addressesOf(attrs);
  const [, address] =
    addresses.find(([name]) => /^(src|url|webUrl)$/.test(name)) ?? addresses[0];
  const url = parseAddress(address, appUrl);
  const href = /^https?:$/.test(url?.protocol) && url.origin !== OWN && url.href;
  const text =
    [attrs.alt, attrs.title, attrs.name].find(
      (label) => typeof label === 'string' && label.trim(),
    ) ||
    href ||
    'Conteúdo externo removido';
  const content: JSONContent = {
    type: 'text',
    text,
    ...(href && { marks: [{ type: 'link', attrs: { href } }] }),
  };
  return INLINE.includes(type)
    ? content
    : { type: 'paragraph', content: [content] };
}

/** A colour or width goes into a style, where other text could load an image. */
function cleanStyle(attrs: Attrs | undefined): Attrs | undefined {
  if (!attrs) return attrs;
  return Object.fromEntries(
    Object.entries(attrs).map(([name, value]) => {
      const allowed = /color$/i.test(name)
        ? COLOR
        : /width$/i.test(name)
          ? WIDTH
          : null;
      return [
        name,
        allowed && typeof value === 'string' && !allowed.test(value)
          ? null
          : value,
      ];
    }),
  );
}

/**
 * Cleans a document that came from an AI program. Images, frames and cards of
 * other sites become links: opening the page must not call another server,
 * because the address can carry text that the program read here. What `current`
 * already has stays, since a person may have put it there.
 */
export function withoutExternalContent(
  doc: JSONContent,
  options: { appUrl: string; userId: string; current?: JSONContent },
): JSONContent {
  const { appUrl, userId, current } = options;
  const known = new Set<string>();
  const authors = new Map<string, string>();
  if (current) {
    walk(current, (node) => {
      if (node.type === 'mention') {
        authors.set(mentionKey(node), node.attrs?.creatorId);
      } else if (addressesOf(node.attrs).length > 0) {
        known.add(signature(node));
      }
    });
  }

  const clean = (node: JSONContent): JSONContent => {
    if (node.type === 'mention') {
      // The notification names this person as the author.
      const creatorId = authors.get(mentionKey(node)) ?? userId;
      return { ...node, attrs: { ...node.attrs, creatorId } };
    }
    const own = (name: string, address: string) =>
      ownAddress(node.type, name, address, appUrl);
    const isKnown = known.has(signature(node));
    const isExternal = addressesOf(node.attrs).some(
      ([name, address]) => own(name, address) === null,
    );
    if (isExternal && !isKnown) return asLink(node, appUrl);
    return {
      ...node,
      ...(node.attrs && {
        attrs: cleanStyle(isKnown ? node.attrs : mapAddresses(node.attrs, own)),
      }),
      ...(node.marks && {
        marks: node.marks.map((mark) => ({
          ...mark,
          ...(mark.attrs && { attrs: cleanStyle(mark.attrs) }),
        })),
      }),
      ...(node.content && { content: node.content.map(clean) }),
    };
  };
  return clean(doc);
}
