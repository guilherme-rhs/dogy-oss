import type { TFunction } from "i18next";

/** The server makes this group for every workspace, with this name. */
const DEFAULT_GROUP = "Everyone";

/** The name to show. Only the default group has a translation. */
export const groupName = (name: string, t: TFunction) =>
  name === DEFAULT_GROUP ? t("Everyone") : name;
