import { hashPassword } from '../../../common/helpers';
import { AccessTokenService } from './access-token.service';

const user = { id: 'u', workspaceId: 'w' } as any;
const GOOD = 'senha-certa';

async function setup() {
  const saved: any[] = [];
  const query: any = new Proxy(
    {},
    {
      get: (_, name) => {
        if (name === 'execute') return async () => [];
        if (name === 'executeTakeFirstOrThrow')
          return async () => ({ id: 't' });
        if (name === 'values') return (row: any) => (saved.push(row), query);
        return () => query;
      },
    },
  );
  const password = await hashPassword(GOOD);
  const service = new AccessTokenService(
    query,
    {} as any,
    { findById: async () => ({ ...user, password }) } as any,
    { check: (_: string, isRight: () => unknown) => isRight() } as any,
  );
  const create = (input: object) =>
    service
      .create({ name: 'a', canWrite: false, expiresInDays: 30, ...input }, user)
      .then(
        () => 200,
        (err) => err.getStatus(),
      );
  return { saved, create };
}

describe('AccessTokenService', () => {
  it.each([
    ['writes', { canWrite: true }],
    ['never ends', { expiresInDays: null }],
  ])('asks for the password of a token that %s', async (_, input) => {
    const { saved, create } = await setup();
    expect(await create(input)).toBe(403);
    expect(await create({ ...input, password: 'errada' })).toBe(403);
    expect(saved).toHaveLength(0);
    expect(await create({ ...input, password: GOOD })).toBe(200);
    expect(saved).toHaveLength(1);
  });

  it.each([
    ['only reads', { canWrite: false }],
    ['never ends', { canWrite: true, expiresInDays: null }],
  ])('refuses a token of the extension that %s', async (_, input) => {
    const { saved, create } = await setup();
    const extension = { kind: 'extensao', password: GOOD, ...input };
    expect(await create(extension)).toBe(400);
    expect(saved).toHaveLength(0);
  });

  it('asks nothing for a token that only reads and ends', async () => {
    const { create } = await setup();
    expect(await create({})).toBe(200);
  });
});
