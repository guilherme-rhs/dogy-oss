import { NodeViewProps, NodeViewWrapper } from "@tiptap/react";
import { Group, Text, Paper, ActionIcon, Loader, Tooltip } from "@mantine/core";
import { getFileUrl } from "@/lib/config.ts";
import {
  IconDownload,
  IconFileTypePdf,
  IconLayoutSidebarRight,
  IconMusic,
  IconPaperclip,
} from "@tabler/icons-react";
import { useHover } from "@mantine/hooks";
import { formatBytes } from "@/lib";
import { useTranslation } from "react-i18next";
import { useCallback } from "react";
import { useOpenFilePreview } from "@/features/dogy/file-preview/file-preview-atom.ts";

export default function AttachmentView(props: NodeViewProps) {
  const { t } = useTranslation();
  const { editor, node, getPos, selected } = props;
  const { url, name, size, mime, attachmentId, placeholder } = node.attrs;
  const { hovered, ref } = useHover();
  const openPreview = useOpenFilePreview();
  const showInPanel = useCallback(() => {
    if (url) openPreview({ url, name, mime, size });
  }, [openPreview, url, name, mime, size]);

  const isPdf = mime === "application/pdf" || name?.toLowerCase().endsWith(".pdf");
  const isAudio = mime?.startsWith("audio/") || name?.toLowerCase().endsWith(".mp3");

  const handleEmbedAs = useCallback(
    (type: "pdf" | "audio") => {
      const pos = getPos();
      if (pos === undefined || !url) return;

      const nodeSize = node.nodeSize;

      editor
        .chain()
        .insertContentAt(
          { from: pos, to: pos + nodeSize },
          {
            type,
            attrs: {
              src: url,
              name,
              attachmentId,
              size,
            },
          },
        )
        .run();
    },
    [editor, getPos, node, url, name, attachmentId, size],
  );

  return (
    <NodeViewWrapper>
      <Paper withBorder p="4px" ref={ref} data-drag-handle>
        <Group
          justify="space-between"
          gap="xl"
          style={{ cursor: "pointer" }}
          wrap="nowrap"
          h={25}
        >
          <Group wrap="nowrap" gap="sm" style={{ minWidth: 0, flex: 1 }}>
            {!url && placeholder ? (
              <Loader size={20} style={{ flexShrink: 0 }} />
            ) : (
              <IconPaperclip size={20} style={{ flexShrink: 0 }} />
            )}

            {url ? (
              <Text
                component="button"
                type="button"
                size="md"
                truncate="end"
                onClick={showInPanel}
                title={t("Open in side panel")}
                style={{
                  minWidth: 0,
                  background: "none",
                  border: 0,
                  padding: 0,
                  color: "inherit",
                  cursor: "pointer",
                  textAlign: "left",
                  font: "inherit",
                }}
              >
                {name}
              </Text>
            ) : (
              <Text component="span" size="md" truncate="end" style={{ minWidth: 0 }}>
                {placeholder ? t("Uploading {{name}}", { name }) : name}
              </Text>
            )}

            <Text component="span" size="sm" c="dimmed" style={{ flexShrink: 0 }}>
              {formatBytes(size)}
            </Text>
          </Group>

          {url && (selected || hovered) && (
            <Group gap={4} wrap="nowrap" style={{ flexShrink: 0 }}>
              <Tooltip label={t("Open in side panel")} position="top" withinPortal={false}>
                <ActionIcon variant="default" aria-label={t("Open in side panel")} onClick={showInPanel}>
                  <IconLayoutSidebarRight size={18} />
                </ActionIcon>
              </Tooltip>
              {isPdf && editor.isEditable && (
                <Tooltip label={t("Embed as PDF")} position="top" withinPortal={false}>
                  <ActionIcon variant="default" aria-label={t("Embed as PDF")} onClick={() => handleEmbedAs("pdf")}>
                    <IconFileTypePdf size={18} />
                  </ActionIcon>
                </Tooltip>
              )}
              {isAudio && editor.isEditable && (
                <Tooltip label={t("Embed as audio")} position="top" withinPortal={false}>
                  <ActionIcon variant="default" aria-label={t("Embed as audio")} onClick={() => handleEmbedAs("audio")}>
                    <IconMusic size={18} />
                  </ActionIcon>
                </Tooltip>
              )}
              <a href={getFileUrl(url)} target="_blank">
                <ActionIcon variant="default" aria-label="download file">
                  <IconDownload size={18} />
                </ActionIcon>
              </a>
            </Group>
          )}
        </Group>
      </Paper>
    </NodeViewWrapper>
  );
}
