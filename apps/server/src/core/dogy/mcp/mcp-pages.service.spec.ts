import type { JSONContent } from '@tiptap/core';
import { assertFits } from './mcp-pages.service';

const list = (items: number): JSONContent => ({
  type: 'doc',
  content: [
    {
      type: 'bulletList',
      content: Array.from({ length: items }, () => ({
        type: 'listItem',
        content: [
          { type: 'paragraph', content: [{ type: 'text', text: 'a' }] },
        ],
      })),
    },
  ],
});

describe('assertFits', () => {
  it('accepts the long pages that people really write', () => {
    expect(() => assertFits(list(5_000))).not.toThrow();
    expect(() => assertFits(list(5_000), list(5_000))).not.toThrow();
  });

  it('refuses what would stop the server for everybody', () => {
    expect(() => assertFits(list(20_000))).toThrow('grande demais');
  });

  it('adds what the page already has to the new part', () => {
    expect(() => assertFits(list(12_000), list(12_000))).toThrow(
      'grande demais',
    );
  });
});
