import { findMentions } from './mentions';

const all = [
  'Ana Lima',
  'Ana',
  'Bruno Costa',
  'Davi Rocha',
  'Davi Souza',
  'Análise',
].map((name) => ({ id: name, name }));
const called = (text: string) => findMentions(text, all).map(({ id }) => id);

describe('findMentions', () => {
  it.each([
    ['@Ana Lima, veja', ['Ana Lima']],
    ['@ana veja', ['Ana']],
    ['oi @BRUNO.', ['Bruno Costa']],
    ['@analise e @Análise', ['Análise']],
    // Two people have this first name.
    ['@Davi', []],
    ['@davi souza', ['Davi Souza']],
    // Part of another word, and an address.
    ['@Anabela', []],
    ['contato@ana', []],
    ['sem ninguém', []],
    ['@@bruno @bruno', ['Bruno Costa']],
  ])('%s', (text, names) => {
    expect(called(text)).toEqual(names);
  });

  it('ignores an empty name', () => {
    expect(findMentions('@ oi', [{ id: '1', name: '' }])).toEqual([]);
  });
});
