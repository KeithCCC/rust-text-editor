import type { EditorSnapshot } from "./components/MarkdownEditor";
import type { ViewMode } from "./viewMode";
import { RecoveryDraftQueue } from "./recoveryDraftQueue";
import { deleteRecoveryDraft, writeRecoveryDraft } from "./tauri";

export function fileKey(path: string | null) {
  return path?.replace(/^\\\\\?\\UNC\\/i, "\\\\").replace(/^\\\\\?\\/, "").replace(/\\/g, "/").toLowerCase();
}

export function createTab(mode: ViewMode, currentFile: string | null = null, content = "",
  id: string = crypto.randomUUID(), modified = false) {
  return {
    id, mode, currentFile, content, modified,
    snapshot: undefined as EditorSnapshot | undefined,
    editorTop: 0, previewTop: 0, query: "", searching: false,
    recovery: new RecoveryDraftQueue(draft => writeRecoveryDraft(draft, id), () => deleteRecoveryDraft(id)),
  };
}

export type Tab = ReturnType<typeof createTab>;
