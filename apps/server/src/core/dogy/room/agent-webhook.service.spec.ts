import { UnrecoverableError } from 'bullmq';
import { createHmac } from 'crypto';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { Agent } from 'undici';
import { AgentWebhookService, readHooks, sign } from './agent-webhook.service';

const AGENT = '01a2a4f1-0994-7404-88f2-000000000001';
const SECRET = 'not-a-real-secret';
const env = {
  DOGY_WEBHOOK_AGENT_X: AGENT,
  DOGY_WEBHOOK_URL_X: 'https://example.com/hook',
  DOGY_WEBHOOK_SECRET_X: SECRET,
};
const data = {
  spaceId: 's',
  messageId: 'm',
  agentId: AGENT,
  occurredAt: '2026-12-23T00:00:00.000Z',
};

describe('AgentWebhookService', () => {
  const before = { ...process.env };
  const queue = { add: jest.fn().mockResolvedValue({}) };
  const sent: { headers: any; body: string }[] = [];
  let status = 202;
  let url: string;
  const program = createServer((req, res) => {
    let body = '';
    req.on('data', (part) => (body += part));
    req.on('end', () => {
      sent.push({ headers: req.headers, body });
      res.writeHead(status).end();
    });
  });

  /** `row`: what the database has about the agent. */
  const make = (row: object, more = {}) => {
    Object.assign(process.env, more);
    const saved: unknown[] = [];
    const rows = [{ id: AGENT, autoReply: false, webhookUrl: null, ...row }];
    const query: any = new Proxy(
      {},
      {
        get: (_, name) =>
          name === 'execute'
            ? async () => rows
            : name === 'executeTakeFirst'
              ? async () => rows[0]
              : (value: any) => {
                  if (name === 'set') saved.push(value.webhookError);
                  return query;
                },
      },
    );
    const service = new AgentWebhookService(
      queue as any,
      { selectFrom: () => query, updateTable: () => query } as any,
      { decrypt: (value: string) => value.replace('locked:', '') } as any,
      {
        lease: async () => {
          const dispatcher = new Agent();
          return { dispatcher, release: () => dispatcher.close() };
        },
      } as any,
    );
    return { service, saved };
  };
  const own = () => ({
    autoReply: true,
    webhookUrl: url,
    webhookSecret: `locked:${SECRET}`,
  });
  const run = (service: AgentWebhookService, attemptsMade = 0) =>
    service.process({ data, attemptsMade } as any);
  const settle = () => new Promise((done) => setImmediate(done));

  beforeAll(async () => {
    await new Promise<void>((done) => program.listen(0, '127.0.0.1', done));
    url = `http://127.0.0.1:${(program.address() as AddressInfo).port}/hook`;
  });
  afterAll(() => program.close());
  afterEach(() => {
    process.env = { ...before };
    queue.add.mockClear();
    sent.length = 0;
    status = 202;
  });

  it('reads the agents and refuses an address without https', () => {
    expect(readHooks(env).hooks.get(AGENT)?.label).toBe('X');
    const open = readHooks({
      ...env,
      DOGY_WEBHOOK_URL_X: 'http://example.com',
    });
    expect(open.hooks.size).toBe(0);
    expect(open.problems).toHaveLength(1);
    expect(
      readHooks({ ...env, DOGY_WEBHOOK_AGENT_X: 'Tonin' }).hooks.size,
    ).toBe(0);
  });

  it('queues only for an agent that is on', async () => {
    const calls = async (row: object, more = {}) => {
      queue.add.mockClear();
      make(row, more).service.call('s', 'm', [AGENT]);
      await settle();
      return queue.add.mock.calls.length;
    };
    expect(await calls({})).toBe(0);
    expect(await calls(own())).toBe(1);
    expect(await calls({ ...own(), autoReply: false })).toBe(0);
    expect(await calls({}, env)).toBe(1);
    // What the owner chose on the screen wins over .env.
    expect(await calls({ ...own(), autoReply: false }, env)).toBe(0);
    expect(await calls({}, { ...env, DOGY_WEBHOOK_SECRET_X: '' })).toBe(0);
  });

  it('signs the exact bytes that it sends', async () => {
    await run(make(own()).service);
    const [{ headers, body }] = sent;
    expect(headers['x-openbot-signature']).toBe(
      `sha256=${createHmac('sha256', SECRET)
        .update(`${headers['x-openbot-timestamp']}.m.${body}`)
        .digest('hex')}`,
    );
    expect(headers['x-openbot-delivery-id']).toBe('m');
    expect(headers['content-type']).toBe('application/json');
    expect(JSON.parse(body)).toEqual({
      type: 'dogy.mencao',
      occurredAt: data.occurredAt,
      data: { espaco_id: 's', mensagem_id: 'm', agente: AGENT },
    });
    expect(sign('a', '1', 'b', 'c')).toMatch(/^sha256=[0-9a-f]{64}$/);
  });

  it('tries again only when it can help, and tells the owner', async () => {
    const { service, saved } = make(own());
    status = 503;
    await expect(run(service)).rejects.not.toBeInstanceOf(UnrecoverableError);
    expect(saved).toEqual([]);
    await expect(run(service, 7)).rejects.toThrow('503');
    status = 401;
    await expect(run(service)).rejects.toBeInstanceOf(UnrecoverableError);
    status = 200;
    await expect(run(service)).resolves.toBeUndefined();
    expect(saved).toEqual(['sem_resposta', 'assinatura', null]);
  });
});
