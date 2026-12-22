import { useEffect, useState } from "react";
import {
  ActionIcon,
  Divider,
  Group,
  Modal,
  ScrollArea,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconAffiliate,
  IconHome,
  IconPlus,
  IconStar,
  IconSettings,
  IconUserPlus,
} from "@tabler/icons-react";
import { Link, useLocation } from "react-router-dom";
import classes from "./global-sidebar.module.css";
import headerControls from "@/components/layouts/global/header-controls.module.css";
import clsx from "clsx";
import { useTranslation } from "react-i18next";
import { useAtom } from "jotai";
import { mobileSidebarAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar";
import { prefetchFavorites } from "@/features/favorite/queries/favorite-query";
import {
  prefetchSpace,
  prefetchSpacesPage,
  useGetSpacesQuery,
} from "@/features/space/queries/space-query";
import { CreateSpaceForm } from "@/features/space/components/create-space-form";
import { useUserRole } from "@/hooks/use-user-role";
import { getSpaceUrl } from "@/lib/config";
import { useDisclosure } from "@mantine/hooks";
import { WorkspaceInviteForm } from "@/features/workspace/components/members/components/workspace-invite-form";
import { CustomAvatar } from "@/components/ui/custom-avatar";
import { AvatarIconType } from "@/features/attachments/types/attachment.types";
import { GENERAL_BRAIN_URL } from "@/features/dogy/space-modules";

export default function GlobalSidebar() {
  const { t } = useTranslation();
  const location = useLocation();
  const [active, setActive] = useState(location.pathname);
  const [mobileSidebarOpened] = useAtom(mobileSidebarAtom);
  const toggleMobileSidebar = useToggleSidebar(mobileSidebarAtom);
  const mainNavItems = [
    { label: "Home", icon: IconHome, path: "/home" },
    {
      label: "Favorites",
      icon: IconStar,
      path: "/favorites",
      prefetch: () => prefetchFavorites("page"),
    },
    { label: "Cérebro geral", icon: IconAffiliate, path: GENERAL_BRAIN_URL },
  ];
  const { data: spaces } = useGetSpacesQuery({ limit: 100, status: "active" });
  const { isAdmin } = useUserRole();
  const [createOpened, { open: openCreate, close: closeCreate }] =
    useDisclosure(false);
  const [inviteOpened, { open: openInvite, close: closeInvite }] =
    useDisclosure(false);

  useEffect(() => {
    setActive(location.pathname);
  }, [location.pathname]);

  const isActive = (path: string) =>
    active === path || active.startsWith(`${path}/`);

  const handleNavClick = () => {
    if (mobileSidebarOpened) {
      toggleMobileSidebar();
    }
  };

  return (
    <div className={clsx(classes.navbar, headerControls.controls)}>
      <ScrollArea w="100%" style={{ flex: 1 }}>
        <div className={classes.section}>
          {mainNavItems.map((item) => (
            <Link
              key={item.label}
              className={classes.link}
              data-active={isActive(item.path) || undefined}
              aria-current={isActive(item.path) ? "page" : undefined}
              to={item.path}
              onClick={handleNavClick}
              onMouseEnter={item.prefetch}
            >
              <item.icon className={classes.linkIcon} stroke={2} />
              <span>{t(item.label)}</span>
            </Link>
          ))}
        </div>

        <Divider my="xs" />
        <div className={classes.section}>
          <Group justify="space-between" wrap="nowrap" pr="xs">
            <Text component="h2" className={classes.sectionHeader}>
              <Link
                className={classes.sectionLink}
                to="/spaces"
                onClick={handleNavClick}
                onMouseEnter={() => prefetchSpacesPage()}
              >
                {t("Spaces")}
              </Link>
            </Text>
            {isAdmin && (
              <Tooltip label={t("Create space")} withArrow position="right">
                <ActionIcon
                  variant="default"
                  size={18}
                  radius={4}
                  onClick={openCreate}
                  aria-label={t("Create space")}
                >
                  <IconPlus />
                </ActionIcon>
              </Tooltip>
            )}
          </Group>
          {spaces?.items.length === 0 && (
            <Text size="xs" c="dimmed" pl="xs" py={4}>
              Você ainda não participa de nenhum espaço.
            </Text>
          )}
          {spaces?.items.map((space) => (
            <Link
              key={space.id}
              className={classes.spaceItem}
              to={getSpaceUrl(space.slug)}
              onClick={handleNavClick}
              onMouseEnter={() => prefetchSpace(space.slug, space.id)}
            >
              <CustomAvatar
                name={space.name}
                avatarUrl={space.logo}
                type={AvatarIconType.SPACE_ICON}
                color="initials"
                variant="filled"
                size={20}
              />
              <Text size="sm" fw={500} lineClamp={1}>
                {space.name}
              </Text>
            </Link>
          ))}
          {spaces?.meta.hasNextPage && (
            <Link
              className={classes.spaceItem}
              to="/spaces"
              onClick={handleNavClick}
            >
              <Text size="xs" c="dimmed">
                {t("View all")}
              </Text>
            </Link>
          )}
        </div>
      </ScrollArea>

      <div className={classes.bottomSection}>
        <UnstyledButton className={classes.link} onClick={openInvite}>
          <IconUserPlus className={classes.linkIcon} stroke={2} />
          <span>{t("Invite People")}</span>
        </UnstyledButton>
        <Link
          className={classes.link}
          data-active={active.startsWith("/settings") || undefined}
          aria-current={active.startsWith("/settings") ? "page" : undefined}
          to="/settings/account/profile"
          onClick={handleNavClick}
        >
          <IconSettings className={classes.linkIcon} stroke={2} />
          <span>{t("Settings")}</span>
        </Link>
      </div>

      <Modal
        size="550"
        opened={inviteOpened}
        onClose={closeInvite}
        title={t("Invite new members")}
        centered
      >
        <WorkspaceInviteForm onClose={closeInvite} />
      </Modal>

      <Modal
        opened={createOpened}
        onClose={closeCreate}
        title={t("Create space")}
        closeButtonProps={{ "aria-label": t("Close") }}
      >
        <CreateSpaceForm />
      </Modal>
    </div>
  );
}
