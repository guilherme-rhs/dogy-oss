import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { AccessTokens } from "@/features/dogy/components/access-tokens";

export default function AccessTokensPage() {
  const { t } = useTranslation();
  return (
    <>
      <DocumentTitle title={t("Access tokens")} />
      <SettingsTitle title={t("Access tokens")} />
      <AccessTokens />
    </>
  );
}
