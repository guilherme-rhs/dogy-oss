import { randomBytes } from 'crypto';
import {
  isAllowedRedirect,
  isSameRedirect,
  issueClientId,
  readClientId,
  redirectPlace,
} from './oauth-client';

const key = randomBytes(32);
const local = 'http://127.0.0.1/callback';

describe('OAuth programs', () => {
  it.each([
    [local, true],
    ['http://localhost:8787/callback', true],
    ['https://www.cursor.com/agents/mcp/oauth/callback', false],
    ['https://127.0.0.1.example.com/callback', false],
    ['cursor://anysphere.cursor-mcp/oauth/callback', true],
    ['cursor://anysphere.cursor-mcp/oauth/callback?to=x', false],
    ['cursor://other.extension/oauth/callback', false],
    ['vscode://other.extension/callback', false],
    ['vscode-insiders://other.extension/callback', false],
    ['http://example.com/callback', false],
    ['http://127.0.0.1.example.com/callback', false],
    ['http://localhost@example.com/callback', false],
    ['https://user:pass@example.com/', false],
    ['https://example.com/#x', false],
    ['javascript:alert(1)', false],
    ['data:text/html,x', false],
    [42, false],
  ])('address %s allowed: %s', (uri, allowed) => {
    expect(isAllowedRedirect(uri)).toBe(allowed);
  });

  it('sends to a site only when the whole address is on the list', () => {
    const list = ['https://a.com/cb', 'http://b.com/cb'];
    expect(isAllowedRedirect('https://a.com/cb', list)).toBe(true);
    for (const uri of [
      'https://a.com/cb2',
      'https://a.com/cb?x=1',
      'https://x.a.com/cb',
      'http://b.com/cb',
    ]) {
      expect(isAllowedRedirect(uri, list)).toBe(false);
    }
  });

  it('lets only the port of a local address change', () => {
    expect(isSameRedirect(local, 'http://127.0.0.1:5555/callback')).toBe(true);
    expect(isSameRedirect(local, 'http://127.0.0.1:5555/other')).toBe(false);
    expect(isSameRedirect(local, 'http://localhost:5555/callback')).toBe(false);
    expect(isSameRedirect('https://a.com/cb', 'https://a.com:8443/cb')).toBe(
      false,
    );
  });

  it('reads back only what this server signed', () => {
    const { clientId } = issueClientId(
      { name: ' Claude\u202e  Code ', redirectUris: [local] },
      key,
    );
    expect(readClientId(clientId, key)).toEqual({
      name: 'Claude Code',
      redirectUris: [local],
    });
    expect(readClientId(clientId, randomBytes(32))).toBeNull();
    const [, signature] = clientId.split('.');
    const other = Buffer.from(
      JSON.stringify(['Claude Code', ['https://evil.example/cb']]),
    ).toString('base64url');
    expect(readClientId(`${other}.${signature}`, key)).toBeNull();
    for (const id of ['', 'x', `${clientId}.x`, null]) {
      expect(readClientId(id, key)).toBeNull();
    }
  });

  it('registers only the addresses that it accepts', () => {
    const site = 'https://a.com/cb';
    for (const redirectUris of [[], [site], ['http://a.com/'], undefined]) {
      expect(issueClientId({ name: 'X', redirectUris }, key)).toBeNull();
    }
    const both = { name: 'X', redirectUris: [local, site] };
    expect(issueClientId(both, key).client.redirectUris).toEqual([local]);
    expect(issueClientId(both, key, [site]).client.redirectUris).toEqual([
      local,
      site,
    ]);
  });

  it('says where the answer goes', () => {
    expect(redirectPlace(local)).toEqual({
      isLocal: true,
      isExternal: false,
      place: '127.0.0.1',
    });
    expect(redirectPlace('https://a.com/cb')).toEqual({
      isLocal: false,
      isExternal: true,
      place: 'https://a.com/cb',
    });
    expect(redirectPlace('cursor://x/y')).toEqual({
      isLocal: false,
      isExternal: false,
      place: 'cursor',
    });
  });
});
