import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { jsonToNode } from '../../collaboration/collaboration.util';
import { convertFile } from '../../collaboration/document-conversion/document-conversion';
import { ExportFormat } from './dto/export-dto';
import { HtmlBlock, Page } from '@dogy/db/types/entity.types';
import { InjectKysely } from 'nestjs-kysely';
import { KyselyDB } from '@dogy/db/types/kysely.types';
import * as JSZip from 'jszip';
import { StorageService } from '../storage/storage.service';
import {
  buildTree,
  computeLocalPath,
  getExportExtension,
  getHtmlBlockFolder,
  getPageTitle,
  getSafePageTitle,
  PageExportTree,
  replaceInternalLinks,
  updateAttachmentUrlsToLocalPaths,
} from './utils';
import {
  ExportHtmlBlock,
  ExportMetadata,
  ExportPageMetadata,
} from '../../common/helpers/types/export-metadata.types';
import { PageRepo } from '@dogy/db/repos/page/page.repo';
import { PagePermissionRepo } from '@dogy/db/repos/page/page-permission.repo';
import { SpaceMemberRepo } from '@dogy/db/repos/space/space-member.repo';
import { UserRepo } from '@dogy/db/repos/user/user.repo';
import { HtmlBlockRepo } from '@dogy/db/repos/html-block/html-block.repo';
import { Node } from '@tiptap/pm/model';
import { EditorState } from '@tiptap/pm/state';
import slugify from '@sindresorhus/slugify';
// eslint-disable-next-line @typescript-eslint/no-require-imports
const packageJson = require('../../../package.json');
import { DomainService } from '../environment/domain.service';
import {
  getAttachmentIds,
  getProsemirrorContent,
  updateUserMentionLabels,
} from '../../common/helpers/prosemirror/utils';
import {
  getHtmlBlockIds,
  mapHtmlBlocks,
} from '../../common/helpers/prosemirror/html-block.utils';
import { validate as isValidUUID } from 'uuid';
import { Readable } from 'node:stream';

type AllowedAttachment = { id: string; fileName: string; filePath: string };
type HtmlBlocks = Map<string, Pick<HtmlBlock, 'pageId' | 'content'>>;

@Injectable()
export class ExportService {
  private readonly logger = new Logger(ExportService.name);

  constructor(
    private readonly pageRepo: PageRepo,
    private readonly pagePermissionRepo: PagePermissionRepo,
    @InjectKysely() private readonly db: KyselyDB,
    private readonly storageService: StorageService,
    private readonly domainService: DomainService,
    private readonly spaceMemberRepo: SpaceMemberRepo,
    private readonly userRepo: UserRepo,
    private readonly htmlBlockRepo: HtmlBlockRepo,
  ) {}

  async exportPage(format: string, page: Page, userId = '') {
    const titleNode = {
      type: 'heading',
      attrs: { level: 1 },
      content: [{ type: 'text', text: getPageTitle(page.title) }],
    };

    const doc = getProsemirrorContent(page.content);
    const prosemirrorJson = page.title
      ? { ...doc, content: [titleNode, ...(doc.content ?? [])] }
      : doc;

    const convert = (kind: 'export-html' | 'export-markdown') =>
      convertFile({ kind, input: JSON.stringify(prosemirrorJson) }, userId).catch(
        (err) => {
          if (!(err instanceof BadRequestException)) throw err;
          // Without the name nobody finds which page stopped the export.
          throw new BadRequestException(
            `"${getPageTitle(page.title)}": ${err.message}`,
          );
        },
      );

    if (format === ExportFormat.HTML) {
      return `<!DOCTYPE html>
      <html>
        <head>
         <title>${getPageTitle(page.title)}</title>
        </head>
        <body>${await convert('export-html')}</body>
      </html>`;
    }

    if (format === ExportFormat.Markdown) {
      return convert('export-markdown');
    }

    return;
  }

  async exportPages(
    pageId: string,
    format: string,
    includeAttachments: boolean,
    includeChildren: boolean,
    userId?: string,
    ignorePermissions = false,
  ) {
    let pages: Page[];

    if (includeChildren) {
      //@ts-ignore
      pages = await this.pageRepo.getPageAndDescendants(pageId, {
        includeContent: false,
      });
    } else {
      // Only fetch the single page when includeChildren is false
      const page = await this.pageRepo.findById(pageId, {
        includeContent: true,
      });
      if (page) {
        pages = [page];
      }
    }

    if (!pages || pages.length === 0) {
      throw new BadRequestException('No pages to export');
    }

    if (!ignorePermissions && userId) {
      pages = await this.filterPagesForExport(
        pages,
        pageId,
        userId,
        pages[0].spaceId,
      );
      if (pages.length === 0) {
        throw new BadRequestException('No accessible pages to export');
      }
    }

    const parentPageIndex = pages.findIndex((obj) => obj.id === pageId);

    //After filtering by permissions, if the root page itself is not accessible to the user, findIndex returns -1
    if (parentPageIndex === -1) {
      throw new BadRequestException('Root page is not accessible');
    }
    // set to null to make export of pages with parentId work
    pages[parentPageIndex].parentPageId = null;

    const baseUrl = this.domainService.getUrl();
    const { htmlBlocks, attachmentIds } = await this.readReferences(pages);
    const isSinglePage =
      pages.length === 1 && !includeAttachments && htmlBlocks.size === 0;

    if (isSinglePage) {
      let content = await this.turnPageMentionsToLinks(
        getProsemirrorContent(pages[0].content),
        pages[0].workspaceId,
        baseUrl,
        userId,
        ignorePermissions,
      );
      content = await this.applyCurrentUserNames(content, pages[0].workspaceId);
      const pageContent = await this.exportPage(format, {
        ...pages[0],
        content: mapHtmlBlocks(content, () => null),
      }, userId);
      return { type: 'file' as const, content: pageContent, page: pages[0] };
    }

    const tree = buildTree(pages as Page[]);

    const zip = new JSZip();
    await this.zipPages(
      tree,
      format,
      zip,
      includeAttachments,
      baseUrl,
      htmlBlocks,
      attachmentIds,
      userId,
      ignorePermissions,
    );

    const zipFile = zip.generateNodeStream({
      type: 'nodebuffer',
      streamFiles: true,
      compression: 'DEFLATE',
    });

    return { type: 'zip' as const, stream: zipFile, page: pages[0] };
  }

  async exportSpace(
    spaceId: string,
    format: string,
    includeAttachments: boolean,
    userId?: string,
    ignorePermissions = false,
  ) {
    const space = await this.db
      .selectFrom('spaces')
      .select(['id', 'name'])
      .where('id', '=', spaceId)
      .executeTakeFirst();

    if (!space) {
      throw new NotFoundException('Space not found');
    }

    let pages = await this.db
      .selectFrom('pages')
      .select([
        'pages.id',
        'pages.slugId',
        'pages.title',
        'pages.icon',
        'pages.position',
        'pages.parentPageId',
        'pages.spaceId',
        'pages.workspaceId',
        'pages.createdAt',
        'pages.updatedAt',
      ])
      .where('spaceId', '=', spaceId)
      .where('deletedAt', 'is', null)
      .execute();

    if (!ignorePermissions && userId) {
      pages = await this.filterPagesForExport(
        pages as Page[],
        null,
        userId,
        spaceId,
      );
      if (pages.length === 0) {
        throw new BadRequestException('No accessible pages to export');
      }
    }

    const tree = buildTree(pages as Page[]);
    const { htmlBlocks, attachmentIds } = await this.readReferences(
      pages as Page[],
    );

    const baseUrl = this.domainService.getUrl();
    const zip = new JSZip();

    await this.zipPages(
      tree,
      format,
      zip,
      includeAttachments,
      baseUrl,
      htmlBlocks,
      attachmentIds,
      userId,
      ignorePermissions,
    );

    const zipFile = zip.generateNodeStream({
      type: 'nodebuffer',
      streamFiles: true,
      compression: 'DEFLATE',
    });

    const fileName = `${space.name}-space-export.zip`;
    return {
      fileStream: zipFile,
      fileName,
      spaceName: space.name,
    };
  }

  async zipPages(
    tree: PageExportTree,
    format: string,
    zip: JSZip,
    includeAttachments: boolean,
    baseUrl: string,
    htmlBlocks: HtmlBlocks,
    attachmentIds: Set<string>,
    userId?: string,
    ignorePermissions = false,
  ): Promise<void> {
    const slugIdToPath: Record<string, string> = {};
    const pageIdToFilePath: Record<string, string> = {};
    const pagesMetadata: Record<string, ExportPageMetadata> = {};
    const mentionNames = new Map<string, string | null>();

    computeLocalPath(tree, format, null, '', slugIdToPath);

    // Batch resolve attachments once for the whole export so we only run the
    // owning-page view check a single time, regardless of page count.
    const allowedAttachments = includeAttachments
      ? await this.resolveAccessibleAttachments(
          attachmentIds,
          Object.values(tree).flat()[0]?.spaceId,
          userId,
          ignorePermissions,
        )
      : new Map<string, AllowedAttachment>();

    const stack: { folder: JSZip; parentPageId: string | null }[] = [
      { folder: zip, parentPageId: null },
    ];

    while (stack.length > 0) {
      const { folder, parentPageId } = stack.pop();
      const children = tree[parentPageId] || [];
      const blockFolder = htmlBlocks.size ? getHtmlBlockFolder(children) : null;
      let blockNumber = 0;

      for (const page of children) {
        const childPages = tree[page.id] || [];

        let prosemirrorJson = await this.turnPageMentionsToLinks(
          await this.readContent(page),
          page.workspaceId,
          baseUrl,
          userId,
          ignorePermissions,
        );
        prosemirrorJson = await this.applyCurrentUserNames(
          prosemirrorJson,
          page.workspaceId,
          mentionNames,
        );
        const blockFiles: ExportHtmlBlock[] = [];
        prosemirrorJson = mapHtmlBlocks(
          prosemirrorJson,
          ({ htmlBlockId, width, height }) => {
            const block = htmlBlocks.get(htmlBlockId);
            if (!block || block.pageId !== page.id) return null;

            const name = `html-block-${++blockNumber}.html`;
            const href = `${encodeURIComponent(blockFolder)}/${name}`;
            folder.file(`${blockFolder}/${name}`, block.content);
            blockFiles.push({
              href,
              width: width ?? undefined,
              height: height ?? undefined,
            });
            return {
              type: 'paragraph',
              content: [
                {
                  type: 'text',
                  text: name,
                  marks: [{ type: 'link', attrs: { href, target: '_self' } }],
                },
              ],
            };
          },
        );

        const currentPagePath = slugIdToPath[page.slugId];

        let updatedJsonContent = replaceInternalLinks(
          prosemirrorJson,
          slugIdToPath,
          currentPagePath,
          baseUrl,
        );

        if (includeAttachments) {
          await this.zipAttachments(updatedJsonContent, folder, allowedAttachments);
          updatedJsonContent = updateAttachmentUrlsToLocalPaths(
            updatedJsonContent,
            allowedAttachments,
          );
        }

        const pageTitle = getSafePageTitle(page.title);
        const pageExportContent = await this.exportPage(format, {
          ...page,
          content: updatedJsonContent,
        }, userId);

        folder.file(
          `${pageTitle}${getExportExtension(format)}`,
          pageExportContent,
        );

        pageIdToFilePath[page.id] = currentPagePath;

        const parentPath = parentPageId ? pageIdToFilePath[parentPageId] : null;
        pagesMetadata[currentPagePath] = {
          pageId: page.id,
          slugId: page.slugId,
          icon: page.icon ?? null,
          position: page.position,
          parentPath,
          createdAt: page.createdAt?.toISOString() ?? new Date().toISOString(),
          updatedAt: page.updatedAt?.toISOString() ?? new Date().toISOString(),
          htmlBlocks: blockFiles.length ? blockFiles : undefined,
        };

        if (childPages.length > 0) {
          const pageFolder = folder.folder(pageTitle);
          stack.push({ folder: pageFolder, parentPageId: page.id });
        }
      }
    }

    const metadata: ExportMetadata = {
      exportedAt: new Date().toISOString(),
      source: 'dogy',
      version: packageJson.version,
      pages: pagesMetadata,
    };

    zip.file('dogy-metadata.json', JSON.stringify(metadata, null, 2));
  }

  // Only one page at a time stays in memory, however large the space is.
  private async readContent(page: Pick<Page, 'id' | 'content'>) {
    if (page.content !== undefined) return getProsemirrorContent(page.content);
    const row = await this.db
      .selectFrom('pages')
      .select('content')
      .where('id', '=', page.id)
      .executeTakeFirst();
    return getProsemirrorContent(row?.content);
  }

  async zipAttachments(
    prosemirrorJson: any,
    zip: JSZip,
    allowed: Map<string, AllowedAttachment>,
  ) {
    const attachmentIds = getAttachmentIds(prosemirrorJson);

    for (const id of attachmentIds) {
      const attachment = allowed.get(id);
      if (!attachment) continue;
      if (!(await this.storageService.exists(attachment.filePath))) {
        this.logger.warn(`Attachment ${attachment.id} is missing in the storage`);
        continue;
      }
      zip.file(
        `/files/${attachment.id}/${attachment.fileName}`,
        Readable.from(this.readAttachment(attachment), { objectMode: false }),
      );
    }
  }

  // Opens the file only when its turn in the ZIP comes.
  private async *readAttachment(attachment: AllowedAttachment) {
    try {
      yield* await this.storageService.readStream(attachment.filePath);
    } catch (err) {
      this.logger.warn(`Attachment export error ${attachment.id}`, err);
    }
  }

  private async resolveAccessibleAttachments(
    allAttachmentIds: Set<string>,
    spaceId: string | undefined,
    userId: string | undefined,
    ignorePermissions: boolean,
  ): Promise<Map<string, AllowedAttachment>> {
    if (allAttachmentIds.size === 0 || !spaceId) {
      return new Map();
    }

    const attachments = await this.db
      .selectFrom('attachments')
      .select(['id', 'fileName', 'filePath', 'pageId'])
      .where('id', 'in', [...allAttachmentIds])
      .where('spaceId', '=', spaceId)
      .execute();

    let visible = attachments;
    if (!ignorePermissions && userId) {
      const ownerPageIds = [
        ...new Set(
          attachments
            .map((a) => a.pageId)
            .filter((id): id is string => !!id),
        ),
      ];
      const accessible = ownerPageIds.length
        ? await this.pagePermissionRepo.filterAccessiblePageIds({
            pageIds: ownerPageIds,
            userId,
            spaceId,
          })
        : [];
      const accessibleSet = new Set(accessible);
      visible = attachments.filter(
        (a) => a.pageId && accessibleSet.has(a.pageId),
      );
    }

    return new Map(visible.map((a) => [a.id, a]));
  }

  private async readReferences(pages: Page[]) {
    const blockIds = new Set<string>();
    const attachmentIds = new Set<string>();
    for (const page of pages) {
      const content = await this.readContent(page);
      getHtmlBlockIds(content).forEach((id) => blockIds.add(id));
      getAttachmentIds(content).forEach((id) => attachmentIds.add(id));
    }
    return {
      attachmentIds,
      htmlBlocks: await this.getHtmlBlockContents([...blockIds], pages),
    };
  }

  private async getHtmlBlockContents(
    ids: string[],
    pages: Page[],
  ): Promise<HtmlBlocks> {
    if (ids.length === 0) return new Map();

    // only blocks owned by an exported page are included
    const pageIds = new Set(pages.map((page) => page.id));
    const blocks = await this.htmlBlockRepo.findByIds(
      ids,
      pages[0].workspaceId,
    );
    return new Map(
      blocks
        .filter((block) => pageIds.has(block.pageId))
        .map((block) => [block.id, block]),
    );
  }

  private applyCurrentUserNames(
    prosemirrorJson: any,
    workspaceId: string,
    names?: Map<string, string | null>,
  ) {
    return updateUserMentionLabels(prosemirrorJson, async (userIds) => {
      if (!names)
        return this.userRepo.findActiveNamesByIds(userIds, workspaceId);

      const key = (id: string) => `${workspaceId}:${id}`;
      const missing = userIds.filter((id) => !names.has(key(id)));
      if (missing.length) {
        const users = await this.userRepo.findActiveNamesByIds(
          missing,
          workspaceId,
        );
        for (const id of missing) names.set(key(id), null);
        for (const user of users) names.set(key(user.id), user.name);
      }
      return userIds.flatMap((id) => {
        const name = names.get(key(id));
        return name == null ? [] : [{ id, name }];
      });
    });
  }

  async turnPageMentionsToLinks(
    prosemirrorJson: any,
    workspaceId: string,
    baseUrl: string,
    userId?: string,
    ignorePermissions = false,
  ) {
    const doc = jsonToNode(prosemirrorJson);

    const pageMentionIds: string[] = [];

    doc.descendants((node: Node) => {
      if (node.type.name === 'mention' && node.attrs.entityType === 'page') {
        if (isValidUUID(node.attrs.entityId)) {
          pageMentionIds.push(node.attrs.entityId);
        }
      }
    });

    if (pageMentionIds.length < 1) {
      return prosemirrorJson;
    }

    let pages = await this.db
      .selectFrom('pages')
      .select(['id', 'slugId', 'title', 'creatorId', 'spaceId', 'workspaceId'])
      .select((eb) => this.pageRepo.withSpace(eb))
      .where('id', 'in', pageMentionIds)
      .where('workspaceId', '=', workspaceId)
      .where('deletedAt', 'is', null)
      .$if(!ignorePermissions, (qb) =>
        qb.where(
          'spaceId',
          'in',
          this.spaceMemberRepo.getUserSpaceIdsQuery(userId),
        ),
      )
      .execute();

    // Filter to only accessible pages if permissions are enforced
    if (!ignorePermissions) {
      const accessibleIds = new Set(
        await this.pagePermissionRepo.filterAccessiblePageIds({
          pageIds: pages.map((page) => page.id),
          userId,
        }),
      );
      pages = pages.filter((page) => accessibleIds.has(page.id));
    }

    const pageMap = new Map(pages.map((page) => [page.id, page]));

    let editorState = EditorState.create({
      doc: doc,
    });

    const transaction = editorState.tr;

    let offset = 0;

    /**
     * Helper function to replace a mention node with a link node.
     */
    const replaceMentionWithLink = (
      node: Node,
      pos: number,
      title: string,
      slugId: string,
      spaceSlug: string,
    ) => {
      const linkTitle = title || 'untitled';
      const truncatedTitle = linkTitle?.substring(0, 70);
      const pageSlug = `${slugify(truncatedTitle)}-${slugId}`;

      const link = `${baseUrl}/s/${spaceSlug}/p/${pageSlug}`;

      // Create a link mark and a text node with that mark
      const linkMark = editorState.schema.marks.link.create({ href: link });
      const linkTextNode = editorState.schema.text(linkTitle, [linkMark]);

      // Calculate positions (adjusted by the current offset)
      const from = pos + offset;
      const to = pos + offset + node.nodeSize;

      // Replace the node in the transaction and update the offset
      transaction.replaceWith(from, to, linkTextNode);
      offset += linkTextNode.nodeSize - node.nodeSize;
    };

    // find and convert page mentions to links
    editorState.doc.descendants((node: Node, pos: number) => {
      // Check if the node is a page mention
      if (node.type.name === 'mention' && node.attrs.entityType === 'page') {
        const { entityId: pageId, slugId, label } = node.attrs;
        const page = pageMap.get(pageId);

        if (page) {
          replaceMentionWithLink(
            node,
            pos,
            page.title,
            page.slugId,
            page.space.slug,
          );
        } else {
          // if page is not found, default to  the node label and slugId
          replaceMentionWithLink(node, pos, label, slugId, 'undefined');
        }
      }
    });

    if (transaction.docChanged) {
      editorState = editorState.apply(transaction);
    }

    const updatedDoc = editorState.doc;

    return updatedDoc.toJSON();
  }

  private async filterPagesForExport(
    pages: Page[],
    rootPageId: string | null,
    userId: string,
    spaceId: string,
  ): Promise<Page[]> {
    if (pages.length === 0) return [];

    const pageIds = pages.map((p) => p.id);
    const accessibleIds = await this.pagePermissionRepo.filterAccessiblePageIds(
      {
        pageIds,
        userId,
        spaceId,
      },
    );
    const accessibleSet = new Set(accessibleIds);

    const includedIds = new Set<string>();

    let changed = true;
    while (changed) {
      changed = false;
      for (const page of pages) {
        if (includedIds.has(page.id)) continue;
        if (!accessibleSet.has(page.id)) continue;

        // Root page or top-level page in space export
        if (
          page.id === rootPageId ||
          (rootPageId === null && page.parentPageId === null)
        ) {
          includedIds.add(page.id);
          changed = true;
          continue;
        }

        // Non-root: include if parent is already included
        if (page.parentPageId && includedIds.has(page.parentPageId)) {
          includedIds.add(page.id);
          changed = true;
        }
      }
    }

    return pages.filter((p) => includedIds.has(p.id));
  }
}
