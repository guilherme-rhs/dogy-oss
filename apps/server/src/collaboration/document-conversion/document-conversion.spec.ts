import { BadRequestException } from '@nestjs/common';
import { createServer } from 'node:http';
import { AddressInfo } from 'node:net';
import { PageService } from '../../core/page/services/page.service';
import {
  ConversionPool,
  convertDocument,
  convertFile,
  pageToText,
} from './document-conversion';
import { jsonToMarkdown } from '../collaboration.util';

const MALFORMED = '*a **b _c '.repeat(18_000);

const options = {
  size: 1,
  limitMs: 20_000,
  waitingPerPerson: 20,
  waiting: 20,
};

describe('document conversion', () => {
  jest.setTimeout(60_000);

  // Loads the worker, so that the tests measure only the conversion.
  beforeAll(() => 
    convertDocument({ kind: 'markdown-to-json', input: 'a' }, 'a'));

  it('answers other requests while a malformed text is converted, and refuses it', async () => {
    expect(MALFORMED).toHaveLength(180_000);
    const server = createServer((_, response) => response.end('ok'));
    await new Promise<void>((resolve) =>
      server.listen(0, '127.0.0.1', resolve),
    );
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;

    const startedAt = Date.now();
    let error: Error;
    const conversion = PageService.prototype
      .parseProsemirrorContent(MALFORMED, 'markdown')
      .catch((reason) => (error = reason));

    const waits: number[] = [];
    while (!error) {
      const askedAt = Date.now();
      expect(await (await fetch(url)).text()).toBe('ok');
      waits.push(Date.now() - askedAt);
      await new Promise((resolve) => setTimeout(resolve, 50));
    }
    await conversion;
    server.close();

    expect(error).toBeInstanceOf(BadRequestException);
    expect(Date.now() - startedAt).toBeLessThan(8_000);
    expect(waits.length).toBeGreaterThan(20);
    expect(Math.max(...waits)).toBeLessThan(1_000);
  });

  it.each([
    ['nested without an end', '<b>x'.repeat(25_000)],
    ['with too many elements', '<p>a</p>'.repeat(200_000)],
  ])('refuses the import of HTML %s and goes on', async (_, input) => {
    const page = { format: 'html', spaceId: 'space' } as const;
    await expect(
      convertFile({ kind: 'import-page', input, page }, 'a'),
    ).rejects.toBeInstanceOf(BadRequestException);

    const next = await convertFile(
      { kind: 'import-page', input: '<h1>Oi</h1><p>tudo</p>', page },
      'a',
    );
    expect(next).toMatchObject({ title: 'Oi', textContent: 'tudo' });
  });

  it('keeps converting after it ended a slow one', async () => {
    const doc = await PageService.prototype.parseProsemirrorContent(
      '# Título\n\nTexto **forte**',
      'markdown',
    );
    expect(doc.content.map(({ type }) => type)).toEqual([
      'heading',
      'paragraph',
    ]);
  });

  it('refuses a new text when too many wait', async () => {
    const pool = new ConversionPool({ ...options, waiting: 1 });
    const first = pool.convert({ kind: 'markdown-to-html', input: '*a*' }, 'a');
    const second = pool.convert({ kind: 'markdown-to-html', input: '*b*' }, 'b');
    await expect(
      pool.convert({ kind: 'markdown-to-html', input: '*c*' }, 'c'),
    ).rejects.toThrow('Tente de novo');
    expect((await first).trim()).toBe('<p><em>a</em></p>');
    expect((await second).trim()).toBe('<p><em>b</em></p>');
  });

  it('does not make a person wait behind the texts of another one', async () => {
    const pool = new ConversionPool({ ...options, waitingPerPerson: 3 });
    const order: string[] = [];
    const ask = (who: string, name: string) =>
      pool
        .convert({ kind: 'markdown-to-html', input: 'a' }, who)
        .then(() => order.push(name));
    const all = ['ana1', 'ana2', 'ana3', 'ana4'].map((n) => ask('ana', n));
    await expect(ask('ana', 'ana5')).rejects.toThrow('Tente de novo');
    all.push(ask('bia', 'bia1'));
    await Promise.all(all);
    expect(order.indexOf('bia1')).toBeLessThanOrEqual(2);
  });

  it('gives each person one conversion at a time', async () => {
    const pool = new ConversionPool({ ...options, size: 2, limitMs: 2_000 });
    const slow = [1, 2].map(() =>
      pool
        .convert({ kind: 'markdown-to-html', input: MALFORMED }, 'ana')
        .catch((error) => error),
    );
    await pool.convert({ kind: 'markdown-to-html', input: 'a' }, 'bia');
    const first = await Promise.race([
      slow[1],
      pool.convert({ kind: 'markdown-to-html', input: 'a' }, 'bia'),
    ]);
    expect(first).toContain('<p>a</p>');
    await Promise.all(slow);
  });

  it('writes a page as the same text as before', async () => {
    const doc = await PageService.prototype.parseProsemirrorContent(
      '# T\n\n- a\n- **b**\n\n| x | y |\n|---|---|\n| 1 | 2 |',
      'markdown',
    );
    expect(await pageToText(doc, 'markdown', 'a')).toBe(jsonToMarkdown(doc));
  });

  it('outlives a process without memory', async () => {
    const pool = new ConversionPool(options);
    const item = {
      type: 'listItem',
      content: [{ type: 'paragraph', content: [{ type: 'text', text: 'a' }] }],
    };
    const huge = JSON.stringify({
      type: 'doc',
      content: [{ type: 'bulletList', content: Array(900_000).fill(item) }],
    });
    await expect(
      pool.convert({ kind: 'json-to-markdown', input: huge }, 'a'),
    ).rejects.toThrow('grande demais para virar texto');
    expect(
      await pool.convert({ kind: 'markdown-to-html', input: 'a' }, 'a'),
    ).toContain('<p>a</p>');
  });
});
