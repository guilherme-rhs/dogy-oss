import { currentFeatureId, progressOf } from './project-progress';

const item = (status: string, featureId: string | null = null) => ({
  status,
  featureId,
});

describe('progressOf', () => {
  it('is 0% with no work', () => {
    expect(progressOf([])).toEqual({ total: 0, done: 0, percent: 0, active: 0 });
  });

  it('counts finished work over all work', () => {
    const progress = progressOf([
      item('feito'),
      item('feito'),
      item('a_fazer'),
      item('fazendo'),
    ]);
    expect(progress).toEqual({ total: 4, done: 2, percent: 50, active: 1 });
  });

  it('rounds down, so 100% only when all is finished', () => {
    const almost = [...Array(199)].map(() => item('feito'));
    almost.push(item('revisao'));
    expect(progressOf(almost).percent).toBe(99);
    expect(progressOf([item('feito')]).percent).toBe(100);
  });

  it('counts only the Em andamento column as active', () => {
    expect(
      progressOf([item('fazendo'), item('fazendo'), item('revisao'), item('a_fazer')])
        .active,
    ).toBe(2);
  });
});

describe('currentFeatureId', () => {
  it('is the feature with the most work in progress', () => {
    const items = [
      item('fazendo', 'a'),
      item('fazendo', 'b'),
      item('fazendo', 'b'),
      item('feito', 'a'),
      item('feito', 'a'),
    ];
    expect(currentFeatureId(['a', 'b'], items)).toBe('b');
  });

  it('takes the first feature on a tie', () => {
    const items = [item('fazendo', 'b'), item('fazendo', 'a')];
    expect(currentFeatureId(['a', 'b'], items)).toBe('a');
  });

  it('is null when nothing is in progress', () => {
    expect(currentFeatureId(['a'], [item('a_fazer', 'a')])).toBeNull();
    expect(currentFeatureId([], [item('fazendo', null)])).toBeNull();
  });
});
