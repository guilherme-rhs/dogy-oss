import * as Y from 'yjs';
import { TiptapTransformer } from '@hocuspocus/transformer';
import { ImportService } from './import.service';
import { EventName } from '../../../common/events/event.contants';

// The first import waits for the conversion process to start.
jest.setTimeout(60_000);

// ESM only, which Jest does not transform here
jest.mock('@sindresorhus/slugify', () => ({ default: (text: string) => text }));

const USER_ID = '019a5000-0000-7000-8000-000000000001';
const WORKSPACE_ID = '019a5000-0000-7000-8000-000000000002';
const SPACE_ID = '019a5000-0000-7000-8000-000000000003';
const PAGE_ID = '019a5000-0000-7000-8000-000000000004';
const BLOCK_SOURCE = '<div class="card">\n  <b>héllo</b>\n</div>';

const MARKDOWN = [
  '# Imported',
  '',
  'Intro',
  '',
  '```html-block',
  BLOCK_SOURCE,
  '```',
].join('\n');

function uploadFile(filename: string, content: string) {
  return Promise.resolve({
    filename,
    file: { truncated: false },
    toBuffer: async () => Buffer.from(content),
  } as any);
}

function buildService(opts: {
  role: string;
  enabled?: boolean;
  disabledOnServer?: boolean;
  deactivatedAt?: Date;
  deletedAt?: Date;
}) {
  const events: string[] = [];
  const insertedRows: any[] = [];
  const insertedTables: string[] = [];
  const trx = {
    insertInto: (table: string) => ({
      values: (row: any) => ({
        returning: () => ({
          executeTakeFirstOrThrow: async () => {
            insertedTables.push(table);
            insertedRows.push(row);
            return { id: PAGE_ID };
          },
        }),
      }),
    }),
  };
  const pageRepo = {
    insertPage: jest.fn(async (page: any, _trx?: unknown) => ({
      id: PAGE_ID,
      ...page,
    })),
    findById: jest.fn(async (id: string, _opts?: unknown) => ({
      id,
      title: insertedRows[0]?.title,
    })),
  };
  // only the position lookup and the transaction the import service runs
  const db = {
    selectFrom: () => ({
      select: () => ({
        where: () => ({
          orderBy: () => ({
            limit: () => ({
              where: () => ({ executeTakeFirst: async () => undefined }),
            }),
          }),
        }),
      }),
    }),
    transaction: () => ({
      execute: async (callback: any) => {
        const result = await callback(trx);
        events.push('commit');
        return result;
      },
    }),
  };
  const workspaceRepo = {
    findById: jest.fn(async () => ({
      id: WORKSPACE_ID,
      plan: null,
      settings: {
        htmlBlocks: {
          enabled: opts.enabled ?? true,
        },
      },
    })),
  };
  const userRepo = {
    findById: jest.fn(async () => ({
      id: USER_ID,
      role: opts.role,
      deactivatedAt: opts.deactivatedAt ?? null,
      deletedAt: opts.deletedAt ?? null,
    })),
  };
  const htmlBlockRepo = { insertMany: jest.fn(async () => undefined) };
  const eventEmitter = {
    emit: jest.fn((_event: string, _payload: unknown) => events.push('emit')),
  };
  const service = new ImportService(
    pageRepo as any,
    {} as any,
    db as any,
    {} as any,
    htmlBlockRepo as any,
    eventEmitter as any,
  );
  return {
    service,
    trx,
    events,
    insertedRows,
    insertedTables,
    pageRepo,
    workspaceRepo,
    userRepo,
    htmlBlockRepo,
    eventEmitter,
  };
}

function findNodes(json: any, type: string): any[] {
  return [
    ...(json?.type === type ? [json] : []),
    ...(json?.content ?? []).flatMap((child: any) => findNodes(child, type)),
  ];
}

describe('ImportService html blocks', () => {
  it('drops an htmlBlock element that arrives in the imported file', async () => {
    const { service, pageRepo, htmlBlockRepo } = buildService({
      role: 'owner',
    });
    const html =
      '<h1>Foreign</h1><p>Before</p>' +
      '<div data-type="htmlBlock" data-html-block-id="019a5000-0000-7000-8000-0000000000ff"></div>';

    await service.importPage(
      uploadFile('foreign.html', html),
      USER_ID,
      SPACE_ID,
      WORKSPACE_ID,
    );

    const [inserted] = pageRepo.insertPage.mock.calls[0];
    expect(findNodes(inserted.content, 'htmlBlock')).toEqual([]);
    expect(inserted.textContent).toContain('Before');
    expect(htmlBlockRepo.insertMany).not.toHaveBeenCalled();
  });

  it.each([
    ['an owner', { role: 'owner' }],
    [
      'an owner when the workspace switch is off',
      { role: 'owner', enabled: false },
    ],
    [
      'an owner when disabled on the server',
      { role: 'owner', disabledOnServer: true },
    ],
    ['a deactivated owner', { role: 'owner', deactivatedAt: new Date() }],
    ['a deleted owner', { role: 'owner', deletedAt: new Date() }],
  ])('keeps html code and inserts no block for %s', async (_label, opts) => {
    const { service, events, pageRepo, htmlBlockRepo, eventEmitter } =
      buildService(opts);

    await service.importPage(
      uploadFile('imported.md', MARKDOWN),
      USER_ID,
      SPACE_ID,
      WORKSPACE_ID,
    );

    const [inserted, insertTrx] = pageRepo.insertPage.mock.calls[0];
    expect(insertTrx).toBeUndefined();
    expect(findNodes(inserted.content, 'htmlBlock')).toEqual([]);
    const codeBlocks = findNodes(inserted.content, 'codeBlock');
    expect(codeBlocks.map((n) => n.attrs.language)).toEqual(['html']);
    expect(codeBlocks[0].content[0].text).toBe(BLOCK_SOURCE);
    expect(htmlBlockRepo.insertMany).not.toHaveBeenCalled();
    expect(eventEmitter.emit).not.toHaveBeenCalled();
    expect(events).toEqual([]);
  });
});
