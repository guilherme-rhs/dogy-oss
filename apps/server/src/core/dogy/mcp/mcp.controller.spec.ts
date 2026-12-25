import { McpController } from './mcp.controller';
import { McpToolsService } from './mcp-tools.service';

const TOKEN = `dogy_pat_${'a'.repeat(43)}`;

function setup({ access = null as any, hits = 1, settings = null } = {}) {
  const tokens = {
    authenticate: jest.fn().mockResolvedValue(access),
    recordUse: jest.fn(),
  };
  const tools = new (McpToolsService as any)() as McpToolsService;
  (tools as any).tokens = tokens;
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

  describe('with the old data_planejada', () => {
    const access = { tokenId: 't', user: {}, canWrite: true, spaceIds: [] };
    const rpc = async (method: string, params: object) => {
      const { tokens, call } = setup({ access });
      const { body } = await call(
        {
          authorization: `Bearer ${TOKEN}`,
          'content-type': 'application/json',
          accept: 'application/json, text/event-stream',
        },
        { jsonrpc: '2.0', id: 1, method, params },
      );
      const { result } = JSON.parse(String(body).replace(/^[^{]*/, ''));
      return { tokens, result };
    };
    const id = '0197c0de-0000-7000-8000-000000000001';

    it.each([
      ['criar_tarefa', { espaco: id, titulo: 'Pão' }],
      ['atualizar_tarefa', { tarefa: id }],
    ])('%s refuses it in Portuguese', async (name, args) => {
      const { tokens, result } = await rpc('tools/call', {
        name,
        arguments: { ...args, data_planejada: '2027-01-05' },
      });
      expect(result).toEqual({
        isError: true,
        content: [
          {
            type: 'text',
            text: 'O campo data_planejada não existe mais, e nada foi salvo. Use inicio_planejado (AAAA-MM-DD).',
          },
        ],
      });
      expect(tokens.recordUse).toHaveBeenCalledWith(access, name, 'erro');
    });

    it('still refuses any other unknown field', async () => {
      const { result } = await rpc('tools/call', {
        name: 'atualizar_tarefa',
        arguments: { tarefa: id, outro: 1 },
      });
      expect(result.isError).toBe(true);
      expect(result.content[0].text).toMatch(/Unrecognized key: "outro"/);
    });

    it('keeps it out of the schema that programs read', async () => {
      const { result } = await rpc('tools/list', {});
      const { inputSchema } = result.tools.find(
        ({ name }) => name === 'criar_tarefa',
      );
      expect(inputSchema.additionalProperties).toBe(false);
      expect(inputSchema.properties).toHaveProperty('inicio_planejado');
      expect(inputSchema.properties).not.toHaveProperty('data_planejada');
    });
  });
});
