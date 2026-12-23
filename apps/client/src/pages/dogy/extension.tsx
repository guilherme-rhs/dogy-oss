import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { BrowserExtension } from "@/features/dogy/components/browser-extension";

export default function ExtensionPage() {
  const { t } = useTranslation();
  return (
    <>
      <DocumentTitle title={t("Browser extension")} />
      <SettingsTitle title={t("Browser extension")} />
      <BrowserExtension />
    </>
  );
}
