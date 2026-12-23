import headerControls from "@/components/layouts/global/header-controls.module.css";
import {
  ActionIcon,
  Divider,
  Group,
  Menu,
  Text,
  Tooltip,
  UnstyledButton,
} from "@mantine/core";
import {
  IconAffiliate,
  IconArrowDown,
  IconDots,
  IconEye,
  IconEyeOff,
  IconFileExport,
  IconHome,
  IconLayoutGrid,
  IconPlus,
  IconSettings,
  IconTrash,
} from "@tabler/icons-react";
import {
  useSpaceWatchStatusQuery,
  useWatchSpaceMutation,
  useUnwatchSpaceMutation,
} from "@/features/space/queries/space-watcher-query.ts";
import classes from "./space-sidebar.module.css";
import React, { useEffect } from "react";
import { useAtom } from "jotai";
import { useMutation } from "@tanstack/react-query";
import { notifications } from "@mantine/notifications";
import { userAtom } from "@/features/user/atoms/current-user-atom";
import { updateUser } from "@/features/user/services/user-service";
import type { PageTreeSort } from "@/features/user/types/user.types";
import { useTreeMutation } from "@/features/page/tree/hooks/use-tree-mutation.ts";
import { Link, useLocation, useParams } from "react-router-dom";
import clsx from "clsx";
import { useDisclosure } from "@mantine/hooks";
import SpaceSettingsModal from "@/features/space/components/settings-modal.tsx";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { getSpaceUrl, isBetaPublicSpaces } from "@/lib/config.ts";
import SpaceTree from "@/features/page/tree/components/space-tree.tsx";
import { useSpaceAbility } from "@/features/space/permissions/use-space-ability.ts";
import {
  SpaceCaslAction,
  SpaceCaslSubject,
} from "@/features/space/permissions/permissions.type.ts";
import PageImportModal from "@/features/page/components/page-import-modal.tsx";
import { useTranslation } from "react-i18next";
import { SwitchSpace } from "./switch-space";
import { PageTreeSortMenu } from "./page-tree-sort-menu";
import ExportModal from "@/components/common/export-modal";
import {
  useFavoriteIds,
  useAddFavoriteMutation,
  useRemoveFavoriteMutation,
} from "@/features/favorite/queries/favorite-query";
import { FavoriteIcon } from "@/features/favorite/components/favorite-icon";
import { mobileSidebarAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { useToggleSidebar } from "@/components/layouts/global/hooks/hooks/use-toggle-sidebar.ts";
import APP_ROUTE from "@/lib/app-route.ts";
import { RoomCount } from "@/features/dogy/room/room-count";
import { useRooms } from "@/features/dogy/room/room-api";
import {
  GENERAL_BRAIN_URL,
  LAST_SPACE_KEY,
  SPACE_MODULES,
  spaceModuleAt,
  spaceModuleUrl,
} from "@/features/dogy/space-modules";

const APP_LINKS = [
  { to: APP_ROUTE.HOME, label: "Home", icon: IconHome },
  { to: GENERAL_BRAIN_URL, label: "Cérebro geral", icon: IconAffiliate },
  { to: APP_ROUTE.SPACES, label: "Spaces", icon: IconLayoutGrid },
];

export function SpaceSidebar() {
  const { t } = useTranslation();
  const location = useLocation();
  const [opened, { open: openSettings, close: closeSettings }] =
    useDisclosure(false);
  const [mobileSidebarOpened] = useAtom(mobileSidebarAtom);
  const toggleMobileSidebar = useToggleSidebar(mobileSidebarAtom);

  const { spaceSlug } = useParams();
  const { data: space } = useGetSpaceBySlugQuery(spaceSlug);

  const spaceRules = space?.membership?.permissions;
  const spaceAbility = useSpaceAbility(spaceRules);
  const canManagePages = spaceAbility.can(
    SpaceCaslAction.Manage,
    SpaceCaslSubject.Page,
  );
  const { handleCreate } = useTreeMutation(space?.id ?? "");
  const [user, setUser] = useAtom(userAtom);
  const sortMutation = useMutation({
    scope: { id: "page-tree-sort" },
    mutationFn: (pageTreeSort: PageTreeSort) => updateUser({ pageTreeSort }),
    onSuccess: (updated) => setUser(updated),
    onError: () => {
      notifications.show({
        message: t("Failed to update setting"),
        color: "red",
      });
    },
  });
  const sortBy = sortMutation.isPending
    ? sortMutation.variables
    : user?.settings?.preferences?.pageTreeSort ?? "tree";

  const activeModule = spaceModuleAt(location.pathname)?.path;
  const { data: rooms } = useRooms();
  const room = rooms?.find(({ spaceId }) => spaceId === space?.id);
  // A room that is off only shows to who can turn it on.
  const modules = SPACE_MODULES.filter(
    ({ path }) => path !== "sala" || room?.enabled || room?.canManage,
  );

  useEffect(() => {
    if (space) localStorage.setItem(LAST_SPACE_KEY, space.slug);
  }, [space]);

  if (!space) {
    return <></>;
  }

  function closeMobileSidebar() {
    if (mobileSidebarOpened) toggleMobileSidebar();
  }

  function handleCreatePage(event: React.MouseEvent<HTMLElement>) {
    // Let the new page's title take focus, not this control.
    event.currentTarget.blur();
    handleCreate(null);
    closeMobileSidebar();
  }

  return (
    <>
      <div className={classes.navbar}>
        <div
          className={clsx(classes.section, headerControls.controls)}
          style={{
            border: "none",
            marginTop: 2,
            marginBottom: 3,
          }}
        >
          <Group
            gap={4}
            wrap="nowrap"
            justify="space-between"
            pr="md"
            style={{ width: "100%" }}
          >
            <SwitchSpace
              spaceName={space?.name}
              spaceSlug={space?.slug}
              spaceIcon={space?.logo}
              isPublished={isBetaPublicSpaces() && space?.isPublished}
              isArchived={!!space?.archivedAt}
            />
            <SpaceMenu
              spaceId={space.id}
              canManagePages={canManagePages}
              onSpaceSettings={openSettings}
            />
          </Group>
        </div>

        <div className={clsx(classes.section, headerControls.controls)}>
          <div className={classes.menuItems}>
            {/* Below this size, the header has no room for these. */}
            {APP_LINKS.map(({ to, label, icon: Icon }) => (
              <UnstyledButton
                key={to}
                component={Link}
                to={to}
                hiddenFrom="md"
                onClick={closeMobileSidebar}
                className={classes.menu}
              >
                <div className={classes.menuItemInner}>
                  <Icon size={18} className={classes.menuItemIcon} stroke={2} />
                  <span>{t(label)}</span>
                </div>
              </UnstyledButton>
            ))}
            <Divider hiddenFrom="md" my={6} />

            <UnstyledButton
              component={Link}
              to={getSpaceUrl(spaceSlug)}
              onClick={closeMobileSidebar}
              className={clsx(
                classes.menu,
                location.pathname.toLowerCase() === getSpaceUrl(spaceSlug)
                  ? classes.activeButton
                  : "",
              )}
            >
              <div className={classes.menuItemInner}>
                <IconHome
                  size={18}
                  className={classes.menuItemIcon}
                  stroke={2}
                />
                <span>{space.homePage ? "Página inicial" : "Páginas do espaço"}</span>
              </div>
            </UnstyledButton>

            {modules.map(({ path, label, icon: Icon }) => (
              <UnstyledButton
                key={path}
                component={Link}
                to={spaceModuleUrl(space.slug, path)}
                onClick={closeMobileSidebar}
                aria-current={path === activeModule ? "page" : undefined}
                className={clsx(
                  classes.menu,
                  path === activeModule && classes.activeButton,
                )}
              >
                <div className={classes.menuItemInner}>
                  <Icon
                    size={18}
                    className={classes.menuItemIcon}
                    stroke={2}
                  />
                  <span>{label}</span>
                </div>
                {path === "sala" && room?.enabled && (
                  <RoomCount unread={room.unread} mentions={room.mentions} />
                )}
              </UnstyledButton>
            ))}
          </div>
        </div>

        <div className={clsx(classes.section, classes.sectionPages)}>
          <Group
            className={clsx(classes.pagesHeader, headerControls.controls)}
            justify="space-between"
            wrap="nowrap"
          >
            <Group gap={6} wrap="nowrap">
              <Text size="xs" fw={500} c="dimmed">
                {t("Pages")}
              </Text>
              <PageTreeSortMenu
                value={sortBy}
                onChange={sortMutation.mutate}
                canReorder={canManagePages}
              />
            </Group>

            <Group gap="xs" wrap="nowrap">
              {canManagePages && (
                <Tooltip label={t("Create page")} withArrow position="right">
                  <ActionIcon
                    variant="default"
                    size={18}
                    radius={4}
                    onClick={handleCreatePage}
                    aria-label={t("Create page")}
                  >
                    <IconPlus />
                  </ActionIcon>
                </Tooltip>
              )}
            </Group>
          </Group>

          <div className={classes.pages}>
            <SpaceTree
              spaceId={space.id}
              sortBy={sortBy}
              readOnly={!canManagePages}
            />
          </div>
        </div>
      </div>

      <SpaceSettingsModal
        opened={opened}
        onClose={closeSettings}
        spaceId={space?.slug}
      />
    </>
  );
}

interface SpaceMenuProps {
  spaceId: string;
  canManagePages: boolean;
  onSpaceSettings: () => void;
}
function SpaceMenu({
  spaceId,
  canManagePages,
  onSpaceSettings,
}: SpaceMenuProps) {
  const { t } = useTranslation();
  const { spaceSlug } = useParams();
  const [importOpened, { open: openImportModal, close: closeImportModal }] =
    useDisclosure(false);
  const [exportOpened, { open: openExportModal, close: closeExportModal }] =
    useDisclosure(false);
  const [
    templatePickerOpened,
    { open: openTemplatePicker, close: closeTemplatePicker },
  ] = useDisclosure(false);

  const { data: watchStatus } = useSpaceWatchStatusQuery(spaceId);
  const watchMutation = useWatchSpaceMutation();
  const unwatchMutation = useUnwatchSpaceMutation();
  const isWatching = watchStatus?.watching ?? false;

  const favoriteIds = useFavoriteIds("space");
  const addFavoriteMutation = useAddFavoriteMutation();
  const removeFavoriteMutation = useRemoveFavoriteMutation();
  const isFavorited = favoriteIds.has(spaceId);

  const handleToggleFavorite = () => {
    const params = { type: "space" as const, spaceId };
    if (isFavorited) {
      removeFavoriteMutation.mutate(params);
    } else {
      addFavoriteMutation.mutate(params);
    }
  };

  const handleToggleWatch = () => {
    if (isWatching) {
      unwatchMutation.mutate(spaceId);
    } else {
      watchMutation.mutate(spaceId);
    }
  };

  return (
    <>
      <Menu width={200} shadow="md" withArrow>
        <Menu.Target>
          <Tooltip label={t("Space menu")} withArrow position="top">
            <ActionIcon
              variant="default"
              size={18}
              radius={4}
              aria-label={t("Space menu")}
            >
              <IconDots />
            </ActionIcon>
          </Tooltip>
        </Menu.Target>

        <Menu.Dropdown>
          <Menu.Item
            onClick={handleToggleFavorite}
            leftSection={<FavoriteIcon favorited={isFavorited} />}
          >
            {isFavorited ? t("Remove from favorites") : t("Add to favorites")}
          </Menu.Item>

          <Menu.Item
            onClick={handleToggleWatch}
            leftSection={
              isWatching ? <IconEyeOff size={16} /> : <IconEye size={16} />
            }
          >
            {isWatching ? t("Stop watching space") : t("Watch space")}
          </Menu.Item>

          {canManagePages && (
            <>
              <Menu.Divider />

              <Menu.Item
                onClick={openImportModal}
                leftSection={<IconArrowDown size={16} />}
              >
                {t("Import pages")}
              </Menu.Item>

              <Menu.Item
                  onClick={openExportModal}
                  leftSection={<IconFileExport size={16} />}
                >
                  {t("Export space")}
                </Menu.Item>

              <Menu.Divider />

              <Menu.Item
                component={Link}
                to={`/s/${spaceSlug}/trash`}
                leftSection={<IconTrash size={16} />}
              >
                {t("Trash")}
              </Menu.Item>
            </>
          )}

          <Menu.Divider />
          <Menu.Item
            onClick={onSpaceSettings}
            leftSection={<IconSettings size={16} />}
          >
            {t("Space settings")}
          </Menu.Item>
        </Menu.Dropdown>
      </Menu>

      {canManagePages && (
        <>
          <PageImportModal
            spaceId={spaceId}
            open={importOpened}
            onClose={closeImportModal}
          />

          <ExportModal
            type="space"
            id={spaceId}
            open={exportOpened}
            onClose={closeExportModal}
          />
        </>
      )}

    </>
  );
}
