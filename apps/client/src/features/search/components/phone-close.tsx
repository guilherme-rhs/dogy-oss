import { CloseButton } from "@mantine/core";
import { useTranslation } from "react-i18next";
import classes from "./phone-close.module.css";

/** On phones the search fills the screen: no backdrop to tap, no Escape key. */
export function PhoneClose({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <CloseButton
      className={classes.button}
      size={44}
      iconSize={20}
      aria-label={t("Close")}
      onClick={onClick}
    />
  );
}
