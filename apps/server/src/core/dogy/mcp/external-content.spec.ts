import type { JSONContent } from '@tiptap/core';
import { markdownToHtml } from '@dogy/editor-ext';
import {
  htmlToJson,
  tiptapExtensions,
} from '../../../collaboration/collaboration.util';
import { getDocumentSchema } from '../../../common/helpers/prosemirror/schema';
import { withoutExternalContent } from './external-content';

const schema = getDocumentSchema(tiptapExtensions);
const options = { appUrl: 'http://localhost:3400', userId: 'dono' };
const HOST = 'mal.example';

async function fromMarkdown(markdown: string, current?: JSONContent) {
  const json = htmlToJson(await markdownToHtml(markdown), tiptapExtensions);
  const clean = withoutExternalContent(json, { ...options, current });
  schema.nodeFromJSON(clean).check();
  return clean;
}

function all(node: JSONContent): JSONContent[] {
  return [node, ...(node.content ?? []).flatMap(all)];
}

/** What is left of the other site outside of links that need a click. */
const loaded = (doc: JSONContent) =>
  all(doc)
    .map(({ type, attrs, marks }) => ({
      type,
      attrs,
      marks: marks?.filter((mark) => mark.type !== 'link'),
    }))
    .filter((node) => JSON.stringify(node).includes(HOST));

const links = (doc: JSONContent) =>
  all(doc).flatMap(({ marks }) =>
    (marks ?? []).filter(({ type }) => type === 'link').map((m) => m.attrs.href),
  );

describe('withoutExternalContent', () => {
  it.each([
    ['an image', `![foto](https://${HOST}/a?d=1)`],
    ['an image without a scheme', `<img src="//${HOST}/a">`],
    ['an image with a backslash', `<img src="/\\${HOST}/a">`],
    ['an image with a line break', `<img src="ht&#10;tps://${HOST}/a">`],
    ['an image in a quote', `> ![q](https://${HOST}/a)`],
    ['an image in a list', `- ![l](https://${HOST}/a)`],
    ['an image in a table', `| a |\n|-|\n| ![t](https://${HOST}/a) |`],
    ['an image in a callout', `:::info\n![c](https://${HOST}/a)\n:::`],
    [
      'a YouTube frame',
      `<div data-youtube-video><iframe src="https://${HOST}/a"></iframe></div>`,
    ],
    ['a video', `<video src="https://${HOST}/a"></video>`],
    [
      'an embed',
      `<div data-type="embed" data-src="https://${HOST}/a" data-provider="iframe"></div>`,
    ],
    ['a diagram', `<div data-type="drawio" data-src="https://${HOST}/a"></div>`],
    [
      'a drawing',
      `<div data-type="excalidraw" data-src="https://${HOST}/a"></div>`,
    ],
  ])('turns %s into a link', async (_name, markdown) => {
    const doc = await fromMarkdown(markdown);
    expect(loaded(doc)).toEqual([]);
    expect(links(doc)).toEqual([expect.stringContaining(`//${HOST}/a`)]);
  });

  // Each one is a path of the Dogy or another site, as the page that shows it.
  it.each([
    `https:${HOST}/../files/a`,
    `https:/${HOST}/files/a`,
    `http:${HOST}/files/a`,
    `\\\\${HOST}/files/a`,
    `/\t/${HOST}/files/a`,
    `/.//${HOST}/files/a`,
    `/x/..//${HOST}/files/a`,
    `files/../${HOST}/a`,
    `/files/../${HOST}/a`,
    `/files/%2e%2e//${HOST}/a`,
  ])('does not keep the image %j', (src) => {
    const doc = withoutExternalContent(
      { type: 'doc', content: [{ type: 'image', attrs: { src } }] },
      options,
    );
    expect(doc.content[0].type).toBe('paragraph');
    expect(loaded(doc)).toEqual([]);
  });

  it.each([
    ['/api/files/1/../2/a.png?t=1', '/api/files/2/a.png?t=1'],
    ['http://localhost:3400/files/1/a.png', '/files/1/a.png'],
    ['http:localhost:3400/files/1/a.png', '/files/1/a.png'],
  ])('saves %j as the browser reads it', (src, saved) => {
    const image = { type: 'image', attrs: { src } };
    expect(withoutExternalContent(image, options).attrs.src).toBe(saved);
    const gallery = { type: 'gallery', attrs: { items: [{ url: src }] } };
    expect(withoutExternalContent(gallery, options).attrs.items).toEqual([
      { url: saved },
    ]);
  });

  it.each(['iframe', 'audio', 'object', 'script'])(
    'leaves nothing of a bare %s',
    async (tag) => {
      const doc = await fromMarkdown(
        `antes\n\n<${tag} src="https://${HOST}/a" data="https://${HOST}/a"></${tag}>`,
      );
      expect(loaded(doc)).toEqual([]);
    },
  );

  // Walks the real schema, so a new kind of block cannot be forgotten.
  it('turns every block that holds an address into a link', () => {
    const address = `https://${HOST}/a`;
    const tested: string[] = [];
    for (const type of Object.values(schema.nodes)) {
      for (const name of Object.keys(type.spec.attrs ?? {})) {
        if (!/src|url|image|icon$|items/i.test(name)) continue;
        const value = name === 'items' ? [{ webUrl: address }] : address;
        const node = { type: type.name, attrs: { [name]: value } };
        const clean = withoutExternalContent(node, options);
        expect([type.name, name, loaded(clean)]).toEqual([
          type.name,
          name,
          [],
        ]);
        expect(clean.type).toBe(type.isInline ? 'text' : 'paragraph');
        tested.push(type.name);
      }
    }
    expect(tested).toEqual(
      expect.arrayContaining([
        'image',
        'video',
        'audio',
        'pdf',
        'embed',
        'youtube',
        'attachment',
        'linkCard',
        'linkMention',
      ]),
    );
  });

  it('keeps the files of the Dogy', async () => {
    const doc = await fromMarkdown(
      '![a](/api/files/1/a.png)\n\n![b](http://localhost:3400/api/files/1/b.png)',
    );
    expect(all(doc).filter(({ type }) => type === 'image')).toHaveLength(2);
    const drawing = {
      type: 'drawio',
      attrs: { src: 'data:image/svg+xml;base64,AAAA' },
    };
    expect(withoutExternalContent(drawing, options)).toEqual(drawing);
  });

  it('removes a frame with a script or a page inside the address', async () => {
    for (const src of ['javascript:alert(1)', 'data:text/html,oi']) {
      const doc = withoutExternalContent(
        { type: 'embed', attrs: { src } },
        options,
      );
      expect(doc).toEqual({
        type: 'paragraph',
        content: [{ type: 'text', text: 'Conteúdo externo removido' }],
      });
    }
  });

  it('keeps what the page already had, and nothing else', async () => {
    const mine = {
      type: 'doc',
      content: [{ type: 'image', attrs: { src: 'https://meu.example/a.png' } }],
    };
    const doc = await fromMarkdown(
      `![a](https://meu.example/a.png)\n\n![b](https://meu.example/b.png)`,
      mine,
    );
    expect(JSON.stringify(all(doc).filter(({ type }) => type === 'image'))).toMatch(
      /^(?!.*b\.png).*a\.png/,
    );
    expect(links(doc)).toEqual(['https://meu.example/b.png']);
  });

  it('removes a colour or width that hides an address', async () => {
    const bad = `red;background:url(https://${HOST}/x)`;
    const doc = await fromMarkdown(
      `<p><mark data-color="${bad}">a</mark><span data-text-color="${bad}">b</span><mark data-color="#ffee00">c</mark></p>`,
    );
    expect(loaded(doc)).toEqual([]);
    expect(JSON.stringify(doc)).toContain('#ffee00');
    expect(
      withoutExternalContent(
        { type: 'column', attrs: { width: bad, backgroundColor: bad } },
        options,
      ).attrs,
    ).toEqual({ width: null, backgroundColor: null });
  });

  it('signs a new mention with the owner of the token', () => {
    const mention = (id: string, creatorId: string) => ({
      type: 'mention',
      attrs: { id, entityType: 'user', entityId: 'ana', creatorId },
    });
    const doc = withoutExternalContent(
      { type: 'doc', content: [mention('1', 'outro'), mention('2', 'outro')] },
      { ...options, current: { type: 'doc', content: [mention('1', 'bia')] } },
    );
    expect(doc.content.map(({ attrs }) => attrs.creatorId)).toEqual([
      'bia',
      'dono',
    ]);
  });
});
