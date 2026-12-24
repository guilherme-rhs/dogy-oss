import { looksLike, mixesAlphabets } from './lookalike';

// Written as codes, because the letters look the same on the screen.
const A = '\u0410'; // Cyrillic А
const O = '\u03bf'; // Greek ο

describe('mixesAlphabets', () => {
  it.each([`${A}na`, `Brun${O}`, `Claude de ${A}na`, `A\u200b\u043da`])(
    'refuses a word of two alphabets: %s',
    (name) => expect(mixesAlphabets(name)).toBe(true),
  );

  it.each([
    'Ana Júlia',
    'Claude de Ana',
    'Робот Анна',
    'Βοηθός',
    'Claude Анны',
    'GPT-β',
    'AIアシスタント',
    '助手 2',
    'مساعد',
    'Agente 007',
  ])('takes a name with whole words of one alphabet: %s', (name) =>
    expect(mixesAlphabets(name)).toBe(false),
  );
});

describe('looksLike', () => {
  it.each([
    [`${A}na`, 'Ana'],
    // Every letter is Cyrillic.
    ['\u0421\u0430\u0440\u0430', 'Capa'],
    ['\u0422\u041e\u041c', 'tom'],
    [`Brun${O}`, 'Bruno'],
    ['  ANA   Júlia ', 'ana julia'],
    ['An\u200ba', 'Ana'],
  ])('%s reads as %s', (name, like) =>
    expect(looksLike(name)).toBe(looksLike(like)),
  );

  it.each([
    ['Анна', 'Anna'],
    ['Ольга', 'Olga'],
  ])('%s does not read as %s', (name, other) =>
    expect(looksLike(name)).not.toBe(looksLike(other)),
  );
});
