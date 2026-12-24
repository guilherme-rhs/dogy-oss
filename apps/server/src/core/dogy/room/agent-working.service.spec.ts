import {
  AgentWorkingService,
  cleanText,
  MAX_WORKING_TEXT,
} from './agent-working.service';

describe('AgentWorkingService', () => {
  it('keeps the text in one short line', () => {
    expect(cleanText('  lendo\n\u202Eo   pedido\0 ')).toBe('lendo o pedido');
    expect(cleanText('a'.repeat(200))).toHaveLength(MAX_WORKING_TEXT);
  });

  it('lists only who is at work', async () => {
    const pipeline = {
      get: jest.fn().mockReturnThis(),
      pttl: jest.fn().mockReturnThis(),
      exec: jest.fn().mockResolvedValue([
        [null, ''],
        [null, 5_000],
        [null, null],
        [null, -2],
      ]),
    };
    const service = new AgentWorkingService({
      getOrThrow: () => ({ pipeline: () => pipeline }),
    } as any);
    expect([...(await service.list('s', ['a', 'b']))]).toEqual([
      ['a', { text: '', leftMs: 5_000 }],
    ]);
  });

  it('does not stop the room when Redis is out', async () => {
    const service = new AgentWorkingService({
      getOrThrow: () => {
        throw new Error('out');
      },
    } as any);
    await service.start('s', 'a');
    await service.stop('s', 'a');
    expect((await service.list('s', ['a'])).size).toBe(0);
  });
});
