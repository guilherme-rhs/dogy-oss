import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { ActionIcon, Group, Loader, Text, Tooltip } from "@mantine/core";
import {
  IconArrowsDiagonal,
  IconArrowsDiagonalMinimize2,
  IconDownload,
  IconExternalLink,
  IconFile,
  IconFileTypeDocx,
  IconFileTypePdf,
  IconFileTypePpt,
  IconFileTypeXls,
  IconPhoto,
  IconX,
} from "@tabler/icons-react";
import { useAtom, useAtomValue, useSetAtom } from "jotai";
import { useTranslation } from "react-i18next";
import { useMediaQuery } from "@mantine/hooks";
import { getFileUrl } from "@/lib/config.ts";
import { formatBytes } from "@/lib";
import { asideStateAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { filePreviewAtom, filePreviewWideAtom, FilePreview } from "./file-preview-atom";
import {
  canPreview,
  FileKind,
  getFileKind,
  MAX_PREVIEW_BYTES,
  MAX_TEXT_BYTES,
  READ_IN_BROWSER,
} from "./file-kind";
import { decodeText } from "./decode-text";
import { PreviewError, PreviewMessage } from "./preview-states";
import classes from "./file-preview.module.css";

const DocxViewer = lazy(() => import("./docx-viewer"));
const PptxViewer = lazy(() => import("./pptx-viewer"));
const XlsxViewer = lazy(() => import("./sheet-viewer").then((m) => ({ default: m.XlsxViewer })));
const CsvViewer = lazy(() => import("./sheet-viewer").then((m) => ({ default: m.CsvViewer })));

function kindIcon(kind: FileKind) {
  switch (kind) {
    case "pdf":
      return IconFileTypePdf;
    case "docx":
      return IconFileTypeDocx;
    case "pptx":
      return IconFileTypePpt;
    case "xlsx":
    case "csv":
      return IconFileTypeXls;
    case "image":
      return IconPhoto;
    default:
      return IconFile;
  }
}

type Bytes = { status: "loading" } | { status: "ready"; data: ArrayBuffer } | { status: "failed" } | { status: "too-large" };

// Reads the file with the user's session; the server checks the page permission.
function useFileBytes(src: string, enabled: boolean, limit: number): Bytes {
  const [state, setState] = useState<Bytes>({ status: "loading" });

  useEffect(() => {
    if (!enabled) return;
    const controller = new AbortController();
    setState({ status: "loading" });
    (async () => {
      const res = await fetch(src, { credentials: "include", signal: controller.signal });
      if (!res.ok) throw new Error(String(res.status));
      const length = Number(res.headers.get("content-length") || 0);
      if (length > limit) {
        controller.abort();
        setState({ status: "too-large" });
        return;
      }
      const data = await res.arrayBuffer();
      if (data.byteLength > limit) setState({ status: "too-large" });
      else setState({ status: "ready", data });
    })().catch(() => {
      if (!controller.signal.aborted) setState({ status: "failed" });
    });
    return () => controller.abort();
  }, [src, enabled, limit]);

  return state;
}

function Centered() {
  return (
    <div className={classes.center}>
      <Loader size="sm" />
    </div>
  );
}

function TextViewer({ data }: { data: ArrayBuffer }) {
  const text = useMemo(() => decodeText(data), [data]);
  return <pre className={classes.text}>{text}</pre>;
}

function FileBody({ file, kind, src }: { file: FilePreview; kind: FileKind; src: string }) {
  const { t } = useTranslation();
  const readsBytes = READ_IN_BROWSER.includes(kind);
  const limit = kind === "text" ? MAX_TEXT_BYTES : MAX_PREVIEW_BYTES;
  const knownTooLarge = !!file.size && file.size > limit;
  const bytes = useFileBytes(src, readsBytes && !knownTooLarge, limit);

  if (kind === "legacy-office") {
    return (
      <PreviewMessage
        message={t("This is an older Office format. Save it as .docx, .pptx or .xlsx to see it here.")}
        downloadUrl={src}
      />
    );
  }
  if (!canPreview(kind)) {
    return <PreviewMessage message={t("This file type cannot be previewed yet.")} downloadUrl={src} />;
  }

  switch (kind) {
    case "pdf":
      return <iframe className={classes.frame} src={`${src}#view=FitH`} title={file.name} />;
    case "image":
      return <img className={classes.image} src={src} alt={file.name} />;
    case "audio":
      return (
        <div className={classes.center}>
          <audio controls src={src} style={{ width: "100%" }} />
        </div>
      );
    case "video":
      return <video controls src={src} style={{ width: "100%", display: "block" }} />;
  }

  if (knownTooLarge || bytes.status === "too-large") {
    return (
      <PreviewMessage
        message={t("This file is too large to preview here ({{size}}). Download it to open.", {
          size: formatBytes(file.size || limit),
        })}
        downloadUrl={src}
      />
    );
  }
  if (bytes.status === "failed") return <PreviewError downloadUrl={src} />;
  if (bytes.status === "loading") return <Centered />;

  const data = bytes.data;
  return (
    <Suspense fallback={<Centered />}>
      {kind === "docx" && <DocxViewer data={data} />}
      {kind === "pptx" && <PptxViewer data={data} />}
      {kind === "xlsx" && <XlsxViewer data={data} />}
      {kind === "csv" && <CsvViewer data={data} name={file.name} />}
      {kind === "text" && <TextViewer data={data} />}
    </Suspense>
  );
}

export default function FilePreviewPanel() {
  const { t } = useTranslation();
  const file = useAtomValue(filePreviewAtom);
  const [wide, setWide] = useAtom(filePreviewWideAtom);
  const setAside = useSetAtom(asideStateAtom);
  const isDesktop = useMediaQuery("(min-width: 62em)");

  if (!file) return null;
  const kind = getFileKind(file.name, file.mime);
  const src = getFileUrl(file.url);
  const Icon = kindIcon(kind);
  const close = () => setAside((s) => ({ ...s, isAsideOpen: false }));
  const opensInTab = ["pdf", "image", "text", "audio", "video"].includes(kind);

  return (
    <div className={classes.panel}>
      <div className={classes.header}>
        <Icon size={20} stroke={1.6} style={{ flexShrink: 0 }} />
        <div className={classes.headerName}>
          <Text size="sm" fw={500} truncate="end" title={file.name}>
            {file.name}
          </Text>
          {!!file.size && (
            <Text size="xs" c="dimmed">
              {formatBytes(file.size)}
            </Text>
          )}
        </div>
        <Group gap={2} wrap="nowrap">
          {isDesktop && (
            <Tooltip label={wide ? t("Narrow panel") : t("Wide panel")} withArrow>
              <ActionIcon
                variant="subtle"
                color="gray"
                onClick={() => setWide(!wide)}
                aria-label={wide ? t("Narrow panel") : t("Wide panel")}
                aria-pressed={wide}
              >
                {wide ? <IconArrowsDiagonalMinimize2 size={18} /> : <IconArrowsDiagonal size={18} />}
              </ActionIcon>
            </Tooltip>
          )}
          <Tooltip label={opensInTab ? t("Open in new tab") : t("Download")} withArrow>
            <ActionIcon
              component="a"
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              variant="subtle"
              color="gray"
              aria-label={opensInTab ? t("Open in new tab") : t("Download")}
            >
              {opensInTab ? (
                <IconExternalLink size={18} />
              ) : (
                <IconDownload size={18} />
              )}
            </ActionIcon>
          </Tooltip>
          <Tooltip label={t("Close")} withArrow>
            <ActionIcon variant="subtle" color="gray" onClick={close} aria-label={t("Close")}>
              <IconX size={18} />
            </ActionIcon>
          </Tooltip>
        </Group>
      </div>
      <div className={classes.body}>
        <FileBody key={file.url} file={file} kind={kind} src={src} />
      </div>
    </div>
  );
}
