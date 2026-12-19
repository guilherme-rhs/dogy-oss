import { promises as fs } from 'node:fs';
import * as path from 'node:path';
import { imageDimensionsFromData } from 'image-dimensions';
import { v7 } from 'uuid';
import { getMimeType, sanitizeFileName } from '../../../common/helpers';
import {
  AttachmentType,
  type DiagramType,
} from '../../../core/attachment/attachment.constants';
import { getAttachmentFolderPath } from '../../../core/attachment/attachment.utils';
import { cleanUrlString } from './file.utils';
import { loadImportHtml } from './import-dates';
import { unwrapFromParagraph } from './import-formatter';
import { resolveRelativeAttachmentPath } from './import.utils';

/** A file of the archive that the page uses, to store after the conversion. */
export interface AttachmentUpload {
  abs: string;
  attachmentId: string;
  storageFilePath: string;
  fileNameWithExt: string;
  diagramType: DiagramType | null;
  ext: string;
}

export interface PageFiles {
  /** Where the page is in the archive. */
  pageRelativePath: string;
  workspaceId: string;
  attachmentCandidates: Map<string, string>;
}

/** Points the files that a page uses to where the Dogy will keep them. */
export async function linkAttachments(
  html: string,
  { pageRelativePath, workspaceId, attachmentCandidates }: PageFiles,
): Promise<{ html: string; uploads: AttachmentUpload[] }> {
  const pageDir = path.dirname(pageRelativePath);
  // Reuse each archive path within the same attachment format.
  const processed = new Map<
    string,
    AttachmentUpload & { apiFilePath: string }
  >();
  const byId = new Map<string, AttachmentUpload>();

  const processFile = (relPath: string, format?: DiagramType) => {
    const abs = attachmentCandidates.get(relPath)!;
    const baseName = path.basename(abs);
    const originalExt = path.extname(baseName);
    const normalizedExt = originalExt.toLowerCase();
    const diagramType = normalizedExt === '.svg' ? (format ?? null) : null;
    const key = diagramType ? `${relPath}\0${diagramType}` : relPath;
    const cached = processed.get(key);
    if (cached) return cached;

    const attachmentId = v7();
    const fileNameWithExt =
      sanitizeFileName(path.basename(baseName, originalExt), {
        preserveSpaces: !!diagramType,
      }) + (diagramType ? originalExt : normalizedExt);
    const upload: AttachmentUpload = {
      abs,
      attachmentId,
      storageFilePath: `${getAttachmentFolderPath(
        AttachmentType.File,
        workspaceId,
      )}/${attachmentId}/${fileNameWithExt}`,
      fileNameWithExt,
      diagramType,
      ext: diagramType ? normalizedExt : originalExt,
    };
    byId.set(attachmentId, upload);
    const attachment = {
      ...upload,
      apiFilePath: `/api/files/${attachmentId}/${encodeURIComponent(fileNameWithExt)}`,
    };
    processed.set(key, attachment);
    return attachment;
  };

  const $ = loadImportHtml(html);

  // Restore diagram blocks before processing their exported image previews.
  for (const type of ['excalidraw', 'drawio'] as const) {
    for (const el of $(`div[data-type="${type}"]`).toArray()) {
      const $oldDiv = $(el);
      const rawSrc = cleanUrlString($oldDiv.attr('data-src') ?? '')!;
      if (!rawSrc || rawSrc.startsWith('http')) continue;

      const relPath = resolveRelativeAttachmentPath(
        rawSrc,
        pageDir,
        attachmentCandidates,
      );
      if (!relPath) continue;

      const { attachmentId, apiFilePath, fileNameWithExt } = processFile(
        relPath,
        type,
      );

      const width = $oldDiv.attr('data-width') || '600';
      const align = $oldDiv.attr('data-align') || 'center';

      const $newDiv = $('<div>')
        .attr('data-type', type)
        .attr('data-src', apiFilePath)
        .attr('data-title', fileNameWithExt)
        .attr('data-width', width)
        .attr('data-align', align)
        .attr('data-attachment-id', attachmentId);

      $oldDiv.replaceWith($newDiv);
      unwrapFromParagraph($, $newDiv);
    }
  }

  // image
  for (const imgEl of $('img').toArray()) {
    const $img = $(imgEl);
    const src = cleanUrlString($img.attr('src') ?? '')!;
    if (!src || src.startsWith('http')) continue;

    const relPath = resolveRelativeAttachmentPath(
      src,
      pageDir,
      attachmentCandidates,
    );
    if (!relPath) continue;

    const { attachmentId, apiFilePath, abs } = processFile(relPath);

    let width = $img.attr('width');
    const height = $img.attr('height');
    const align = $img.attr('data-align') ?? 'center';

    if (!width) {
      try {
        const buf = await fs.readFile(abs);
        const natural = imageDimensionsFromData(new Uint8Array(buf));
        if (natural) {
          width = height
            ? String(
                Math.round((natural.width / natural.height) * Number(height)),
              )
            : String(natural.width);
        }
      } catch {
        /* empty */
      }

      if (!width) {
        width = '600';
      }
    }

    $img
      .attr('src', apiFilePath)
      .attr('data-attachment-id', attachmentId)
      .attr('width', width)
      .attr('height', height)
      .attr('data-align', align);

    if (!$img.closest('a[href]').length) unwrapFromParagraph($, $img);
  }

  // video
  for (const vidEl of $('video').toArray()) {
    const $vid = $(vidEl);
    const src = cleanUrlString($vid.attr('src') ?? '')!;
    if (!src || src.startsWith('http')) continue;

    const relPath = resolveRelativeAttachmentPath(
      src,
      pageDir,
      attachmentCandidates,
    );
    if (!relPath) continue;

    const { attachmentId, apiFilePath } = processFile(relPath);

    const width = $vid.attr('width') ?? '100%';
    const align = $vid.attr('data-align') ?? 'center';

    $vid
      .attr('src', apiFilePath)
      .attr('data-attachment-id', attachmentId)
      .attr('width', width)
      .attr('data-align', align);

    unwrapFromParagraph($, $vid);
  }

  // audio
  for (const audEl of $('audio').toArray()) {
    const $aud = $(audEl);
    const src = cleanUrlString($aud.attr('src') ?? '')!;
    if (!src || src.startsWith('http')) continue;

    const relPath = resolveRelativeAttachmentPath(
      src,
      pageDir,
      attachmentCandidates,
    );
    if (!relPath) continue;

    const { attachmentId, apiFilePath } = processFile(relPath);

    $aud.attr('src', apiFilePath).attr('data-attachment-id', attachmentId);

    unwrapFromParagraph($, $aud);
  }

  // <div data-type="attachment">
  for (const el of $('div[data-type="attachment"]').toArray()) {
    const $oldDiv = $(el);
    const rawUrl = cleanUrlString($oldDiv.attr('data-attachment-url') ?? '')!;
    if (!rawUrl || rawUrl.startsWith('http')) continue;

    const relPath = resolveRelativeAttachmentPath(
      rawUrl,
      pageDir,
      attachmentCandidates,
    );
    if (!relPath) continue;

    const { attachmentId, apiFilePath, abs } = processFile(relPath);
    const fileName = path.basename(abs);
    const mime = getMimeType(abs);

    const $newDiv = $('<div>')
      .attr('data-type', 'attachment')
      .attr('data-attachment-url', apiFilePath)
      .attr('data-attachment-name', fileName)
      .attr('data-attachment-mime', mime)
      .attr('data-attachment-id', attachmentId);

    $oldDiv.replaceWith($newDiv);
    unwrapFromParagraph($, $newDiv);
  }

  // rewrite other attachments via <a>
  for (const aEl of $('a').toArray()) {
    const $a = $(aEl);
    const href = cleanUrlString($a.attr('href') ?? '')!;
    if (!href || href.startsWith('http')) continue;

    const relPath = resolveRelativeAttachmentPath(
      href,
      pageDir,
      attachmentCandidates,
    );
    if (!relPath) continue;

    if ($a.find('img').length) {
      $a.attr('href', processFile(relPath).apiFilePath);
      continue;
    }
    const { attachmentId, apiFilePath, abs } = processFile(relPath);
    const ext = path.extname(relPath).toLowerCase();

    const audioExtensions = new Set([
      '.mp3',
      '.wav',
      '.ogg',
      '.m4a',
      '.webm',
      '.flac',
      '.aac',
    ]);

    if (ext === '.pdf') {
      const $pdf = $('<div>')
        .attr('data-type', 'pdf')
        .attr('src', apiFilePath)
        .attr('data-attachment-id', attachmentId)
        .attr('width', '800')
        .attr('height', '600');
      $a.replaceWith($pdf);
      unwrapFromParagraph($, $pdf);
    } else if (ext === '.mp4') {
      const $video = $('<video>')
        .attr('src', apiFilePath)
        .attr('data-attachment-id', attachmentId)
        .attr('width', '100%')
        .attr('data-align', 'center');
      $a.replaceWith($video);
      unwrapFromParagraph($, $video);
    } else if (audioExtensions.has(ext)) {
      const $audio = $('<audio>')
        .attr('src', apiFilePath)
        .attr('data-attachment-id', attachmentId);
      $a.replaceWith($audio);
      unwrapFromParagraph($, $audio);
    } else {
      const confAliasName = $a.attr('data-linked-resource-default-alias');
      let attachmentName = path.basename(abs);
      if (confAliasName) attachmentName = confAliasName;

      const $div = $('<div>')
        .attr('data-type', 'attachment')
        .attr('data-attachment-url', apiFilePath)
        .attr('data-attachment-name', attachmentName)
        .attr('data-attachment-mime', getMimeType(abs))
        .attr('data-attachment-id', attachmentId);

      $a.replaceWith($div);
      unwrapFromParagraph($, $div);
    }
  }

  // The size of each file, for the blocks that show it
  for (const element of $(
    '[data-attachment-id]:not([data-attachment-size]):not([data-size])',
  ).toArray()) {
    const $el = $(element);
    const file = byId.get($el.attr('data-attachment-id')!);
    if (!file) continue;
    const stat = await fs.stat(file.abs).catch(() => null);
    if (!stat) continue;
    const isPlayer =
      element.tagName === 'audio' || $el.attr('data-type') === 'pdf';
    $el.attr(
      isPlayer ? 'data-size' : 'data-attachment-size',
      String(stat.size),
    );
  }

  return { html: $.root().html() || '', uploads: [...byId.values()] };
}
