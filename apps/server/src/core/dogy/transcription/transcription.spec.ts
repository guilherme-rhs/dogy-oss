import { splitAtPauses } from './audio';
import { digestLocally } from './local-digest';
import { readWhisperOutput } from './local-whisper';
import { isHeavier, parseGpus, recommend } from './machine';
import { readDigest } from './paid-openai';
import { withoutSpeech } from './speech';

const machine = { ramGb: 16, cpu: 'x', threads: 16, gpu: null };

describe('what a task may keep from a private speech', () => {
  const said = {
    speaker: 'Ana',
    text: 'O salário do Bruno vai ser cortado em março.',
  };

  it('takes the speech out and keeps what the person wrote', () => {
    expect(
      withoutSpeech(`Ver isto:\r\nAna: ${said.text}\r\nAté sexta.`, [said]),
    ).toBe('Ver isto:\n\nAté sexta.');
    expect(withoutSpeech(`Nota: ${said.text}`, [said])).toBe('Nota:');
    expect(withoutSpeech(`Ana: ${said.text}`, [said])).toBeNull();
  });

  it('does not eat a short word out of other sentences', () => {
    const ok = { speaker: null, text: 'ok' };
    expect(withoutSpeech('Isso ficou ok hoje\nok', [ok])).toBe(
      'Isso ficou ok hoje',
    );
  });
});

describe('the model for each machine', () => {
  it('goes from the graphics card to the weakest computer', () => {
    const gpu = { name: 'RTX', memoryGb: 6 };
    expect(recommend({ ...machine, gpu })).toMatchObject({
      model: 'large-v3-turbo-q5_0',
      weak: false,
    });
    expect(recommend(machine)).toMatchObject({
      model: 'small-q5_1',
      weak: false,
    });
    expect(recommend({ ...machine, ramGb: 4, threads: 4 })).toMatchObject({
      model: 'base-q5_1',
      weak: true,
    });
    expect(recommend({ ...machine, ramGb: 2, threads: 2 })).toMatchObject({
      model: 'tiny-q5_1',
      weak: true,
    });
    expect(isHeavier('small-q5_1', 'base-q5_1')).toBe(true);
    expect(isHeavier('base-q5_1', 'base-q5_1')).toBe(false);
  });

  it('reads the best card, or none', () => {
    expect(parseGpus('T400, 2048\r\nRTX 3060, 6144\r\n')).toEqual({
      name: 'RTX 3060',
      memoryGb: 6,
    });
    expect(parseGpus('No devices were found')).toBeNull();
  });
});

describe('the parts for the paid service', () => {
  it('cuts at pauses, covers everything and never passes the limit', () => {
    const parts = splitAtPauses(200_000, [20_000, 58_000, 70_000]);
    expect(parts[0]).toEqual({ startMs: 0, endMs: 58_000 });
    expect(parts[parts.length - 1].endMs).toBe(200_000);
    parts.forEach((part, i) => {
      expect(part.endMs - part.startMs).toBeLessThanOrEqual(75_000);
      if (i > 0) expect(part.startMs).toBe(parts[i - 1].endMs);
    });
    expect(splitAtPauses(10_000, [])).toEqual([{ startMs: 0, endMs: 10_000 }]);
  });
});

it('reads the lines of Whisper and drops sounds', () => {
  const offsets = { from: 0, to: 900 };
  expect(
    readWhisperOutput({
      transcription: [
        { offsets, text: ' Bom dia.' },
        { offsets, text: ' [Música]' },
        { offsets, text: '  ' },
      ],
    }),
  ).toEqual([{ speaker: null, startMs: 0, endMs: 900, text: 'Bom dia.' }]);
  expect(readWhisperOutput({})).toEqual([]);
});

it('makes a local summary with rules', () => {
  const lines = [
    'O orçamento do site atrasou.',
    'A Marina vai revisar o orçamento do site até sexta.',
    'O cliente pediu um botão de encomenda.',
    'Ficou decidido que o prazo é dia dez.',
    'Você vai mandar o texto?',
  ];
  const digest = digestLocally(
    lines.map((text, i) => ({
      speaker: null,
      startMs: i * 5000,
      endMs: i * 5000 + 5000,
      text,
    })),
  );
  expect(digest.topics).toContain('Orçamento do site');
  expect(digest.demands).toEqual(['O cliente pediu um botão de encomenda']);
  expect(digest.tasks).toEqual([
    {
      title: 'Revisar o orçamento do site até sexta',
      assigneeName: 'Marina',
    },
  ]);
  expect(digest.summary).toContain('Ficou decidido que o prazo é dia dez');
});

describe('the answer of the paid service', () => {
  const answer = (text: string) => ({
    output: [
      { type: 'reasoning' },
      { content: [{ type: 'output_text', text }] },
    ],
  });

  it('keeps only the expected fields', () => {
    expect(
      readDigest(
        answer(
          JSON.stringify({
            summary: ' Resumo ',
            topics: ['Prazo', 3, ''],
            demands: 'x',
            tasks: [{ title: 'Ligar', assigneeName: 7 }, { title: ' ' }],
          }),
        ),
      ),
    ).toEqual({
      summary: 'Resumo',
      topics: ['Prazo'],
      demands: [],
      tasks: [{ title: 'Ligar', assigneeName: null }],
    });
  });

  it('refuses anything else', () => {
    expect(() => readDigest(answer('oi'))).toThrow();
    expect(() => readDigest({})).toThrow();
  });
});
