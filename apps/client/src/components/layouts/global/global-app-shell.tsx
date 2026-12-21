import { AppShell, Box, Container, rem } from "@mantine/core";
import React, { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useTranslation } from "react-i18next";
import SettingsSidebar from "@/components/settings/settings-sidebar.tsx";
import { useAtom, useAtomValue } from "jotai";
import {
  asideStateAtom,
  desktopSidebarAtom,
  mobileSidebarAtom,
  sidebarWidthAtom,
} from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { SpaceSidebar } from "@/features/space/components/sidebar/space-sidebar.tsx";

import { AppHeader } from "@/components/layouts/global/app-header.tsx";
import Aside from "@/components/layouts/global/aside.tsx";
import classes from "./app-shell.module.css";
import GlobalSidebar from "@/components/layouts/global/global-sidebar.tsx";
import { ASIDE_PANEL_ID } from "@/hooks/use-toggle-aside.tsx";
import { MAIN_CONTENT_ID, SkipToMain } from "@/components/ui/skip-to-main.tsx";
import { useMobilePanels } from "@/components/layouts/global/hooks/hooks/use-mobile-panels.ts";
import { useViewportSize } from "@mantine/hooks";
import {
  FILE_ASIDE_TAB,
  filePreviewWideAtom,
} from "@/features/dogy/file-preview/file-preview-atom.ts";

export default function GlobalAppShell({
  children,
  sessionPending = false,
}: {
  children: React.ReactNode;
  sessionPending?: boolean;
}) {
  const { t } = useTranslation();
  const [mobileOpened, setMobileOpened] = useAtom(mobileSidebarAtom);
  const [desktopOpened] = useAtom(desktopSidebarAtom);
  const [{ isAsideOpen, tab: asideTab }, setAsideState] =
    useAtom(asideStateAtom);
  const [sidebarWidth, setSidebarWidth] = useAtom(sidebarWidthAtom);
  const [isResizing, setIsResizing] = useState(false);
  const sidebarRef = useRef(null);
  // Dogy: a file needs more room than comments; the panel grows to about half the screen.
  const isFileAside = asideTab === FILE_ASIDE_TAB;
  const fileWide = useAtomValue(filePreviewWideAtom);
  const { width: viewportWidth } = useViewportSize();
  const asideWidth = isFileAside
    ? Math.round(
        Math.max(420, Math.min(fileWide ? 1200 : 860, (viewportWidth || 1280) * (fileWide ? 0.66 : 0.46))),
      )
    : 350;

  const startResizing = React.useCallback((mouseDownEvent) => {
    mouseDownEvent.preventDefault();
    setIsResizing(true);
  }, []);

  const stopResizing = React.useCallback(() => {
    setIsResizing(false);
  }, []);

  const resize = React.useCallback(
    (mouseMoveEvent) => {
      if (isResizing) {
        const newWidth =
          mouseMoveEvent.clientX -
          sidebarRef.current.getBoundingClientRect().left;
        if (newWidth < 220) {
          setSidebarWidth(220);
          return;
        }
        if (newWidth > 600) {
          setSidebarWidth(600);
          return;
        }
        setSidebarWidth(newWidth);
      }
    },
    [isResizing],
  );

  useEffect(() => {
    //https://codesandbox.io/p/sandbox/kz9de
    window.addEventListener("mousemove", resize);
    window.addEventListener("mouseup", stopResizing);
    return () => {
      window.removeEventListener("mousemove", resize);
      window.removeEventListener("mouseup", stopResizing);
    };
  }, [resize, stopResizing]);

  const location = useLocation();
  const isSettingsRoute = location.pathname.startsWith("/settings");
  const isSpaceRoute = location.pathname.startsWith("/s/");
  const isPageRoute = location.pathname.includes("/p/");
  const showGlobalSidebar = !isSpaceRoute && !isSettingsRoute;
  const isMobileOverlayOpened = mobileOpened || (isPageRoute && isAsideOpen);

  const closeMobilePanels = () => {
    setMobileOpened(false);
    setAsideState((s) => ({ ...s, isAsideOpen: false }));
  };

  // On mobile only one panel fits; whichever opened last wins
  useEffect(() => {
    if (isAsideOpen) setMobileOpened(false);
  }, [isAsideOpen]);

  useEffect(() => {
    if (mobileOpened) setAsideState((s) => ({ ...s, isAsideOpen: false }));
  }, [mobileOpened]);

  useMobilePanels({
    opened: isMobileOverlayOpened,
    drawerOpened: mobileOpened,
    close: closeMobilePanels,
  });

  return (
    <>
      <SkipToMain />
      <AppShell
      header={{ height: `calc(${rem(45)} + env(safe-area-inset-top, 0px))` }}
      navbar={{
        width: isSpaceRoute ? sidebarWidth : 300,
        breakpoint: "md",
        collapsed: {
          mobile: !mobileOpened,
          desktop: !desktopOpened,
        },
      }}
      aside={
        isPageRoute && {
          width: asideWidth,
          breakpoint: "md",
          collapsed: { mobile: !isAsideOpen, desktop: !isAsideOpen },
        }
      }
      padding="md"
    >
      <AppShell.Header className={classes.header}>
        {!sessionPending && (
          <>
            <Box px={{ base: 0, sm: "md" }} h={45}>
              <AppHeader />
            </Box>
          </>
        )}
      </AppShell.Header>
      <AppShell.Navbar
        className={classes.navbar}
        data-closed={!mobileOpened || undefined}
        withBorder={false}
        ref={sidebarRef}
        aria-label={
          isSpaceRoute
            ? t("Space navigation")
            : isSettingsRoute
              ? t("Settings navigation")
              : t("Main navigation")
        }
      >
        {!sessionPending && (
          <>
            {isSpaceRoute && (
              <>
                <div className={classes.resizeHandle} onMouseDown={startResizing} />
                <SpaceSidebar />
              </>
            )}
            {isSettingsRoute && <SettingsSidebar />}
            {showGlobalSidebar && <GlobalSidebar />}
          </>
        )}
      </AppShell.Navbar>
      <Box
        hiddenFrom="md"
        className={classes.mobileOverlay}
        mod={{ opened: isMobileOverlayOpened }}
        onClick={closeMobilePanels}
      />
      <AppShell.Main
        id={MAIN_CONTENT_ID}
        tabIndex={-1}
        className={classes.main}
      >
        {isSettingsRoute ? (
          <Container size={900} pb={80}>
            {children}
          </Container>
        ) : (
          children
        )}
      </AppShell.Main>

      {isPageRoute && (
        <AppShell.Aside
          id={ASIDE_PANEL_ID}
          tabIndex={-1}
          className={classes.aside}
          data-closed={!isAsideOpen || undefined}
          data-wide={isFileAside || undefined}
          p="md"
          withBorder={false}
          aria-label={
            asideTab === "comments"
              ? t("Comments")
              : asideTab === "toc"
                ? t("Table of contents")
                : asideTab === "details"
                    ? t("Details")
                    : isFileAside
                      ? t("File preview")
                      : undefined
          }
        >
          {!sessionPending && <Aside />}
        </AppShell.Aside>
      )}
    </AppShell>
    </>
  );
}
