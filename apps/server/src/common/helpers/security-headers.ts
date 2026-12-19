export type SecurityHeader = { name: string; value: string };

export function resolveFrameHeader(
  iframeEmbedAllowed: boolean,
  allowedOrigins: string[],
): SecurityHeader | null {
  if (!iframeEmbedAllowed) {
    return { name: 'X-Frame-Options', value: 'SAMEORIGIN' };
  }

  if (allowedOrigins.length === 0) {
    return null;
  }

  return {
    name: 'Content-Security-Policy',
    value: `frame-ancestors 'self' ${allowedOrigins.join(' ')}`,
  };
}

/**
 * What a page may load from other sites. People add images and embeds of any
 * HTTPS site on the screen, so this stops only the other kinds of address.
 * Content from an AI program is cleaned before it is saved.
 */
export function resolveContentPolicy(drawioUrl?: string): string {
  const drawio = URL.canParse(drawioUrl) ? ` ${new URL(drawioUrl).origin}` : '';
  return [
    "img-src 'self' data: blob: https:",
    "media-src 'self' data: blob: https:",
    `frame-src 'self' https:${drawio}`,
    "object-src 'none'",
    "base-uri 'self'",
  ].join('; ');
}

/** One header with both policies: a second one would replace the first. */
export function withContentPolicy(
  headers: SecurityHeader[],
  policy: string,
): SecurityHeader[] {
  const name = 'Content-Security-Policy';
  const own = headers.find((header) => header.name === name);
  return [
    ...headers.filter((header) => header !== own),
    { name, value: own ? `${policy}; ${own.value}` : policy },
  ];
}

// Deny OAuth consent in iframe
export const OAUTH_CONSENT_PATH = '/oauth/consent';

export function resolveFrameHeadersForPath(
  path: string,
  configuredHeader: SecurityHeader | null,
): SecurityHeader[] {
  if (path === OAUTH_CONSENT_PATH || path.startsWith(`${OAUTH_CONSENT_PATH}/`)) {
    return [
      { name: 'X-Frame-Options', value: 'DENY' },
      { name: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    ];
  }
  return configuredHeader ? [configuredHeader] : [];
}
