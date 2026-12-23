import { pageSymbolText } from "@/components/common/page-symbol";
import { useParams } from "react-router-dom";
import { usePageQuery } from "@/features/page/queries/page-query";
import { FullEditor } from "@/features/editor/full-editor";
import { PagesByLabelContext } from "@/features/editor/components/pages-by-label/pages-by-label-context";
import { TitleEditor } from "@/features/editor/title-editor";
import HistoryModal from "@/features/page-history/components/history-modal";
import PageHeader from "@/features/page/components/header/page-header.tsx";
import { extractPageSlugId } from "@/lib";
import { useGetSpaceBySlugQuery } from "@/features/space/queries/space-query.ts";
import { useCommentDeepLink } from "@/features/comment/hooks/use-comment-deep-link";
import { useTranslation } from "react-i18next";
import React, { useEffect } from "react";
import { useSetAtom } from "jotai";
import { asideStateAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom";
import { EmptyState } from "@/components/ui/empty-state.tsx";
import { IconAlertTriangle } from "@tabler/icons-react";
import { Button } from "@mantine/core";
import { ErrorBoundary } from "react-error-boundary";
import { getPageTitle } from "@/features/page/page.utils";
import { DocumentTitle } from "@/components/ui/document-title.tsx";
import { PageCover } from "@/features/page-cover/components/page-cover.tsx";
import { PageFormattingToolbar } from "@/features/editor/components/fixed-toolbar/fixed-toolbar";
import { useAudience } from "@/features/dogy/components/page-tools";
import { usePageColor } from "@/features/page/hooks/use-page-color";
import { pageColorVar } from "@/features/page/page-color";
import { rootIconImage } from "@/features/dogy/page-icon-image/page-icon-image.ts";
import { PlainVersion } from "@/features/dogy/components/plain-version";
import {
  PageLoadingContent,
  PageLoadError,
  usePageLayout,
} from "./page-loading";
const MemoizedFullEditor = React.memo(FullEditor);
const MemoizedTitleEditor = React.memo(TitleEditor);
const MemoizedPageHeader = React.memo(PageHeader);
const MemoizedHistoryModal = React.memo(HistoryModal);

export default function Page() {
  const { t } = useTranslation();
  const { pageSlug } = useParams();

  return (
    <ErrorBoundary
      resetKeys={[pageSlug]}
      fallbackRender={({ resetErrorBoundary }) => (
        <EmptyState
          icon={IconAlertTriangle}
          title={t("Failed to load page. An error occurred.")}
          action={
            <Button variant="default" size="sm" mt="xs" onClick={resetErrorBoundary}>
              {t("Try again")}
            </Button>
          }
        />
      )}
    >
      <PageContent pageSlug={pageSlug} />
    </ErrorBoundary>
  );
}

function PageContent({ pageSlug }: { pageSlug: string | undefined }) {
  const { t } = useTranslation();
  const { spaceSlug } = useParams();
  const pageId = extractPageSlugId(pageSlug);
  const {
    data: page,
    isPending,
    error: pageError,
    refetch: refetchPage,
  } = usePageQuery({ pageId });
  const spaceQuery = useGetSpaceBySlugQuery(page?.space?.slug ?? spaceSlug);
  const { data: space } = spaceQuery;
  const setAsideState = useSetAtom(asideStateAtom);

  // Keep above useCommentDeepLink so a deep link can reopen the aside.
  useEffect(() => {
    setAsideState({ tab: "", isAsideOpen: false });
  }, [page?.id, setAsideState]);

  useCommentDeepLink(page?.id);

  const canEdit = !page?.deletedAt && (page?.permissions?.canEdit ?? false);
  const canComment =
    canEdit ||
    (space?.settings?.comments?.allowViewerComments === true);

  const [audience] = useAudience(page?.id);
  const showPlain = audience === "nao_tech" && !page?.deletedAt;

  const layout = usePageLayout(page);
  const pageColor = usePageColor(page);
  const loading =
    (isPending && !!pageId) ||
    (!!page && !pageError && !space && spaceQuery.isPending);
  const toolbar = layout.showToolbar && !showPlain && (
    <PageFormattingToolbar pageId={loading ? undefined : page?.id} />
  );

  if (loading) {
    return (
      <div>
        {toolbar}
        <PageLoadingContent {...layout} />
      </div>
    );
  }

  if (pageError || !page || !space) {
    return (
      <PageLoadError
        error={pageError ?? spaceQuery.error}
        onRetry={pageError || !page ? refetchPage : spaceQuery.refetch}
      />
    );
  }

  return (
    page && (
      <PagesByLabelContext.Provider value={{ pageId: page.id, spaceId: page.spaceId }}>
        <div>
          {toolbar}
          <DocumentTitle
            title={`${pageSymbolText(page.icon)} ${getPageTitle(page.title, page.isBase, t)}`.trim()}
            withAppName={false}
          />

          <MemoizedPageHeader readOnly={!canEdit} />

          <PageCover
            key={`cover-${page.id}`}
            page={page}
            editable={canEdit}
            belowToolbar={layout.showToolbar}
          />

          {showPlain ? (
            <PlainVersion
              key={page.id}
              pageId={page.id}
              title={page.title}
              canEdit={canEdit}
            />
          ) : (
            <MemoizedFullEditor
              key={page.id}
              pageId={page.id}
              title={page.title}
              content={page.content}
              slugId={page.slugId}
              spaceId={page.spaceId}
              spaceSlug={page?.space?.slug}
              editable={canEdit}
              creator={page.creator}
              contributors={page.contributors}
              canComment={canComment}
              hasCover={layout.hasCover}
              showToolbar={layout.showToolbar}
              accentColor={pageColor ? pageColorVar(pageColor.color) : undefined}
              pageIcon={page.icon && !pageSymbolText(page.icon) ? page.icon : null}
              iconImage={rootIconImage(page)}
              accentLabel={
                pageColor
                  ? t(pageColor.kind === "folder" ? "Folder" : "Page")
                  : undefined
              }
            />
          )}
          <MemoizedHistoryModal pageId={page.id} />
        </div>
      </PagesByLabelContext.Provider>
    )
  );
}
