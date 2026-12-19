import { FC } from "react";
import type { Editor } from "@tiptap/react";
import { ActionIcon, Menu, Tooltip } from "@mantine/core";
import {
  IconAppWindow,
  IconCalendar,
  IconCaretRightFilled,
  IconChevronDown,
  IconClockHour3,
  IconInfoCircle,
  IconLayoutNavbar,
  IconMath,
  IconMathFunction,
  IconRotate2,
  IconSitemap,
  IconSuperscript,
  IconTag,
  IconTags,
} from "@tabler/icons-react";
import IconExcalidraw from "@/components/icons/icon-excalidraw";
import IconMermaid from "@/components/icons/icon-mermaid";
import IconDrawio from "@/components/icons/icon-drawio";
import {
  AirtableIcon,
  FigmaIcon,
  FramerIcon,
  GoogleDriveIcon,
  LoomIcon,
  MiroIcon,
  TypeformIcon,
  VimeoIcon,
  YoutubeIcon,
} from "@/components/icons";
import { useTranslation } from "react-i18next";
import { canInsertAtSelection } from "../fixed-toolbar.utils";

interface Props {
  editor: Editor | null;
}

export const MoreInsertsGroup: FC<Props> = ({ editor }) => {
  const { t } = useTranslation();

  const trigger = (
    <Tooltip label={t("More inserts")} withArrow>
      <ActionIcon
        variant="subtle"
        color="dark"
        size="md"
        aria-label={t("More inserts")}
      >
        <IconChevronDown size={16} />
      </ActionIcon>
    </Tooltip>
  );
  if (!editor) return trigger;

  return (
    <Menu shadow="md" position="bottom-start" withArrow={false} width={240}>
      <Menu.Target>{trigger}</Menu.Target>
      <Menu.Dropdown mah={400} style={{ overflowY: "auto" }}>
        <MoreInsertsMenuItems editor={editor} />
      </Menu.Dropdown>
    </Menu>
  );
};

// Rendered only while the menu is open, so the checks see the current selection.
function MoreInsertsMenuItems({
  editor,
}: {
  editor: Editor;
}) {
  const { t } = useTranslation();

  const canInsert = (typeName: string) =>
    canInsertAtSelection(editor.state, typeName);
  const canInsertEmbed = canInsert("embed");
  // insertDate writes a plain date label inside code blocks.
  const canInsertDate =
    !!editor.state.selection.$from.parent.type.spec.code || canInsert("date");

  const setEmbed = (provider: string) =>
    editor.chain().focus().setEmbed({ provider }).run();

  return (
    <>
      <Menu.Label>{t("Advanced")}</Menu.Label>
      <Menu.Item
        leftSection={<IconInfoCircle size={16} />}
        disabled={!editor.can().toggleCallout()}
        onClick={() => editor.chain().focus().toggleCallout().run()}
      >
        {t("Callout")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconCaretRightFilled size={16} />}
        disabled={!editor.can().setDetails()}
        onClick={() => editor.chain().focus().setDetails().run()}
      >
        {t("Toggle block")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconLayoutNavbar size={16} />}
        disabled={!editor.can().insertTabs() || !canInsert("tabs")}
        onClick={() => editor.chain().focus().insertTabs().run()}
      >
        {t("Tabs")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconTag size={16} />}
        disabled={!canInsert("status")}
        onClick={() =>
          editor.chain().focus().setStatus({ text: "", color: "gray" }).run()
        }
      >
        {t("Status")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconSitemap size={16} />}
        disabled={!canInsert("subpages")}
        onClick={() => editor.chain().focus().insertSubpages().run()}
      >
        {t("Subpages")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconClockHour3 size={16} />}
        disabled={!canInsert("recentlyUpdated")}
        onClick={() => editor.chain().focus().insertRecentlyUpdated().run()}
      >
        {t("Recently updated")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconTags size={16} />}
        disabled={!canInsert("itemsByLabel")}
        onClick={() => editor.chain().focus().insertItemsByLabel().run()}
      >
        {t("Pages by label")}
      </Menu.Item>
      <Menu.Item
          leftSection={<IconRotate2 size={16} />}
          disabled={!editor.can().toggleTransclusionSource()}
          onClick={() =>
            editor.chain().focus().toggleTransclusionSource().run()
          }
        >
          {t("Synced block")}
        </Menu.Item>

      <Menu.Divider />
      <Menu.Label>{t("Diagrams")}</Menu.Label>
      <Menu.Item
        leftSection={<IconMermaid size={16} />}
        disabled={
          !canInsert("codeBlock") ||
          !editor.can().setCodeBlock({ language: "mermaid" })
        }
        onClick={() =>
          editor
            .chain()
            .focus()
            .setCodeBlock({ language: "mermaid" })
            .insertContent("flowchart LR\n    A --> B")
            .run()
        }
      >
        {t("Mermaid diagram")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconDrawio size={16} />}
        disabled={!canInsert("drawio")}
        onClick={() => editor.chain().focus().setDrawio().run()}
      >
        Draw.io
      </Menu.Item>
      <Menu.Item
        leftSection={<IconExcalidraw size={16} />}
        disabled={!canInsert("excalidraw")}
        onClick={() => editor.chain().focus().setExcalidraw().run()}
      >
        Excalidraw
      </Menu.Item>

      <Menu.Divider />
      <Menu.Label>{t("Embeds")}</Menu.Label>
      <Menu.Item
        leftSection={<IconAppWindow size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("iframe")}
      >
        Iframe
      </Menu.Item>
      <Menu.Item
        leftSection={<YoutubeIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("youtube")}
      >
        YouTube
      </Menu.Item>
      <Menu.Item
        leftSection={<VimeoIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("vimeo")}
      >
        Vimeo
      </Menu.Item>
      <Menu.Item
        leftSection={<LoomIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("loom")}
      >
        Loom
      </Menu.Item>
      <Menu.Item
        leftSection={<FigmaIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("figma")}
      >
        Figma
      </Menu.Item>
      <Menu.Item
        leftSection={<AirtableIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("airtable")}
      >
        Airtable
      </Menu.Item>
      <Menu.Item
        leftSection={<TypeformIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("typeform")}
      >
        Typeform
      </Menu.Item>
      <Menu.Item
        leftSection={<MiroIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("miro")}
      >
        Miro
      </Menu.Item>
      <Menu.Item
        leftSection={<FramerIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("framer")}
      >
        Framer
      </Menu.Item>
      <Menu.Item
        leftSection={<GoogleDriveIcon size={16} />}
        disabled={!canInsertEmbed}
        onClick={() => setEmbed("gdrive")}
      >
        Google Drive
      </Menu.Item>

      <Menu.Divider />
      <Menu.Label>{t("Utility")}</Menu.Label>
      <Menu.Item
        leftSection={<IconCalendar size={16} />}
        disabled={!canInsertDate}
        onClick={() => editor.chain().focus().insertDate().run()}
      >
        {t("Date")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconMathFunction size={16} />}
        disabled={!canInsert("mathInline")}
        onClick={() => editor.chain().focus().setMathInline().run()}
      >
        {t("Math inline")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconMath size={16} />}
        disabled={!canInsert("mathBlock")}
        onClick={() => editor.chain().focus().setMathBlock().run()}
      >
        {t("Math block")}
      </Menu.Item>
      <Menu.Item
        leftSection={<IconSuperscript size={16} />}
        disabled={!canInsert("footnoteReference")}
        onClick={() => editor.chain().focus().addFootnote().run()}
      >
        {t("Footnote")}
      </Menu.Item>
    </>
  );
}
