import { useEffect, useState } from "react";
import { ActionIcon, Group, ScrollArea, Text } from "@mantine/core";
import {
  IconArrowLeft,
  IconBrush,
  IconInfoCircle,
  IconKey,
  IconMicrophone,
  IconPlug,
  IconPuzzle,
  IconRobot,
  IconSettings,
  IconSpaces,
  IconUser,
  IconUsers,
  IconUsersGroup,
  IconWorld,
} from "@tabler/icons-react";
import { useAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { Link, useLocation } from "react-router-dom";
import { mobileSidebarAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar.ts";
import { useInstalledIntegrations } from "@/features/integration/queries/integration-query";
import { useSettingsNavigation } from "@/hooks/use-settings-navigation";
import useUserRole from "@/hooks/use-user-role.tsx";
import {
  prefetchGroups,
  prefetchShares,
  prefetchSpaces,
  prefetchWorkspaceMembers,
} from "@/components/settings/settings-queries.tsx";
import classes from "./settings.module.css";

type SettingsItem = {
  label: string;
  icon: React.ElementType;
  path: string;
  adminOnly?: boolean;
  needsIntegration?: boolean;
  prefetch?: () => void;
};

const groups: { heading: string; items: SettingsItem[] }[] = [
  {
    heading: "Account",
    items: [
      { label: "Profile", icon: IconUser, path: "/settings/account/profile" },
      {
        label: "Preferences",
        icon: IconBrush,
        path: "/settings/account/preferences",
      },
      {
        label: "Connections",
        icon: IconPlug,
        path: "/settings/account/connections",
        needsIntegration: true,
      },
      { label: "Agentes", icon: IconRobot, path: "/settings/account/agents" },
      {
        label: "Access tokens",
        icon: IconKey,
        path: "/settings/account/tokens",
      },
      {
        label: "Meeting transcription",
        icon: IconMicrophone,
        path: "/settings/account/transcription",
      },
      {
        label: "Browser extension",
        icon: IconPuzzle,
        path: "/settings/account/extension",
      },
    ],
  },
  {
    heading: "Workspace",
    items: [
      { label: "General", icon: IconSettings, path: "/settings/workspace" },
      {
        label: "Members",
        icon: IconUsers,
        path: "/settings/members",
        prefetch: prefetchWorkspaceMembers,
      },
      {
        label: "Groups",
        icon: IconUsersGroup,
        path: "/settings/groups",
        prefetch: prefetchGroups,
      },
      {
        label: "Spaces",
        icon: IconSpaces,
        path: "/settings/spaces",
        adminOnly: true,
        prefetch: prefetchSpaces,
      },
      {
        label: "Public sharing",
        icon: IconWorld,
        path: "/settings/sharing",
        prefetch: prefetchShares,
      },
      {
        label: "Integrations",
        icon: IconPlug,
        path: "/settings/integrations",
        adminOnly: true,
      },
    ],
  },
  {
    heading: "Dogy",
    items: [
      {
        label: "About and licenses",
        icon: IconInfoCircle,
        path: "/settings/about",
      },
    ],
  },
];

export default function SettingsSidebar() {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const { goBack } = useSettingsNavigation();
  const { isAdmin } = useUserRole();
  const { data: installedIntegrations } = useInstalledIntegrations();
  const [mobileSidebarOpened] = useAtom(mobileSidebarAtom);
  const toggleMobileSidebar = useToggleSidebar(mobileSidebarAtom);
  const closeOnPhone = () => {
    if (mobileSidebarOpened) toggleMobileSidebar();
  };

  const isVisible = (item: SettingsItem) =>
    (!item.adminOnly || isAdmin) &&
    (!item.needsIntegration || !!installedIntegrations?.length);

  return (
    <div className={classes.navbar}>
      <Group className={classes.title} justify="flex-start">
        <ActionIcon
          onClick={() => {
            goBack();
            closeOnPhone();
          }}
          variant="transparent"
          c="gray"
          aria-label={t("Back")}
        >
          <IconArrowLeft stroke={2} />
        </ActionIcon>
        <Text fw={500}>{t("Settings")}</Text>
      </Group>

      <ScrollArea w="100%" scrollbarSize={5}>
        {groups.map((group) => (
          <div key={group.heading}>
            <Text c="dimmed" className={classes.linkHeader}>
              {t(group.heading)}
            </Text>
            {group.items.filter(isVisible).map((item) => (
              <Link
                key={item.path}
                to={item.path}
                className={classes.link}
                data-active={pathname.startsWith(item.path) || undefined}
                onMouseEnter={item.prefetch}
                onClick={closeOnPhone}
              >
                <item.icon className={classes.linkIcon} stroke={2} />
                <span>{t(item.label)}</span>
              </Link>
            ))}
          </div>
        ))}
      </ScrollArea>
    </div>
  );
}
