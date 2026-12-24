import { Button } from "@mantine/core";
import { useTranslation } from "react-i18next";
import {
  IntegrationDefinition,
  Integration,
} from "../types/integration.types";
import { getIntegrationIcon } from "./integration-icons";
import IntegrationRowLayout from "./integration-row-layout";

type IntegrationRowProps = {
  definition: IntegrationDefinition;
  installation?: Integration;
  onInstall: (type: string) => void;
  onUninstall: (integrationId: string) => void;
};

export default function IntegrationRow({
  definition,
  installation,
  onInstall,
  onUninstall,
}: IntegrationRowProps) {
  const { t } = useTranslation();
  const isInstalled = !!installation;

  return (
    <IntegrationRowLayout
      icon={getIntegrationIcon(definition.type, 28)}
      name={definition.name}
      description={t(definition.description)}
      actions={
        isInstalled ? (
          <Button
            size="xs"
            variant="default"
            onClick={() => onUninstall(installation.id)}
          >
            {t("Uninstall")}
          </Button>
        ) : (
          <Button
              size="xs"
              variant="light"
              onClick={() => onInstall(definition.type)}
            >
              {t("Install")}
            </Button>
        )
      }
    />
  );
}
