import {
  resolveContentPolicy,
  resolveFrameHeader,
  resolveFrameHeadersForPath,
  SecurityHeader,
  withContentPolicy,
} from './security-headers';

describe('resolveFrameHeader', () => {
  it('denies framing with X-Frame-Options when embedding is off', () => {
    expect(resolveFrameHeader(false, [])).toEqual({
      name: 'X-Frame-Options',
      value: 'SAMEORIGIN',
    });
  });

  it('returns null when embedding is on but no origins are configured', () => {
    expect(resolveFrameHeader(true, [])).toBeNull();
  });

  it('emits a frame-ancestors CSP for the allowed origins', () => {
    expect(resolveFrameHeader(true, ['https://a.example', 'https://b.example']))
      .toEqual({
        name: 'Content-Security-Policy',
        value: "frame-ancestors 'self' https://a.example https://b.example",
      });
  });
});

describe('content policy', () => {
  it('allows own files and any HTTPS site, and no other address', () => {
    const policy = resolveContentPolicy();
    expect(policy).toContain("img-src 'self' data: blob: https:;");
    expect(policy).toContain("frame-src 'self' https:;");
    expect(policy).not.toMatch(/http:|\*/);
  });

  it('allows the configured drawio server', () => {
    expect(resolveContentPolicy('http://drawio.local:8080/x?y=1')).toContain(
      "frame-src 'self' https: http://drawio.local:8080;",
    );
  });

  it('joins the frame policy instead of replacing it', () => {
    const frame = { name: 'X-Frame-Options', value: 'DENY' };
    const ancestors = {
      name: 'Content-Security-Policy',
      value: "frame-ancestors 'none'",
    };
    expect(withContentPolicy([frame, ancestors], 'img-src https:')).toEqual([
      frame,
      { ...ancestors, value: "img-src https:; frame-ancestors 'none'" },
    ]);
    expect(withContentPolicy([], 'img-src https:')).toHaveLength(1);
  });
});

describe('resolveFrameHeadersForPath', () => {
  const configured: SecurityHeader = {
    name: 'Content-Security-Policy',
    value: "frame-ancestors 'self' https://a.example",
  };

  it.each(['/oauth/consent', '/oauth/consent/nested'])(
    'force-denies %s regardless of configured header',
    (path) => {
      expect(resolveFrameHeadersForPath(path, configured)).toEqual([
        { name: 'X-Frame-Options', value: 'DENY' },
        { name: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
      ]);
    },
  );

  it('force-denies consent even when the global header is absent', () => {
    expect(resolveFrameHeadersForPath('/oauth/consent', null)).toEqual([
      { name: 'X-Frame-Options', value: 'DENY' },
      { name: 'Content-Security-Policy', value: "frame-ancestors 'none'" },
    ]);
  });

  it('does not match an unrelated path that merely contains the prefix', () => {
    expect(
      resolveFrameHeadersForPath('/oauth/consenting-adults', configured),
    ).toEqual([configured]);
  });

  it('passes the configured header through for other paths', () => {
    expect(resolveFrameHeadersForPath('/home', configured)).toEqual([
      configured,
    ]);
  });

  it('returns nothing for other paths when no header is configured', () => {
    expect(resolveFrameHeadersForPath('/home', null)).toEqual([]);
  });
});
