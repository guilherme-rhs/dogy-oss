import { writeFileSync } from 'node:fs';
import { htmlToMarkdown, markdownToHtml } from '@dogy/editor-ext';
import {
  htmlToJson,
  jsonToHtml,
  jsonToMarkdown,
  templateExtensions,
  tiptapExtensions,
} from '../collaboration.util';
import { documentToExportHtml } from '../../integrations/export/export-html';
import { importPageText } from '../../integrations/import/utils/import-page';
import { TextTooHardError } from './text-too-hard.error';
import type { Conversion } from './document-conversion';

async function convert({ kind, input, template, page }: Conversion) {
  const extensions = template ? templateExtensions : tiptapExtensions;
  switch (kind) {
    case 'markdown-to-json':
      return htmlToJson(await markdownToHtml(input), extensions);
    case 'html-to-json':
      return htmlToJson(input, extensions);
    case 'markdown-to-html':
      return markdownToHtml(input);
    case 'json-to-markdown':
      return jsonToMarkdown(JSON.parse(input));
    case 'json-to-html':
      return jsonToHtml(JSON.parse(input));
    case 'import-page':
      return importPageText(input, page);
    case 'export-html':
      return documentToExportHtml(JSON.parse(input));
    case 'export-markdown':
      return htmlToMarkdown(
        documentToExportHtml(JSON.parse(input)).replace(
          /<colgroup[^>]*>[\s\S]*?<\/colgroup>/gim,
          '',
        ),
      );
  }
}

process.on('message', async (conversion: Conversion) => {
  try {
    const output = await convert(conversion);
    // JSON text: document attributes may hold objects that cannot be cloned.
    process.send({ output: JSON.stringify(output ?? null) });
  } catch (error) {
    process.send({
      error: error instanceof Error ? error.message : String(error),
      // Too deep for the recursion of the libraries, or over our own limits.
      tooHard: error instanceof TextTooHardError || error instanceof RangeError,
    });
  }
});
// Without memory in the container, Linux ends this process, not the server.
try {
  if (process.platform === 'linux') {
    writeFileSync('/proc/self/oom_score_adj', '1000');
  }
} catch {
  // Some hosts do not allow it.
}
// The server ended.
process.on('disconnect', () => process.exit());
process.send('ready');
