import { hashPassword } from '../../../common/helpers';
import { UserTokenType } from '../auth.constants';
import { AuthService } from './auth.service';

const OLD = 'senha-antiga';

/** Records what each transaction wrote. */
async function setup() {
  const written: string[] = [];
  const table = (name: string) => {
    const query: any = new Proxy(
      {},
      {
        get: (_, method) =>
          method === 'execute'
            ? async () => void written.push(name)
            : () => query,
      },
    );
    return query;
  };
  const trx = { updateTable: table, deleteFrom: table };
  const password = await hashPassword(OLD);
  const nothing: any = new Proxy({}, { get: () => async () => undefined });
  const service: any = Object.create(AuthService.prototype);
  Object.assign(service, {
    db: { transaction: () => ({ execute: (work: any) => work(trx) }) },
    userRepo: {
      findById: async () => ({ id: 'u', name: 'Ana', email: 'a@a', password }),
      updateUser: async (...args: any[]) =>
        void written.push(args[3] === trx ? 'users' : 'outside'),
    },
    userTokenRepo: {
      findById: async () => ({
        type: UserTokenType.FORGOT_PASSWORD,
        userId: 'u',
        expiresAt: new Date(Date.now() + 60_000),
      }),
    },
    userSessionRepo: nothing,
    wsService: nothing,
    collabAccessService: nothing,
    auditService: { log: () => {}, setActorId: () => {} },
    eventEmitter: nothing,
    mailService: nothing,
    sessionService: nothing,
    passwordLock: { check: (_: string, isRight: () => unknown) => isRight() },
  });
  return { service: service as AuthService, written };
}

describe('access tokens when the password changes', () => {
  it.each([
    [undefined, ['users', 'dogyAccessTokens']],
    [true, ['users', 'dogyAccessTokens']],
    [false, ['users']],
  ])('changes it with revokeAccessTokens %s', async (revoke, expected) => {
    const { service, written } = await setup();
    await service.changePassword(
      {
        oldPassword: OLD,
        newPassword: 'senha-nova',
        revokeAccessTokens: revoke,
      },
      'u',
      'w',
    );
    expect(written).toEqual(expected);
  });

  it('always revokes them in the transaction of a reset', async () => {
    const { service, written } = await setup();
    await service.passwordReset(
      { token: 't', newPassword: 'senha-nova' },
      { id: 'w' } as any,
    );
    expect(written).toEqual(['users', 'userTokens', 'dogyAccessTokens']);
  });
});
