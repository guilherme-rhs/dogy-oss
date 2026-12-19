import type { Editor } from "@tiptap/core";
import type { UploadTarget } from "@dogy/editor-ext";

export function getEditorUploadTarget(editor: Editor): UploadTarget | null {
  const storage = editor.storage as {
    pageId?: string;
    templateId?: string;
  };
  if (storage?.pageId) return { pageId: storage.pageId };
  if (storage?.templateId) return { templateId: storage.templateId };
  return null;
}

export function uploadTargetKey(target: UploadTarget | null) {
  if (!target) return;
  return "pageId" in target
    ? `page:${target.pageId}`
    : `template:${target.templateId}`;
}
