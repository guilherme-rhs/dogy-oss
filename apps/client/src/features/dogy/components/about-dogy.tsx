import { Anchor, List, Stack, Text, Title } from "@mantine/core";
import { useTranslation } from "react-i18next";

const DOWNLOADS = [
  { href: "/legal/dogy-source.tar.gz", label: "Source code of this version" },
  { href: "/legal/LICENSE.txt", label: "Text of the AGPL-3.0 license" },
  { href: "/legal/third-party.txt", label: "Notices of the libraries used" },
];

/** Credits, license and source code, as the AGPL-3.0 requires. */
export function AboutDogy() {
  const { t } = useTranslation();

  return (
    <Stack gap="lg" maw={640}>
      <div>
        <Title order={2} size="h4">
          Dogy
        </Title>
        <Text size="sm" c="dimmed">
          {t("Version {{version}}", { version: APP_VERSION })}
        </Text>
      </div>

      <Text size="sm">
        {t(
          "Dogy is free software under the GNU Affero General Public License, version 3 (AGPL-3.0). You may use, study, change and share it under that license. It comes with no warranty.",
        )}
      </Text>

      <Text size="sm">
        {t(
          "Dogy is a modified work, based on the open source core of Docmost 0.98.1, changed since December 2026. Copyright of the original code belongs to Docmost, Inc. and its contributors. Dogy is independent: it is not made, sponsored or supported by them.",
        )}
      </Text>

      <List size="sm" listStyleType="none">
        {DOWNLOADS.map(({ href, label }) => (
          <List.Item key={href}>
            <Anchor href={href} target="_blank" size="sm" display="inline-block" py={10}>
              {t(label)}
            </Anchor>
          </List.Item>
        ))}
      </List>
    </Stack>
  );
}
