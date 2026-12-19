import { createWriteStream, promises as fs } from 'fs';
import { pipeline } from 'node:stream/promises';
import { tmpdir } from 'os';
import { dirname, join } from 'path';
import * as Y from 'yjs';
import { TiptapTransformer } from '@hocuspocus/transformer';
import { FileImportTaskService } from './file-import-task.service';
import { ImportService } from './import.service';
import { ExportFormat } from '../../export/dto/export-dto';
import { ExportService } from '../../export/export.service';
import { extractZip } from '../utils/file.utils';

// The first import waits for the conversion process to start.
jest.setTimeout(60_000);

// ESM only, which Jest does not transform here
jest.mock('@sindresorhus/slugify', () => ({ default: (text: string) => text }));
jest.mock('p-limit', () => jest.fn());

const USER_ID = '019a5000-0000-7000-8000-000000000011';
const WORKSPACE_ID = '019a5000-0000-7000-8000-000000000012';
const SPACE_ID = '019a5000-0000-7000-8000-000000000013';

const FILES = {
  'Alpha.md': '# Alpha\n\n```html-block\n<p>alpha</p>\n```\n',
  'Beta.md': [
    '# Beta',
    '',
    '```html-block',
    '<p>beta one</p>',
    '```',
    '',
    '```html-block',
    '<p>beta two</p>',
    '```',
  ].join('\n'),
};

function findNodes(json: any, type: string): any[] {
  return [
    ...(json?.type === type ? [json] : []),
    ...(json?.content ?? []).flatMap((child: any) => findNodes(child, type)),
  ];
}

async function buildService(
  role: string,
  deactivatedAt: Date | null = null,
  files: Record<string, string> = FILES,
) {
  const extractDir = await fs.mkdtemp(join(tmpdir(), 'zip-import-'));
  for (const [name, content] of Object.entries(files)) {
    await fs.mkdir(dirname(join(extractDir, name)), { recursive: true });
    await fs.writeFile(join(extractDir, name), content);
  }

  const writes: string[] = [];
  const insertedPages: any[] = [];
  const trx = {
    insertInto: (table: string) => ({
      values: (row: any) => ({
        execute: async () => {
          writes.push(table);
          insertedPages.push(row);
        },
      }),
    }),
  };
  // only the space lookup and the transaction the generic import runs
  const db = {
    selectFrom: () => ({
      select: () => ({
        where: () => ({ executeTakeFirst: async () => ({ slug: 'general' }) }),
      }),
    }),
    transaction: () => ({ execute: (callback: any) => callback(trx) }),
  };
  const userRepo = {
    findById: jest.fn(async () => ({
      id: USER_ID,
      role,
      deactivatedAt,
      deletedAt: null,
    })),
  };
  const importService = new ImportService(
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
    {} as any,
  );
  const htmlBlockRepo = {
    insertMany: jest.fn(async (rows: any[], _trx?: unknown) => {
      writes.push(`htmlBlocks x${rows.length}`);
    }),
  };
  const service = new FileImportTaskService(
    {} as any,
    importService,
    { nextPagePosition: async () => 'a0' } as any,
    { insertBacklink: jest.fn() } as any,
    db as any,
    { uploadAll: async () => undefined } as any,
    { emit: jest.fn() } as any,
    { logBatchWithContext: jest.fn() } as any,
    htmlBlockRepo as any,
  );
  const fileTask = {
    id: 'file-task-1',
    source: 'generic',
    spaceId: SPACE_ID,
    workspaceId: WORKSPACE_ID,
    creatorId: USER_ID,
  } as any;

  return {
    service,
    db,
    extractDir,
    fileTask,
    trx,
    writes,
    insertedPages,
    userRepo,
    htmlBlockRepo,
  };
}

describe('FileImportTaskService html blocks', () => {
  let extractDir: string | undefined;

  afterEach(async () => {
    if (extractDir) await fs.rm(extractDir, { recursive: true, force: true });
    extractDir = undefined;
  });

  it('keeps the exact file as code, and unrelated HTML as a page', async () => {
    const href = 'HTML%20blocks/html-block-1.html';
    const ctx = await buildService('owner', new Date(), {
      'Notes.md': `# Notes\n\n[html-block-1.html](${href})`,
      'HTML blocks/html-block-1.html': '<p>One\nTwo</p>\n',
      'Other.html': '<h1>Other</h1>',
      // an export made before the rename to Dogy
      'docmost-metadata.json': JSON.stringify({
        source: 'docmost',
        pages: {
          'Notes.md': { htmlBlocks: [{ href }, { href: 'Other.html' }] },
          'Other.html': {},
        },
      }),
    });
    extractDir = ctx.extractDir;
    await ctx.service.processGenericImport({
      extractDir,
      fileTask: ctx.fileTask,
    });
    expect(ctx.insertedPages.map((page) => page.title)).toEqual([
      'Notes',
      'Other',
    ]);
    const [code] = findNodes(ctx.insertedPages[0].content, 'codeBlock');
    expect(code.attrs.language).toBe('html');
    expect(code.content[0].text).toBe('<p>One\nTwo</p>\n');
    expect(
      ctx.htmlBlockRepo.insertMany.mock.calls.flatMap(([rows]) => rows),
    ).toEqual([]);
  });

  it('rejects a linked HTML file over 2 MB before importing the page', async () => {
    const href = 'HTML%20blocks/html-block-1.html';
    const source = 'é'.repeat(1024 * 1024) + '!';
    const ctx = await buildService('owner', null, {
      'Page.md': `# Page\n\n[html-block-1.html](${href})`,
      'HTML blocks/html-block-1.html': source,
      'dogy-metadata.json': JSON.stringify({
        source: 'dogy',
        pages: { 'Page.md': { htmlBlocks: [{ href }] } },
      }),
    });
    extractDir = ctx.extractDir;
    await expect(
      ctx.service.processGenericImport({ extractDir, fileTask: ctx.fileTask }),
    ).rejects.toThrow('HTML is larger than 2 MB');
    expect(ctx.insertedPages).toHaveLength(0);
    expect(ctx.htmlBlockRepo.insertMany).not.toHaveBeenCalled();
  });

  it.each([['a deactivated owner', 'owner', new Date()]])(
    'keeps html code and inserts no block for %s',
    async (_label, role, deactivatedAt) => {
      const ctx = await buildService(role, deactivatedAt);
      extractDir = ctx.extractDir;

      await ctx.service.processGenericImport({
        extractDir,
        fileTask: ctx.fileTask,
      });

      expect(ctx.insertedPages).toHaveLength(2);
      for (const page of ctx.insertedPages) {
        expect(findNodes(page.content, 'htmlBlock')).toEqual([]);
        const languages = findNodes(page.content, 'codeBlock').map(
          (n) => n.attrs.language,
        );
        expect(languages.length).toBeGreaterThan(0);
        expect(languages.every((language) => language === 'html')).toBe(true);
      }
      expect(
        ctx.htmlBlockRepo.insertMany.mock.calls.flatMap(([rows]) => rows),
      ).toEqual([]);
    },
  );
});
