import {
  Modal,
  Button,
  Group,
  Text,
  Select,
  Switch,
  Divider,
  Stack,
} from "@mantine/core";
import { exportPage } from "@/features/page/services/page-service.ts";
import { useState } from "react";
import { ExportFormat } from "@/features/page/types/page.types.ts";
import { notifications } from "@mantine/notifications";
import { exportSpace } from "@/features/space/services/space-service";
import { getApiErrorMessage } from "@/lib/api-error";
import { useTranslation } from "react-i18next";
import { ModalFooter } from "@/components/ui/modal-footer";
import { OptionCheck } from "@/components/ui/option-check";
import { SettingsRow } from "@/components/ui/settings-row";

interface ExportModalProps {
  id: string;
  type: "space" | "page";
  open: boolean;
  onClose: () => void;
}

export default function ExportModal({
  id,
  type,
  open,
  onClose,
}: ExportModalProps) {
  const [format, setFormat] = useState<ExportFormat>(ExportFormat.Markdown);
  const [includeChildren, setIncludeChildren] = useState<boolean>(false);
  const [includeAttachments, setIncludeAttachments] = useState<boolean>(false);
  const [isExporting, setIsExporting] = useState<boolean>(false);
  const { t } = useTranslation();

  const handleExport = async () => {
    setIsExporting(true);
    try {
      if (type === "page") {
          await exportPage({
            pageId: id,
            format,
            includeChildren,
            includeAttachments,
          });
      }
      if (type === "space") {
        await exportSpace({ spaceId: id, format, includeAttachments });
      }
      notifications.show({
        message: t("Export successful"),
      });
      onClose();
    } catch (err) {
      notifications.show({
        message: getApiErrorMessage(err, t("Export failed")),
        color: "red",
      });
      console.error("export error", err);
    } finally {
      setIsExporting(false);
    }
  };

  const handleChange = (format: ExportFormat) => {
    setFormat(format);
  };

  return (
    <Modal.Root
      opened={open}
      onClose={onClose}
      size={500}
      yOffset="10vh"
      xOffset={0}
      mah={400}
      onClick={(e) => e.stopPropagation()}
    >
      <Modal.Overlay />
      <Modal.Content style={{ overflow: "hidden" }}>
        <Modal.Header>
          <Modal.Title>{t(`Export ${type}`)}</Modal.Title>
          <Modal.CloseButton aria-label={t("Close")} />
        </Modal.Header>
        <Modal.Body>
          <SettingsRow label={t("Format")}>
            <ExportFormatSelection
              format={format}
              onChange={handleChange}
            />
          </SettingsRow>

          {type === "page" && (
            <>
              <Divider my="sm" />

              <Stack gap="md">
                <SettingsRow label={t("Include subpages")}>
                  <Switch
                    aria-label={t("Include subpages")}
                    onChange={(event) =>
                      setIncludeChildren(event.currentTarget.checked)
                    }
                    checked={includeChildren}
                  />
                </SettingsRow>

                <SettingsRow label={t("Include attachments")}>
                  <Switch
                    aria-label={t("Include attachments")}
                    onChange={(event) =>
                      setIncludeAttachments(event.currentTarget.checked)
                    }
                    checked={includeAttachments}
                  />
                </SettingsRow>
              </Stack>
            </>
          )}

          {type === "space" && (
            <>
              <Divider my="sm" />

              <SettingsRow label={t("Include attachments")}>
                <Switch
                  aria-label={t("Include attachments")}
                  onChange={(event) =>
                    setIncludeAttachments(event.currentTarget.checked)
                  }
                  checked={includeAttachments}
                />
              </SettingsRow>
            </>
          )}

          <ModalFooter>
            <Button onClick={onClose} variant="default">
              {t("Cancel")}
            </Button>
            <Button
                onClick={handleExport}
                loading={isExporting}
              >
                {t("Export")}
              </Button>
          </ModalFooter>
        </Modal.Body>
      </Modal.Content>
    </Modal.Root>
  );
}

interface ExportFormatSelection {
  format: ExportFormat;
  onChange: (value: string) => void;
}
function ExportFormatSelection({
  format,
  onChange,
}: ExportFormatSelection) {
  const { t } = useTranslation();

  const data = [
    { value: "markdown", label: "Markdown" },
    { value: "html", label: "HTML" },
  ];

  return (
    <Select
      data={data}
      defaultValue={format}
      onChange={onChange}
      styles={{ wrapper: { maxWidth: 140 }, option: { opacity: 1 } }}
      comboboxProps={{ width: 200 }}
      allowDeselect={false}
      withCheckIcon={false}
      aria-label={t("Select export format")}
      renderOption={({ option, checked }) =>
          <Group flex="1" gap="xs" wrap="nowrap" justify="space-between">
            <Text size="sm" fw={checked ? 500 : undefined}>
              {option.label}
            </Text>
            {checked && <OptionCheck />}
          </Group>
      }
    />
  );
}
