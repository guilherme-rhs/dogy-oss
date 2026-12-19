import { NodeViewWrapper, type NodeViewProps } from "@tiptap/react";
import { Text } from "@mantine/core";
import { useTranslation } from "react-i18next";
import classes from "./unavailable-block-view.module.css";

/**
 * Stands in for blocks that Dogy does not offer. They stay in the schema, so a
 * page that already has one keeps its content when it is edited or exported.
 */
export default function UnavailableBlockView({ selected }: NodeViewProps) {
  const { t } = useTranslation();
  return (
    <NodeViewWrapper data-drag-handle="">
      <div className={classes.block} data-selected={selected || undefined}>
        <Text size="sm">{t("This block is not available in Dogy")}</Text>
        <Text size="xs" c="dimmed">
          {t("Its content is kept in the page.")}
        </Text>
      </div>
    </NodeViewWrapper>
  );
}
