import {
  IconAffiliate,
  IconChartBar,
  IconFolders,
  IconLayoutKanban,
  IconMessages,
  IconMicrophone,
} from "@tabler/icons-react";
import { useOutletContext } from "react-router-dom";
import type { ISpace } from "@/features/space/types/space.types";
import { getSpaceUrl } from "@/lib/config";

export const SPACE_MODULES = [
  { path: "sala", label: "Sala", icon: IconMessages, kind: "room" },
  { path: "visao-geral", label: "Visão geral", icon: IconChartBar, kind: "overview" },
  { path: "gestao", label: "Gestão", icon: IconLayoutKanban, kind: "kanban" },
  { path: "projetos", label: "Projetos", icon: IconFolders, kind: "projects" },
  {
    path: "reunioes",
    label: "Reuniões",
    icon: IconMicrophone,
    kind: "meeting",
  },
  { path: "cerebro", label: "Cérebro", icon: IconAffiliate, kind: "brain" },
] as const;

/** The map of all the user's spaces. */
export const GENERAL_BRAIN_URL = "/cerebro-geral";

export type SpaceModulePath = (typeof SPACE_MODULES)[number]["path"];

export const spaceModuleUrl = (spaceSlug: string, module: SpaceModulePath) =>
  `${getSpaceUrl(spaceSlug)}/${module}`;

/** The module in an address such as /s/padaria/gestao. */
export const spaceModuleAt = (pathname: string) =>
  SPACE_MODULES.find(({ path }) => path === pathname.split("/")[3]);

/** The space that old addresses, with no space in them, open. */
export const LAST_SPACE_KEY = "dogyLastSpace";

export interface SpaceContext {
  space: ISpace;
  canEdit: boolean;
}

/** The space of the address. Only for pages inside SpaceModule. */
export const useCurrentSpace = () => useOutletContext<SpaceContext>();
