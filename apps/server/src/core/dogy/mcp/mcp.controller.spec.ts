import { McpController } from './mcp.controller';
import { McpToolsService } from './mcp-tools.service';

const TOKEN = `dogy_pat_${'a'.repeat(43)}`;

function setup({ access = null as any, hits = 1, settings = null } = {}) {
  const tokens = {
    authenticate: jest.fn().mockResolvedValue(access),
    recordUse: jest.fn(),
  };
  const tools = new (McpToolsService as any)() as McpToolsService;
  const multi: any = { incr: () => multi, expire: () => multi };
  multi.exec = async () => [[null, hits]];
  const redis = {
    getOrThrow: () => ({
      incr: async () => hits,
      expire: jest.fn(),
      multi: () => multi,
    }),
  };
  const controller = new McpController(
    tokens as any,
    tools,
    redis as any,
    { getAppUrl: () => 'https://dogy.example' } as any,
  );
  const call = async (headers: object, body: unknown = {}) => {
    const reply: any = { statusCode: 200, headers: {} };
    reply.header = (name: string, value: string) => {
      reply.headers[name.toLowerCase()] = value;
      return reply;
    };
    reply.status = (status: number) => {
      reply.statusCode = status;
      return reply;
    };
    reply.send = (sent: unknown) => {
      reply.body = sent;
      return reply;
    };
    await controller.handle(
      {
        method: 'POST',
        ip: '127.0.0.1',
        raw: { workspaceId: 'w', workspace: { settings } },
        headers: { host: 'localhost:3400', ...headers },
        body,
      } as any,
      reply,
    );
    return reply;
  };
  return { tokens, call };
}

describe('McpController', () => {
  it.each([
    { host: 'evil.example' },
    { origin: 'https://evil.example' },
    { origin: 'null' },
  ])('refuses %o before it looks at the token', async (headers) => {
    const { tokens, call } = setup();
    const reply = await call({ ...headers, authorization: `Bearer ${TOKEN}` });
    expect(reply.statusCode).toBe(403);
    expect(tokens.authenticate).not.toHaveBeenCalled();
  });

  it('answers nobody while an admin keeps it off', async () => {
    const { tokens, call } = setup({ settings: { mcp: { enabled: false } } });
    const reply = await call({ authorization: `Bearer ${TOKEN}` });
    expect(reply.statusCode).toBe(403);
    expect(tokens.authenticate).not.toHaveBeenCalled();
  });

  it('asks for a token', async () => {
    const reply = await setup().call({ host: 'dogy.example' });
    expect(reply.statusCode).toBe(401);
    expect(reply.headers['www-authenticate']).toMatch(/^Bearer/);
  });

  it('stops repeated bad tokens', async () => {
    const reply = await setup({ hits: 21 }).call({});
    expect(reply.statusCode).toBe(429);
  });

  it('refuses a write tool to a read-only token and records it', async () => {
    const access = { tokenId: 't', user: {}, canWrite: false, spaceIds: [] };
    const { tokens, call } = setup({ access });
    const reply = await call(
      { authorization: `Bearer ${TOKEN}` },
      {
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'criar_pagina', arguments: {} },
      },
    );
    expect(reply.body.result.isError).toBe(true);
    expect(tokens.recordUse).toHaveBeenCalledWith(
      access,
      'criar_pagina',
      'recusado',
    );
  });
});
