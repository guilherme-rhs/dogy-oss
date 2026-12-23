import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { notifications } from "@mantine/notifications";
import { useUpdatePageMutation } from "@/features/page/queries/page-query.ts";
import { uploadCoverImage } from "@/features/page-cover/services/page-cover-service.ts";
import { treeDataAtom } from "@/features/page/tree/atoms/tree-data-atom.ts";
import { treeModel } from "@/features/page/tree/model/tree-model";
import { useQueryEmit } from "@/features/websocket/use-query-emit.ts";
import localEmitter from "@/lib/local-emitter";
import type { UpdateEvent } from "@/features/websocket/types";
import type { SpaceTreeNode } from "@/features/page/tree/types.ts";
import {
  ICON_IMAGE_TYPES,
  iconImagePath,
  isIconImageFile,
  toSquareIconImage,
} from "./page-icon-image";

type UploadedFile = { id?: string; fileName?: string };

/**
 * Dogy: pick, upload and save the picture icon of a top-level page.
 * The file goes up as a cover-type upload of the same page, so the server
 * checks and cleans it up the same way as a cover.
 */
export function usePageIconImage(node: SpaceTreeNode) {
  const { t } = useTranslation();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const setData = useSetAtom(treeDataAtom);
  const updatePageMutation = useUpdatePageMutation();
  const emit = useQueryEmit();

  const save = async (iconImage: string | null) => {
    const previous = node.iconImage ?? null;
    setData((tree) => treeModel.update(tree, node.id, { iconImage }));
    try {
      const data = await updatePageMutation.mutateAsync({
        pageId: node.id,
        iconImage,
      });
      const saved = data.iconImage ?? null;
      if (saved !== iconImage) {
        setData((tree) => treeModel.update(tree, node.id, { iconImage: saved }));
      }
      const event: UpdateEvent = {
        operation: "updateOne",
        spaceId: node.spaceId,
        entity: ["pages"],
        id: node.id,
        payload: {
          iconImage: saved,
          parentPageId: data.parentPageId,
          updatedAt: data.updatedAt,
        },
      };
      localEmitter.emit("message", event);
      emit(event);
    } catch {
      setData((tree) => treeModel.update(tree, node.id, { iconImage: previous }));
      notifications.show({ color: "red", message: t("Could not save the icon picture") });
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    if (!isIconImageFile(file)) {
      notifications.show({
        color: "red",
        message: t("Use a PNG, JPG, SVG or WebP picture up to 1 MB"),
      });
      return;
    }
    setBusy(true);
    try {
      const square = await toSquareIconImage(file);
      if (!square) throw new Error("unreadable picture");
      const uploaded = (await uploadCoverImage(square, node.id)) as UploadedFile;
      const path = iconImagePath(uploaded);
      if (!path) throw new Error("missing file");
      await save(path);
    } catch {
      notifications.show({ color: "red", message: t("Could not save the icon picture") });
    } finally {
      setBusy(false);
    }
  };

  // Outside the row link in the page, so opening the file chooser never
  // follows the link; the click also stops before the React parents.
  const input = createPortal(
    <input
      ref={inputRef}
      type="file"
      accept={ICON_IMAGE_TYPES.join(",")}
      hidden
      data-testid="page-icon-image-input"
      onChange={(event) => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        void onFile(file);
      }}
      onClick={(event) => event.stopPropagation()}
    />,
    document.body,
  );

  return {
    input,
    busy,
    pick: () => inputRef.current?.click(),
    remove: () => void save(null),
  };
}
