import { createHmac, timingSafeEqual } from 'crypto';

/** A program that asked to connect. Nothing about it is saved here. */
export interface OauthClient {
  name: string;
  redirectUris: string[];
}

const MAX_URIS = 10;
const LOOPBACK = ['localhost', '127.0.0.1', '[::1]'];
/**
 * Whole addresses of programs that do not use a local page. Any extension of an
 * editor can receive the other addresses of the same scheme.
 */
const APP_ADDRESSES = ['cursor://anysphere.cursor-mcp/oauth/callback'];

function parse(uri: string): URL | null {
  try {
    return new URL(uri);
  } catch {
    return null;
  }
}

const isLoopback = (url: URL | null) =>
  url?.protocol === 'http:' && LOOPBACK.includes(url.hostname);

/**
 * Where a code may go: this computer, or a site that the administrator listed.
 * Anyone can register a program, so another site would be an open door.
 */
export function isAllowedRedirect(
  uri: unknown,
  allowed: string[] = [],
): uri is string {
  if (typeof uri !== 'string' || uri.length > 1_000) return false;
  const url = parse(uri);
  return (
    !!url &&
    !uri.includes('#') &&
    !url.username &&
    !url.password &&
    (isLoopback(url) ||
      APP_ADDRESSES.includes(uri) ||
      (url.protocol === 'https:' && allowed.includes(uri)))
  );
}

/** Equal, except that a program on this computer picks a free port each time. */
export function isSameRedirect(registered: string, asked: string): boolean {
  if (registered === asked) return true;
  const [a, b] = [parse(registered), parse(asked)];
  return (
    isLoopback(a) &&
    isLoopback(b) &&
    a.hostname === b.hostname &&
    a.pathname === b.pathname &&
    a.search === b.search
  );
}

/** Where the answer goes, in words for the person who approves. */
export function redirectPlace(uri: string) {
  const url = parse(uri);
  const isLocal = isLoopback(url);
  const isExternal = url.protocol === 'https:';
  return {
    isLocal,
    isExternal,
    place: isLocal
      ? url.hostname
      : isExternal
        ? url.href
        : url.protocol.replace(':', ''),
  };
}

const cleanName = (name: unknown) =>
  (typeof name === 'string' ? name : '')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);

const sign = (payload: string, key: Buffer) =>
  createHmac('sha256', key).update(`client:${payload}`).digest('base64url');

/**
 * Anyone can ask for a client id before signing in, so the id itself carries
 * what was asked, signed. Strangers cannot fill the database this way.
 */
export function issueClientId(
  input: { name: unknown; redirectUris: unknown },
  key: Buffer,
  allowed: string[] = [],
): { clientId: string; client: OauthClient } | null {
  const asked = input.redirectUris;
  if (!Array.isArray(asked) || asked.length > MAX_URIS) return null;
  // Some programs also register a site of theirs. That one stays out.
  const uris = asked.filter((uri) => isAllowedRedirect(uri, allowed));
  if (uris.length === 0) return null;
  const client = {
    name: cleanName(input.name) || 'Programa sem nome',
    redirectUris: uris,
  };
  const payload = Buffer.from(
    JSON.stringify([client.name, client.redirectUris]),
  ).toString('base64url');
  const clientId = `${payload}.${sign(payload, key)}`;
  return clientId.length > 4_000 ? null : { clientId, client };
}

export function readClientId(id: unknown, key: Buffer): OauthClient | null {
  if (typeof id !== 'string' || id.length > 4_000) return null;
  const [payload, signature, ...rest] = id.split('.');
  if (!payload || !signature || rest.length > 0) return null;
  const expected = Buffer.from(sign(payload, key));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  const [name, redirectUris] = JSON.parse(
    Buffer.from(payload, 'base64url').toString(),
  );
  return { name, redirectUris };
}
