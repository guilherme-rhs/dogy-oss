import { findMentions, plainName } from './mentions';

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

  it('calls the person when an agent has the same name', () => {
    const person = { id: 'p', name: 'Bruno Costa', isAgent: false };
    const agent = { id: 'a', name: 'bruno costa', isAgent: true };
    expect(findMentions('@Bruno Costa', [agent, person])).toEqual([person]);
    expect(findMentions('@Bruno Costa', [agent])).toEqual([agent]);
  });

  it('compares names without accents, capitals or extra spaces', () => {
    expect(plainName('  ANA   Júlia ')).toBe('ana julia');
  });

  it('ignores an empty name', () => {
    expect(findMentions('@ oi', [{ id: '1', name: '' }])).toEqual([]);
  });
});
