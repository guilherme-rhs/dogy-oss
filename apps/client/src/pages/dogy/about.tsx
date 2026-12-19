import { Container } from "@mantine/core";
import { useTranslation } from "react-i18next";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import SettingsTitle from "@/components/settings/settings-title.tsx";
import { AboutDogy } from "@/features/dogy/components/about-dogy";

export default function About({ open = false }: { open?: boolean }) {
  const { t } = useTranslation();
  const content = (
    <>
      <DocumentTitle title={t("About and licenses")} />
      <SettingsTitle title={t("About and licenses")} />
      <AboutDogy />
    </>
  );

  // Visitors of shared pages reach it without the app around it.
  return open ? (
    <Container size="sm" py="xl">
      {content}
    </Container>
  ) : (
    content
  );
}
