import { Box, Group, Text, Tooltip } from "@mantine/core";
import classes from "./app-header.module.css";
import headerControls from "./header-controls.module.css";
import clsx from "clsx";
import React from "react";
import TopMenu from "@/components/layouts/global/top-menu.tsx";
import { Link, matchPath, useLocation } from "react-router-dom";
import APP_ROUTE from "@/lib/app-route.ts";
import { useAtom } from "jotai";
import {
  desktopSidebarAtom,
  mobileSidebarAtom,
} from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar.ts";
import SidebarToggle from "@/components/ui/sidebar-toggle-button.tsx";
import { useTranslation } from "react-i18next";
import {
  SearchControl,
  SearchMobileControl,
} from "@/features/search/components/search-control.tsx";
import { searchSpotlight } from "@/features/search/constants.ts";
import { NotificationPopover } from "@/features/notification/components/notification-popover.tsx";
import { SwitchSpace } from "@/features/space/components/sidebar/switch-space.tsx";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { MENU_BUTTON_ID } from "@/components/layouts/global/hooks/hooks/use-mobile-panels.ts";

const links = [
  { link: APP_ROUTE.HOME, label: "Home" },
];

export function AppHeader() {
  const { t } = useTranslation();
  const [mobileOpened] = useAtom(mobileSidebarAtom);
  const toggleMobile = useToggleSidebar(mobileSidebarAtom);

  const [desktopOpened] = useAtom(desktopSidebarAtom);
  const toggleDesktop = useToggleSidebar(desktopSidebarAtom);
  const location = useLocation();

  // With the menu closed, the header tells the space and changes it.
  const spaceSlug = matchPath("/s/:spaceSlug/*", location.pathname)?.params
    .spaceSlug;
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);

  const items = links.map((link) => (
    <Link key={link.label} to={link.link} className={classes.link}>
      {t(link.label)}
    </Link>
  ));

  return (
    <>
      <Group
        h="100%"
        px={{ base: 4, sm: "md" }}
        className={clsx(classes.bar, headerControls.controls)}
        justify="space-between"
        wrap={"nowrap"}
      >
        <Group wrap="nowrap" className={classes.start}>
          <Tooltip label={t("Sidebar toggle")}>
            <SidebarToggle
              aria-label={t("Sidebar toggle")}
              id={MENU_BUTTON_ID}
              opened={mobileOpened}
              onClick={toggleMobile}
              hiddenFrom="md"
              size="sm"
            />
          </Tooltip>

          <Tooltip label={t("Sidebar toggle")}>
            <SidebarToggle
              aria-label={t("Sidebar toggle")}
              opened={desktopOpened}
              onClick={toggleDesktop}
              visibleFrom="md"
              size="sm"
            />
          </Tooltip>

          {space && (
            <Box hiddenFrom="md" className={classes.space}>
              <SwitchSpace
                spaceName={space.name}
                spaceSlug={space.slug}
                spaceIcon={space.logo}
                isArchived={!!space.archivedAt}
              />
            </Box>
          )}

          <Link
            to="/home"
            className={classes.brand}
            aria-label="Dogy"
            data-in-space={!!space || undefined}
          >
            <Box hiddenFrom="sm" className={classes.brandIcon}>
              <img
                src="/icons/favicon-32x32.png"
                alt="Dogy"
                width={22}
                height={22}
              />
            </Box>
            <Text
              size="lg"
              fw={700}
              c="inherit"
              style={{ userSelect: "none" }}
              visibleFrom="sm"
            >
              Dogy
            </Text>
          </Link>

          <Group ml={50} gap={5} className={classes.links} visibleFrom="md">
            {items}
          </Group>
        </Group>

        <div>
          <Group visibleFrom="sm">
            <SearchControl onClick={searchSpotlight.open} />
          </Group>
          <Group hiddenFrom="sm">
            <SearchMobileControl onSearch={searchSpotlight.open} />
          </Group>
        </div>

        <Group
          px={{ base: 0, md: "xl" }}
          className={classes.end}
          wrap="nowrap"
        >
          <NotificationPopover />
          <TopMenu />
        </Group>
      </Group>
    </>
  );
}
