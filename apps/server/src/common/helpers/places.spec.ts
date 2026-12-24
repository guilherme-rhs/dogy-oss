import { Places } from './places';

const options = {
  total: 2,
  perPerson: 1,
  waitingPerPerson: 3,
  waiting: 10,
  maxWaitMs: 1_000,
};
const tick = () => new Promise((resolve) => setImmediate(resolve));

describe('places', () => {
  it('lets in only what fits, and gives turns to each person', async () => {
    const places = new Places(options);
    const order: string[] = [];
    const leaves: (() => void)[] = [];
    const ask = (who: string, name: string) =>
      places.enter(who).then((leave) => {
        order.push(name);
        leaves.push(leave);
      });
    void ask('ana', 'ana1');
    void ask('ana', 'ana2');
    void ask('ana', 'ana3');
    void ask('bia', 'bia1');
    void ask('caio', 'caio1');
    await tick();
    expect(order).toEqual(['ana1', 'bia1']);

    leaves[0]();
    leaves[0]();
    await tick();
    expect(order).toEqual(['ana1', 'bia1', 'caio1']);
    leaves[1]();
    await tick();
    expect(order).toEqual(['ana1', 'bia1', 'caio1', 'ana2']);

    // Nobody stays in line: a late refusal would stop the whole test run.
    leaves[3]();
    await tick();
    expect(order).toEqual(['ana1', 'bia1', 'caio1', 'ana2', 'ana3']);
  });

  it('refuses only what is over the limits, and never someone else', async () => {
    const places = new Places({ ...options, total: 1 });
    const leave = await places.enter('ana');
    const own = [1, 2, 3].map(() => places.run('ana', async () => 'ok'));
    await expect(places.enter('ana')).rejects.toThrow('Tente de novo');
    const other = places.run('bia', async () => 'ok');
    leave();
    expect(await Promise.all([...own, other])).toEqual(Array(4).fill('ok'));
  });

  it('frees the place of work that failed', async () => {
    const places = new Places({ ...options, total: 1 });
    await expect(
      places.run('ana', async () => {
        throw new Error('no');
      }),
    ).rejects.toThrow('no');
    expect(await places.run('ana', async () => 'ok')).toBe('ok');
  });

  it('forgets someone who left, and who waited too long', async () => {
    const places = new Places({ ...options, total: 1, maxWaitMs: 30 });
    const leave = await places.enter('ana');
    const gone = new AbortController();
    const left = expect(places.enter('bia', gone.signal)).rejects.toThrow();
    gone.abort();
    await left;
    await expect(places.enter('bia')).rejects.toThrow('Tente de novo');
    leave();
    expect(await places.run('caio', async () => 'ok')).toBe('ok');
  });
});
