import { toPrefixQuery } from './search.service';

describe('toPrefixQuery', () => {
  it.each([
    ['pedido', 'pedido:*'],
    ['pedido pronto', 'pedido&pronto:*'],
    ["' OR", 'OR:*'],
    ["d'água", 'd&água:*'],
    ['a:b\\c', 'a&b&c:*'],
    // f_unaccent turns these letters into an apostrophe.
    ['\u0149a \u02bcb', 'a&b:*'],
  ])('makes %j safe for to_tsquery', (text, query) => {
    expect(toPrefixQuery(text)).toBe(query);
  });

  it.each(['', "'", '\u2019', '&&&', '(((', '<->', '\u02bc'])(
    'has nothing to search in %j',
    (text) => expect(toPrefixQuery(text)).toBe(''),
  );
});
