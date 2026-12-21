import { atom, useSetAtom } from "jotai";
import { useCallback } from "react";
import { asideStateAtom } from "@/components/layouts/global/hooks/atoms/sidebar-atom.ts";
import { ASIDE_PANEL_ID } from "@/hooks/use-toggle-aside.tsx";
import { getFileUrl } from "@/lib/config.ts";

// Dogy: the attached file shown in the side panel.
export type FilePreview = {
  url: string;
  name: string;
  mime?: string | null;
  size?: number | null;
};

export const FILE_ASIDE_TAB = "file";

export const filePreviewAtom = atom(null as FilePreview | null);

// Wide panel: two thirds of the screen instead of about half.
export const filePreviewWideAtom = atom<boolean>(false);

export function useOpenFilePreview() {
  const setFile = useSetAtom(filePreviewAtom);
  const setAside = useSetAtom(asideStateAtom);

  return useCallback(
    (file: FilePreview) => {
      if (!file?.url) return;
      // Screens without a side panel (a shared public page) open the file in a new tab.
      if (!document.getElementById(ASIDE_PANEL_ID)) {
        window.open(getFileUrl(file.url), "_blank", "noopener,noreferrer");
        return;
      }
      setFile(file);
      setAside({ tab: FILE_ASIDE_TAB, isAsideOpen: true });
    },
    [setFile, setAside],
  );
}
