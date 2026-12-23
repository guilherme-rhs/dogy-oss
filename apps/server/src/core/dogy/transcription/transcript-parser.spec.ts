import { clockToMs, parseTranscript } from './transcript-parser';

describe('transcript parser', () => {
  it('reads clocks with and without hours', () => {
    expect(clockToMs('01:02:03.450')).toBe(3723450);
    expect(clockToMs('02:03,5')).toBe(123500);
  });

  it('reads vtt voices, multi-line cues and skips notes', () => {
    const result = parseTranscript(
      'WEBVTT\n\nNOTE gerado\n\n1\n00:00:01.000 --> 00:00:04.000\n<v Ana>Bom dia,\npessoal</v>\n\n00:05.000 --> 00:07.000\nBruno: Tudo certo',
    );
    expect(result).toEqual([
      { speaker: 'Ana', startMs: 1000, endMs: 4000, text: 'Bom dia, pessoal' },
      { speaker: 'Bruno', startMs: 5000, endMs: 7000, text: 'Tudo certo' },
    ]);
  });

  it('reads srt with windows line breaks', () => {
    const srt =
      '\uFEFF1\r\n00:00:01,000 --> 00:00:02,000\r\nAna: Oi\r\n\r\n2\r\n00:00:03,000 --> 00:00:04,500\r\nSem nome aqui\r\n';
    expect(parseTranscript(srt)).toEqual([
      { speaker: 'Ana', startMs: 1000, endMs: 2000, text: 'Oi' },
      { speaker: null, startMs: 3000, endMs: 4500, text: 'Sem nome aqui' },
    ]);
  });

  it('reads the common txt layouts', () => {
    const result = parseTranscript(
      '[00:00:05] Ana: Primeira\ncontinua\nBruno (00:12): Segunda\nCaio 0:20\nTerceira\nDani: Sem hora',
    );
    expect(result).toEqual([
      {
        speaker: 'Ana',
        startMs: 5000,
        endMs: 12000,
        text: 'Primeira continua',
      },
      { speaker: 'Bruno', startMs: 12000, endMs: 20000, text: 'Segunda' },
      { speaker: 'Caio', startMs: 20000, endMs: null, text: 'Terceira' },
      { speaker: 'Dani', startMs: null, endMs: null, text: 'Sem hora' },
    ]);
  });

  it('keeps a clock inside a sentence as text', () => {
    expect(parseTranscript('Ana: a reunião é às 10:30 amanhã')).toEqual([
      {
        speaker: 'Ana',
        startMs: null,
        endMs: null,
        text: 'a reunião é às 10:30 amanhã',
      },
    ]);
  });

  it('reads a voice tag with a class and drops the other tags', () => {
    const vtt =
      'WEBVTT\n\n00:01.000 --> 00:02.000\n<v.loud Ana Souza>Oi <b>pessoal</b>, a < b</v>\n';
    expect(parseTranscript(vtt)).toEqual([
      {
        speaker: 'Ana Souza',
        startMs: 1000,
        endMs: 2000,
        text: 'Oi pessoal, a < b',
      },
    ]);
  });

  it.each([
    ['open voice tags', '00:01 --> 00:02\n' + '<v '.repeat(299_000)],
    ['open tags', '00:01 --> 00:02\n' + '<'.repeat(899_000)],
    ['voice classes', '00:01 --> 00:02\n' + '<v.'.repeat(299_000)],
    ['lines without a name', 'Ana: oi\n' + 'a\n'.repeat(445_000)],
    ['spaces in a name', 'A' + ' '.repeat(899_000) + 'x'],
    ['spaces after a clock', '00:01' + ' '.repeat(899_000) + 'x'],
    ['lines with spaces', ('\n' + ' '.repeat(400)).repeat(2_200) + 'x'],
    ['empty lines', 'x -->' + '\n\t'.repeat(440_000) + 'x'],
  ])('reads the longest file with %s in a moment', (_name, content) => {
    const startedAt = Date.now();
    parseTranscript(content);
    expect(Date.now() - startedAt).toBeLessThan(1_500);
  });

  it('returns nothing for an empty file', () => {
    expect(parseTranscript('  \n ')).toEqual([]);
  });
});
