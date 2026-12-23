import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { TranscriptionSettingsForm } from "@/features/dogy/components/transcription-settings";

export default function TranscriptionPage() {
  const { t } = useTranslation();
  return (
    <>
      <DocumentTitle title={t("Meeting transcription")} />
      <SettingsTitle title={t("Meeting transcription")} />
      <TranscriptionSettingsForm />
    </>
  );
}
