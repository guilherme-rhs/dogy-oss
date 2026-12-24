import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import cx from "clsx";
import {
  Button,
  Menu,
  Text,
  ScrollArea,
  Switch,
  getDefaultZIndex,
  useMantineTheme,
} from "@mantine/core";
import {
  IconChevronDown,
  IconBuilding,
  IconPlus,
  IconFileDescription,
  IconUser,
  IconTag,
  IconLetterCase,
  IconArchive,
  IconX,
} from "@tabler/icons-react";
import { useTranslation } from "react-i18next";
import {
  useGetSpacesQuery,
  useUnlistedSpaceQuery,
} from "@/features/space/queries/space-query";
import { includeSpace } from "@/features/space/space.utils";
import { SpaceFilterMenu } from "@/features/space/components/space-filter-menu";
import { CreatorFilterMenu } from "@/features/search/components/creator-filter-menu";
import { RadioMenuItem } from "@/components/ui/radio-menu-item";
import { CheckboxMenuItem } from "@/components/ui/checkbox-menu-item";
import { OptionCheck } from "@/components/ui/option-check";
import classes from "./search-spotlight-filters.module.css";
import { LabelFilterMenu } from "./label-filter-menu";

interface SearchSpotlightFiltersProps {
  onFiltersChange?: (filters: any) => void;
  spaceId?: string;
}

export function SearchSpotlightFilters({
  onFiltersChange,
  spaceId,
}: SearchSpotlightFiltersProps) {
  const { t } = useTranslation();
  const theme = useMantineTheme();
  const [selectedSpaceId, setSelectedSpaceId] = useState<string | null>(
    spaceId || null
  );
  const [contentType, setContentType] = useState<string>("all");
  const [selectedCreatorId, setSelectedCreatorId] = useState<string | null>(null);
  const [selectedCreatorName, setSelectedCreatorName] = useState<string | null>(
    null
  );
  const [selectedLabelIds, setSelectedLabelIds] = useState<string[]>([]);
  const [titleOnly, setTitleOnly] = useState(false);
  const [includeArchived, setIncludeArchived] = useState(false);
  const filterMenuTargetRef = useRef<HTMLButtonElement>(null);
  const [openedFilter, setOpenedFilter] = useState<string | null>(null);
  const [visibleFilters, setVisibleFilters] = useState<string[]>([]);

  const { data: spacesData } = useGetSpacesQuery({ limit: 100 });
  const { data: selectedSpace } = useUnlistedSpaceQuery(
    selectedSpaceId,
    spacesData?.items,
  );
  const selectedSpaceData = selectedSpaceId
    ? includeSpace(spacesData?.items ?? [], selectedSpace).find(
        (space) => space.id === selectedSpaceId,
      )
    : null;
  const spaceArchived = !!selectedSpaceData?.archivedAt;

  const contentTypeOptions = [
    { value: "all", label: t("All") },
    { value: "page", label: t("Pages") },
    { value: "task", label: t("Tasks") },
  ];

  useEffect(() => {
    onFiltersChange?.({
      spaceId: selectedSpaceId,
      spaceArchived,
      contentType,
      creatorId: selectedCreatorId,
      labelIds: selectedLabelIds,
      titleOnly,
      includeArchived,
    });
  }, [
    selectedSpaceId,
    spaceArchived,
    contentType,
    selectedCreatorId,
    selectedLabelIds,
    titleOnly,
    includeArchived,
    onFiltersChange,
  ]);

  // the chip can push the open menu's target out of the scrolled row
  useLayoutEffect(() => {
    if (includeArchived) {
      filterMenuTargetRef.current?.scrollIntoView({
        block: "nearest",
        inline: "nearest",
      });
    }
  }, [includeArchived]);

  const handleSpaceSelect = (spaceId: string | null) => {
    setSelectedSpaceId(spaceId);
  };

  const handleCreatorSelect = (user: { id: string; name: string } | null) => {
    setSelectedCreatorId(user?.id ?? null);
    setSelectedCreatorName(user?.name ?? null);
  };

  const handleLabelsSelect = (labelIds: string[]) => {
    setSelectedLabelIds(labelIds);
  };

  const handleChangeContentType = (value: string) => {
    setContentType(value);

    // A task has no label, and its creator is not a filter.
    if (value === "task") {
      setSelectedLabelIds([]);
      setSelectedCreatorId(null);
      setSelectedCreatorName(null);
    }
  };

  const onDemandFilters = [
    { key: "creator", label: t("Created by"), icon: IconUser, available: contentType !== "task" },
    {
      key: "labels",
      label: t("Labels"),
      icon: IconTag,
      available: contentType !== "task",
    },
  ];

  const isFilterVisible = (key: string) => {
    if (openedFilter === key) return true;
    if (key === "creator") return !!selectedCreatorId;
    if (key === "labels")
      return contentType !== "task" && selectedLabelIds.length > 0;
    return false;
  };

  const orderedVisibleFilters = visibleFilters.filter(isFilterVisible);
  const addableFilters = onDemandFilters.filter(
    (filter) => filter.available && !isFilterVisible(filter.key),
  );

  const revealFilter = (key: string) => {
    setVisibleFilters((prev) => [...prev.filter((k) => k !== key), key]);
    setOpenedFilter(key);
  };

  return (
    <ScrollArea
      scrollbars="x"
      scrollbarSize={5}
      classNames={{ content: classes.filtersContainer }}
    >

      <SpaceFilterMenu
        value={selectedSpaceId}
        onChange={handleSpaceSelect}
        currentSpaceId={spaceId}
        position="bottom-start"
        width={250}
        zIndex={getDefaultZIndex("max")}
      >
        <Button
          variant="subtle"
          color="gray"
          size="sm"
          rightSection={<IconChevronDown size={14} />}
          leftSection={<IconBuilding size={16} />}
          className={classes.filterButton}
          fw={500}
        >
          {selectedSpaceId
            ? `${t("Space")}: ${selectedSpaceData?.name || t("Unknown")}`
            : `${t("Space")}: ${t("All spaces")}`}
        </Button>
      </SpaceFilterMenu>

      <Menu
        shadow="md"
        width={220}
        position="bottom-start"
        zIndex={getDefaultZIndex("max")}
      >
        <Menu.Target>
          <Button
            variant="subtle"
            color="gray"
            size="sm"
            rightSection={<IconChevronDown size={14} />}
            leftSection={<IconFileDescription size={16} />}
            className={classes.filterButton}
            fw={500}
          >
            {`${t("Type")}: ${contentTypeOptions.find((opt) => opt.value === contentType)?.label}`}
          </Button>
        </Menu.Target>
        <Menu.Dropdown>
          {contentTypeOptions.map((option) => (
            <Menu.Item
              key={option.value}
              component={RadioMenuItem}
              aria-checked={contentType === option.value}
              onClick={() =>
                contentType !== option.value &&
                handleChangeContentType(option.value)
              }
              rightSection={contentType === option.value ? <OptionCheck /> : null}
            >
              <div>
                <Text size="sm" fw={contentType === option.value ? 500 : undefined}>
                  {option.label}
                </Text>
              </div>
            </Menu.Item>
          ))}
        </Menu.Dropdown>
      </Menu>

      <Button
          variant={titleOnly ? "light" : "subtle"}
          color={titleOnly ? theme.primaryColor : "gray"}
          size="sm"
          radius="xl"
          leftSection={<IconLetterCase size={16} />}
          className={cx(
            classes.filterButton,
            titleOnly && classes.filterButtonActive,
          )}
          fw={500}
          aria-pressed={titleOnly}
          onClick={() => setTitleOnly(!titleOnly)}
        >
          {t("Title only")}
        </Button>

      {orderedVisibleFilters.map((filterKey) => {
        if (filterKey === "creator") {
          return (
            <CreatorFilterMenu
              key="creator"
              value={selectedCreatorId}
              onChange={handleCreatorSelect}
              position="bottom-start"
              width={250}
              zIndex={getDefaultZIndex("max")}
              opened={openedFilter === "creator"}
              onOpenChange={(opened) =>
                setOpenedFilter(opened ? "creator" : null)
              }
            >
              <Button
                variant="subtle"
                color="gray"
                size="sm"
                rightSection={<IconChevronDown size={14} />}
                leftSection={<IconUser size={16} />}
                className={classes.filterButton}
                fw={500}
              >
                {selectedCreatorId
                  ? `${t("Created by")}: ${selectedCreatorName || t("Unknown")}`
                  : `${t("Created by")}: ${t("Anyone")}`}
              </Button>
            </CreatorFilterMenu>
          );
        }

        if (filterKey === "labels") {
          return (
            <LabelFilterMenu
              key="labels"
              value={selectedLabelIds}
              onChange={handleLabelsSelect}
              position="bottom-start"
              width={250}
              zIndex={getDefaultZIndex("max")}
              opened={openedFilter === "labels"}
              onOpenChange={(opened) =>
                setOpenedFilter(opened ? "labels" : null)
              }
            >
              <Button
                variant="subtle"
                color="gray"
                size="sm"
                rightSection={<IconChevronDown size={14} />}
                leftSection={<IconTag size={16} />}
                className={classes.filterButton}
                fw={500}
              >
                {selectedLabelIds.length > 0
                  ? `${t("Labels")} (${selectedLabelIds.length})`
                  : t("Labels")}
              </Button>
            </LabelFilterMenu>
          );
        }

        return null;
      })}

      {includeArchived && (
        <Button
          variant="light"
          size="sm"
          radius="xl"
          leftSection={<IconArchive size={16} />}
          rightSection={<IconX size={14} />}
          className={cx(classes.filterButton, classes.filterButtonActive)}
          fw={500}
          aria-pressed
          onClick={() => {
            setIncludeArchived(false);
            filterMenuTargetRef.current?.focus();
          }}
        >
          {t("Include archived")}
        </Button>
      )}

      <Menu
          shadow="md"
          width={240}
          position="bottom-end"
          zIndex={getDefaultZIndex("max")}
        >
          <Menu.Target>
            <Button
              ref={filterMenuTargetRef}
              variant="subtle"
              color="gray"
              size="sm"
              leftSection={<IconPlus size={16} />}
              className={classes.filterButton}
              style={{ marginLeft: "auto" }}
              fw={500}
            >
              {t("Filter")}
            </Button>
          </Menu.Target>
          <Menu.Dropdown>
            {addableFilters.map((filter) => (
              <Menu.Item
                key={filter.key}
                leftSection={<filter.icon size={16} />}
                onClick={() => revealFilter(filter.key)}
              >
                {filter.label}
              </Menu.Item>
            ))}
            {addableFilters.length > 0 && <Menu.Divider />}
            <Menu.Item
              component={CheckboxMenuItem}
              aria-checked={includeArchived}
              closeMenuOnClick={false}
              leftSection={<IconArchive size={16} />}
              rightSection={
                <Switch
                  checked={includeArchived}
                  readOnly
                  size="sm"
                  tabIndex={-1}
                  aria-hidden
                  style={{ pointerEvents: "none" }}
                />
              }
              onClick={() => setIncludeArchived(!includeArchived)}
            >
              {t("Include archived")}
            </Menu.Item>
          </Menu.Dropdown>
        </Menu>
    </ScrollArea>
  );
}
