import { plainName } from '../room/mentions';

// Letters of other alphabets that look like a Latin one. Each letter of the
// first text looks like the one at the same place in the second.
const PAIRS = [
  // Cyrillic
  ['АВЕЅІЈКМНОРСТУҮХԚԜӀҺ', 'ABESIJKMHOPCTYYXQWIH'],
  ['аеѕіјкморстуүхһԁԛԝӏ', 'aesijkmopctyyxhdqwl'],
  // Greek
  ['ΑΒΕΖΗΙΚΜΝΟΡΤΥΧϹ', 'ABEZHIKMNOPTYXC'],
  ['αικνορτυχγϲϳ', 'aikvoptuxycj'],
  // Rare letters of the Latin alphabet itself
  ['ıɑɡ', 'iag'],
] as const;
const LATIN = new Map(
  PAIRS.flatMap(([from, to]) =>
    [...from].map((letter, at) => [letter, to[at]] as const),
  ),
);

/**
 * The name as the eye reads it: "Аna", with a Cyrillic "А", is "ana". Marks
 * that do not show are left out.
 */
export const looksLike = (name: string) =>
  plainName(
    [...name.normalize('NFKD').replace(/\p{Cf}/gu, '')]
      .map((letter) => LATIN.get(letter) ?? letter)
      .join(''),
  );

// The alphabets with letters like the Latin ones. Others, such as Japanese,
// are often next to Latin letters in one word.
const ALPHABETS = [
  /\p{Script=Latin}/u,
  /\p{Script=Cyrillic}/u,
  /\p{Script=Greek}/u,
  /\p{Script=Armenian}/u,
  /\p{Script=Cherokee}/u,
  /\p{Script=Coptic}/u,
];

/** One word has letters of two of these alphabets, which no language does. */
export const mixesAlphabets = (name: string) =>
  name
    .normalize('NFKC')
    .split(/[^\p{L}\p{M}\p{Cf}]+/u)
    .some((word) => ALPHABETS.filter((one) => one.test(word)).length > 1);
