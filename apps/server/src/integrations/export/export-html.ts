import type { JSONContent } from '@tiptap/core';
import { ItemsByLabel } from '@dogy/editor-ext';
import { templateExtensions } from '../../collaboration/collaboration.util';
import { generateHTML } from '../../common/helpers/prosemirror/html';

const exportExtensions = templateExtensions.map((extension) =>
  extension.name === ItemsByLabel.name
    ? ItemsByLabel.extend({
        renderHTML({ node }) {
          return ['p', node.attrs.heading || 'Pages by label'];
        },
      })
    : extension,
);

export const documentToExportHtml = (doc: JSONContent) =>
  generateHTML(doc, exportExtensions);
