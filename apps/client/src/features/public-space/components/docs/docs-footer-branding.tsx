import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { getAppName } from "@/lib/config";
import styles from "./docs.module.css";

/** Visitors reach the license and the source code of this version from here. */
export default function DocsFooterBranding({
  className,
}: {
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <footer className={clsx(styles.footer, className)}>
      <Link
        className={styles.footerBranding}
        to="/about"
        title={t("About and licenses")}
      >
        {getAppName()}
      </Link>
    </footer>
  );
}
