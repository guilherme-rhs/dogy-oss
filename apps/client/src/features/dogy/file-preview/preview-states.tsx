import { Button, Text } from "@mantine/core";
import { IconDownload, IconFileOff } from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import classes from "./file-preview.module.css";

export function PreviewMessage({
  message,
  downloadUrl,
}: {
  message: string;
  downloadUrl?: string;
}) {
  const { t } = useTranslation();
  return (
    <div className={classes.center}>
      <IconFileOff size={32} stroke={1.5} />
      <Text size="sm" c="dimmed" maw={360}>
        {message}
      </Text>
      {downloadUrl && (
        <Button
          component="a"
          href={downloadUrl}
          target="_blank"
          rel="noopener noreferrer"
          variant="default"
          size="xs"
          leftSection={<IconDownload size={16} />}
        >
          {t("Download")}
        </Button>
      )}
    </div>
  );
}

export function PreviewError({ downloadUrl }: { downloadUrl?: string }) {
  const { t } = useTranslation();
  return (
    <PreviewMessage
      message={t("Could not open this file here. It may be damaged or use a feature this preview does not read.")}
      downloadUrl={downloadUrl}
    />
  );
}
