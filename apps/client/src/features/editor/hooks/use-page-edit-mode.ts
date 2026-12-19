import { useAtom } from "jotai";
import { currentPageEditModeAtom } from "@/features/editor/atoms/editor-atoms";

/** Whether the open page is being edited or only read, as chosen in its header. */
export function usePageEditMode() {
  const [editMode, changeEditMode] = useAtom(currentPageEditModeAtom);
  return { editMode, changeEditMode };
}
