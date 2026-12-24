import { Spotlight } from "@mantine/spotlight";
import { PhoneClose } from "./phone-close.tsx";
import { IconSearch } from "@tabler/icons-react";
import { Group, VisuallyHidden, Text } from "@mantine/core";
import React, { useState, useMemo, useCallback } from "react";
import { useDebouncedValue } from "@mantine/hooks";
import { useTranslation } from "react-i18next";
import { searchSpotlight, searchSpotlightStore } from "../constants.ts";
import { SearchSpotlightFilters } from "./search-spotlight-filters.tsx";
import { useUnifiedSearch } from "../hooks/use-unified-search.ts";
import { SearchResultItem, TaskResultItem } from "./search-result-item.tsx";
import { useSearchItems } from "@/features/dogy/dogy-api";

/** With pages in the same list, only the first tasks show. */
const TASKS_WITH_PAGES = 5;

interface SearchSpotlightProps {
  spaceId?: string;
}
export function SearchSpotlight({ spaceId }: SearchSpotlightProps) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [debouncedSearchQuery] = useDebouncedValue(query, 300);
  const [filters, setFilters] = useState<{
    spaceId?: string | null;
    spaceArchived?: boolean;
    contentType?: string;
    creatorId?: string | null;
    labelIds?: string[];
    titleOnly?: boolean;
    includeArchived?: boolean;
  }>({
    contentType: "all",
  });

  // Build unified search params
  const searchParams = useMemo(() => {
    const params: any = {
      query: debouncedSearchQuery,
    };

    // Handle space filtering - only pass spaceId if a specific space is selected
    if (filters.spaceId) {
      params.spaceId = filters.spaceId;
    }

    if (filters.creatorId) {
      params.creatorId = filters.creatorId;
    }

    if (filters.labelIds?.length) {
      params.labelIds = filters.labelIds;
    }

    if (filters.titleOnly) {
      params.titleOnly = true;
    }

    if (filters.includeArchived) {
      params.includeArchived = true;
    }

    return params;
  }, [debouncedSearchQuery, filters]);

  const isFilterBrowse =
    (filters.labelIds?.length ?? 0) > 0 ||
    !!filters.creatorId;
  const showPages = filters.contentType !== "task";
  // The creator and the labels are of pages.
  const showTasks = filters.contentType !== "page" && !isFilterBrowse;
  const pages = useUnifiedSearch(searchParams, showPages);
  const tasks = useSearchItems(
    {
      query: debouncedSearchQuery,
      spaceId: filters.spaceId ?? undefined,
      titleOnly: filters.titleOnly,
      includeArchived: filters.includeArchived,
    },
    showTasks,
  );
  const isFetching = pages.isFetching || tasks.isFetching;
  // while the debounce is pending the empty list is not a settled "no results"
  const isQuerySettled = query === debouncedSearchQuery;

  // Determine result type for rendering

  const taskItems = (showTasks && debouncedSearchQuery ? (tasks.data ?? []) : [])
    .slice(0, showPages ? TASKS_WITH_PAGES : undefined)
    .map((item) => (
      <TaskResultItem key={item.id} item={item} showSpace={!filters.spaceId} />
    ));
  const pageItems = (showPages ? (pages.data ?? []) : []).map((result) => (
    <SearchResultItem
      key={result.id}
      result={result}
      isAttachmentResult={false}
      showSpace={!filters.spaceId}
    />
  ));
  const resultItems = [...taskItems, ...pageItems];

  const handleFiltersChange = useCallback((newFilters: any) => {
    setFilters(newFilters);
  }, [setFilters]);

  return (
    <>
      <Spotlight.Root
        size="xl"
        maxHeight={600}
        store={searchSpotlightStore}
        query={query}
        onQueryChange={setQuery}
        scrollable
        overlayProps={{
          backgroundOpacity: 0.55,
        }}
      >
        <Group gap="xs" px="sm" pt="sm" pb="xs">
          <Spotlight.Search
            placeholder={t("Search...")}
            aria-label={t("Search")}
            leftSection={<IconSearch size={20} stroke={1.5} />}
            rightSection={<PhoneClose onClick={searchSpotlight.close} />}
            rightSectionPointerEvents="all"
            rightSectionWidth={44}
            style={{ flex: 1 }}
          />
        </Group>

        <div
          style={{
            padding: "4px 16px",
          }}
        >
          <SearchSpotlightFilters
            onFiltersChange={handleFiltersChange}
            spaceId={spaceId}
          />
        </div>

        <VisuallyHidden role="status" aria-live="polite">
          {(query.length > 0 || isFilterBrowse) && !isFetching
              ? resultItems.length === 0
                ? t("No results found")
                : t("{{count}} results found", { count: resultItems.length })
              : ""}
        </VisuallyHidden>

        <Spotlight.ActionsList>
          {(
            <>
              {query.length === 0 && !isFilterBrowse && resultItems.length === 0 && (
                <Spotlight.Empty>{t("Start typing to search...")}</Spotlight.Empty>
              )}

              {(query.length > 0 || isFilterBrowse) &&
                !isFetching &&
                isQuerySettled &&
                resultItems.length === 0 && (
                  <Spotlight.Empty>{t("No results found...")}</Spotlight.Empty>
                )}

              {taskItems.length > 0 && (
                <Spotlight.ActionsGroup label={t("Tasks")}>
                  {taskItems}
                </Spotlight.ActionsGroup>
              )}
              {pageItems.length > 0 && (
                <Spotlight.ActionsGroup label={t("Pages")}>
                  {pageItems}
                </Spotlight.ActionsGroup>
              )}

              {(query.length > 0 || isFilterBrowse) &&
                isFetching &&
                resultItems.length === 0 && (
                <Spotlight.Empty>
                  <Text size="sm" style={{ marginTop: 10 }}>
                    {t("Searching...")}
                  </Text>
                </Spotlight.Empty>
              )}
            </>
          )}
        </Spotlight.ActionsList>
      </Spotlight.Root>
    </>
  );
}
