import { JSONContent } from '@tiptap/core';
import { markdownToHtml } from '@dogy/editor-ext';
import { v7 } from 'uuid';
import type { InsertableBacklink } from '@dogy/db/types/entity.types';
import {
  htmlToJson,
  jsonToText,
} from '../../../collaboration/collaboration.util';
import { TextTooHardError } from '../../../collaboration/document-conversion/text-too-hard.error';
import { convertImportedHtmlBlocks } from '../../../common/helpers/prosemirror/html-block.utils';
import {
  createYdocFromJson,
  getProsemirrorContent,
} from '../../../common/helpers/prosemirror/utils';
import {
  type AttachmentUpload,
  linkAttachments,
  type PageFiles,
} from './import-attachments';
import { loadImportHtml } from './import-dates';
import { formatImportHtml, normalizeImportHtml } from './import-formatter';

// The server still has to save the page, so its size has a limit too.
const MOST_ELEMENTS = 100_000;
const MOST_LEVELS = 500;

export interface PageImport {
  format: 'markdown' | 'html';
  spaceId: string;
  /** Only for a page of an archive. */
  archive?: {
    files: PageFiles;
    links: Omit<Parameters<typeof formatImportHtml>[0], 'html' | 'spaceId'>;
    htmlBlocks?: Parameters<typeof convertImportedHtmlBlocks>[1]['files'];
  };
}

export interface ImportedPage {
  title: string | null;
  content: JSONContent;
  textContent: string;
  /** In base64, because the answer of the process is JSON. */
  ydoc: string;
  htmlBlocks: { id: string; content: string }[];
  uploads: AttachmentUpload[];
  backlinks: InsertableBacklink[];
  pageIcon?: string;
}

/** Without recursion: the depth of a malformed text is what breaks the rest. */
function assertFits($: ReturnType<typeof loadImportHtml>) {
  let elements = 0;
  const waiting: [node: any, level: number][] = [[$.root().get(0), 0]];
  while (waiting.length > 0) {
    const [node, level] = waiting.pop();
    if (++elements > MOST_ELEMENTS || level > MOST_LEVELS) {
      throw new TextTooHardError();
    }
    for (const child of node.children ?? []) {
      if (child.children) waiting.push([child, level + 1]);
    }
  }
}

export function importHtmlToJson(html: string, spaceId?: string): JSONContent {
  const $ = loadImportHtml(html);
  assertFits($);
  normalizeImportHtml($, $.root(), spaceId);
  return htmlToJson($.html() || '');
}

export function extractTitleAndRemoveHeading(
  prosemirrorState: any,
  opts?: { anyHeadingLevel?: boolean },
) {
  let title: string | null = null;

  const content = prosemirrorState.content ?? [];
  const firstNode = content[0];

  // Keep headings with inline dates or bookmarks in the editable body.
  const isTitleHeading =
    firstNode?.type === 'heading' &&
    (opts?.anyHeadingLevel || firstNode.attrs?.level === 1) &&
    !firstNode.content?.some(
      (node) => node.type === 'date' || node.type === 'sectionAnchor',
    );

  if (isTitleHeading) {
    const headingText = (firstNode.content ?? [])
      .map((node: any) => node.text ?? '')
      .join('')
      .trim();

    if (headingText) {
      title = headingText;
      content.shift();
    }
  }

  // ensure at least one paragraph
  if (content.length === 0) {
    content.push({
      type: 'paragraph',
      content: [],
    });
  }

  return {
    title,
    prosemirrorJson: {
      ...prosemirrorState,
      content,
    },
  };
}

/**
 * Everything that reads the text of the file. It runs in a conversion process:
 * a malformed file can take minutes, or all the memory.
 */
export async function importPageText(
  text: string,
  { format, spaceId, archive }: PageImport,
): Promise<ImportedPage> {
  let html = format === 'markdown' ? await markdownToHtml(text) : text;
  let uploads: AttachmentUpload[] = [];
  let backlinks: InsertableBacklink[] = [];
  let pageIcon: string | undefined;
  if (archive) {
    assertFits(loadImportHtml(html));
    ({ html, uploads } = await linkAttachments(html, archive.files));
    ({ html, backlinks, pageIcon } = await formatImportHtml({
      ...archive.links,
      html,
      spaceId,
    }));
  }

  const { title, prosemirrorJson } = extractTitleAndRemoveHeading(
    getProsemirrorContent(
      importHtmlToJson(
        html,
        archive || format === 'markdown' ? undefined : spaceId,
      ),
    ),
    { anyHeadingLevel: !archive },
  );
  const { json: content, blocks: htmlBlocks } = convertImportedHtmlBlocks(
    prosemirrorJson,
    // Free HTML blocks do not exist in the Dogy: they become text.
    { allowed: false, generateId: v7, files: archive?.htmlBlocks },
  );
  return {
    title,
    content,
    textContent: jsonToText(content),
    ydoc: createYdocFromJson(content).toString('base64'),
    htmlBlocks,
    uploads,
    backlinks,
    pageIcon,
  };
}
