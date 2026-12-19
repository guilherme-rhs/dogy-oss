import { PasswordLockService } from './password-lock.service';

function setup() {
  const counts = new Map<string, number>();
  const redis = {
    multi: () => {
      let count: number;
      const multi: any = {
        set: (key: string) => (counts.has(key) || counts.set(key, 0), multi),
        incr: (key: string) => {
          count = counts.get(key) + 1;
          counts.set(key, count);
          return multi;
        },
        exec: async () => [
          [null, null],
          [null, count],
        ],
      };
      return multi;
    },
    del: async (key: string) => counts.delete(key),
  };
  return new PasswordLockService({ getOrThrow: () => redis } as any);
}
const wrong = async () => false;
const right = async () => true;

describe('PasswordLockService', () => {
  it('stops after five wrong passwords, also at the same time', async () => {
    const lock = setup();
    const tries = await Promise.allSettled(
      Array.from({ length: 30 }, () => lock.check('roubada', wrong)),
    );
    expect(tries.filter(({ status }) => status === 'fulfilled')).toHaveLength(5);
    await expect(lock.check('roubada', right)).rejects.toThrow('15 minutos');
  });

  it('does not lock another session of the owner', async () => {
    const lock = setup();
    for (let i = 0; i < 5; i++) await lock.check('roubada', wrong);
    await expect(lock.check('roubada', wrong)).rejects.toThrow();
    expect(await lock.check('dono', right)).toBe(true);
  });

  it('starts again after the right password', async () => {
    const lock = setup();
    for (let i = 0; i < 4; i++) expect(await lock.check('s', wrong)).toBe(false);
    expect(await lock.check('s', right)).toBe(true);
    for (let i = 0; i < 4; i++) expect(await lock.check('s', wrong)).toBe(false);
  });
});
