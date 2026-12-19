import { flushSync } from "react-dom";
import { listen } from "@tauri-apps/api/event";
import { createTab, fileKey, type Tab } from "./tabs";
import { TabStrip } from "./components/TabStrip";
import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { CSSProperties } from "react";
import { getCurrentWebview } from "@tauri-apps/api/webview";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open, save } from "@tauri-apps/plugin-dialog";
import { openUrl } from "@tauri-apps/plugin-opener";
import { BUILD_INFO } from "./buildInfo";
import { ColorSchemeSettings } from "./components/ColorSchemeSettings";
import { COLOR_SCHEME_STORAGE_KEY, CUSTOM_COLOR_SCHEME_STORAGE_KEY, colorSchemeStyle, parseColorScheme, type ColorScheme } from "./colorScheme";
import { colorPresetName } from "./colorSchemePresets";
import { bindFontZoom, zoomFontSize } from "./fontZoom";
import { resolveInitialAppLanguage, type AppLanguage } from "./appLanguage";
import { formatBuildLabel } from "./buildLabel";
import { isPrimaryShortcut } from "./keyboardShortcuts";
import {
  DocumentActionGate,
  LatestValue,
  installNativeCloseListener,
  installNativeDragDropListener,
  runCloseRequestSafely,
  runExclusiveDocumentAction,
  runSaveOperationSafely,
} from "./appSafety";
import { HelpDialog } from "./components/HelpDialog";
import { FormattingFeedback } from "./components/FormattingFeedback";
import { DecisionDialog } from "./components/DecisionDialog";
import type { ExcalidrawEditorHandle } from "./components/ExcalidrawEditor";
import { MarkdownEditor, type MarkdownEditorHandle } from "./components/MarkdownEditor";
import { MarkdownFormatMenu, MarkdownToolbar } from "./components/MarkdownToolbar";
import { MarkdownPreview, type MarkdownPreviewHandle } from "./components/MarkdownPreview";
import { MenuCheckboxItem, MenuRadioItem } from "./components/MenuRadioItem";
import { OutlinePanel } from "./components/OutlinePanel";
import { ViewModeSwitcher } from "./components/ViewModeSwitcher";
import { logDebug } from "./debugLog";
import {
  runApplicationCloseTransition,
  type UnsavedDecision,
} from "./documentLifecycle";
import { getDocumentSafetyText } from "./documentSafetyText";
import { buildStandaloneHtml, markdownToHtml } from "./exportHtml";
import { createUntitledDocument, defaultSaveAsPath, fileNameFromPath, formatDocumentTitle } from "./fileDocument";
import { formatJsonContent } from "./jsonFormatting";
import {
  EMPTY_FORMATTING_ANNOUNCEMENT,
  nextFormattingAnnouncement,
  shouldShowToolbarHint,
  TOOLBAR_HINT_STORAGE_KEY,
} from "./formattingGuidance";
import {
  readFormattingToolbarVisibility,
  writeFormattingToolbarVisibility,
} from "./formattingToolbarPreference";
import { getFormattingUi } from "./formattingUi";
import { handleMenuKeyDown } from "./menuKeyboard";
import { shouldDismissMenuForPointerTarget } from "./menuBehavior";
import type { FormattingContext, MarkdownCommand } from "./markdownFormatting";
import { parseMarkdownOutline, type OutlineHeading } from "./markdownOutline";
import { type RecoveryDraft } from "./recoveryDraftQueue";
import { parseRecentFiles, removeRecentFile, updateRecentFiles } from "./recentFiles";
import { isTauriRuntime } from "./tauriRuntime";
import { synchronizeDocumentTitle } from "./documentTitleSync";
import {
  canonicalFile,
  takeIncomingPaths,
  exportPdf,
  deleteRecoveryDraft,
  exitApp,
  getFileProperties,
  getStartupFilePath,
  readExcalidrawFile,
  readRecoveryDraft,
  readTextFile,
  resolveRelativePath,
  writeTextFile,
} from "./tauri";
import type { FileProperties } from "./tauri";
import type { EditorError, ExcalidrawScene } from "./types";
import { saveCurrentWindowState } from "./windowState";
import { cycleViewMode, resolveStartupMode, resolveViewMode, type ViewMode } from "./viewMode";
import {
  resolvePaneVisibility,
  shouldCycleViewMode,
  splitOrientationForWidth,
  splitPercentFromKey,
  splitPercentFromPointer,
  type SplitOrientation,
} from "./responsiveLayout";

const ExcalidrawEditor = lazy(() =>
  import("./components/ExcalidrawEditor").then((module) => ({
    default: module.ExcalidrawEditor,
  })),
);

type ExcalidrawSession = {
  path: string;
  scene: ExcalidrawScene | null;
};

type ThemeMode = "system" | "light" | "dark";
type MenuId = "file" | "edit" | "view" | "help";

const THEME_STORAGE_KEY = "koharu-theme";
const EDITOR_MODE_STORAGE_KEY = "koharu-editor-mode";
const STARTUP_MODE_STORAGE_KEY = "koharu-startup-mode";
const LEGACY_THEME_STORAGE_KEY = "hotaru-theme";
const LANGUAGE_STORAGE_KEY = "koharu-language";
const SPLIT_STORAGE_KEY = "koharu-split";
const LEGACY_SPLIT_STORAGE_KEY = "hotaru-split";
const EDITOR_FONT_SIZE_STORAGE_KEY = "koharu-editor-font-size";
const EDITOR_LINE_HEIGHT_STORAGE_KEY = "koharu-editor-line-height";
const PREVIEW_FONT_SIZE_STORAGE_KEY = "koharu-preview-font-size";
const PREVIEW_LINE_HEIGHT_STORAGE_KEY = "koharu-preview-line-height";
const UI_FONT_SIZE_STORAGE_KEY = "koharu-ui-font-size";
const RECENT_FILES_STORAGE_KEY = "koharu-recent-files";
const PREVIEW_UPDATE_DELAY_MS = 350;
const LARGE_DOCUMENT_PREVIEW_UPDATE_DELAY_MS = 700;
const LARGE_DOCUMENT_CHAR_THRESHOLD = 120_000;

const UI_TEXT = {
  en: {
    help: "Help",
    howToUseKoharu: "How to use Koharu",
    file: "File",
    edit: "Edit",
    formattingToolbar: "Formatting toolbar",
    view: "View",
    settings: "Settings",
    search: "Search",
    format: "Format",
    new: "New",
    open: "Open...",
    save: "Save",
    saveAs: "Save As...",
    exportHtml: "Export as HTML...",
    exportPdf: "Export as PDF...",
    pdfExporting: "Creating PDF…",
    pdfSaved: "PDF saved",
    fileProperties: "File Properties...",
    history: "History",
    noRecentFiles: "No Recent Files",
    recentFiles: "Recent Files",
    clearRecentFiles: "Clear Recent Files",
    removeRecentFile: "Remove from recent files",
    exit: "Exit",
    systemTheme: "System Theme",
    lightTheme: "Light Theme",
    darkTheme: "Dark Theme",
    englishUi: "English UI",
    japaneseUi: "Japanese UI",
    previewPane: "Preview Pane",
    resetSplit: "Reset Split",
    appearance: "Display settings...",
    find: "Find",
    bold: "Bold",
    italic: "Italic",
    insertLink: "Insert Link",
    formatJson: "Format JSON",
    editor: "Editor",
    preview: "Preview",
    editMode: "Edit",
    splitMode: "Split",
    previewMode: "Preview",
    outline: "Outline",
    noHeadings: "No headings found",
    untitled: "Untitled",
    updating: "Updating...",
    markdownPreview: "Markdown preview",
    fileStatus: "File:",
    saved: "Saved",
    unsaved: "Unsaved",
    previewOn: "Preview: On",
    previewOff: "Preview: Off",
    lines: "Lines:",
    chars: "Chars:",
    showPreview: "Show Preview",
    hidePreview: "Hide Preview",
    dropToOpen: "Drop to open",
    dropDescription: "Drop text files here to open them in tabs.",
    findText: "Find text",
    noSearch: "No search",
    previous: "Previous",
    next: "Next",
    clear: "Clear",
    close: "Close",
    dismiss: "Dismiss",
    showFormattingToolbar: "Show formatting toolbar",
    hideFormattingToolbar: "Hide formatting toolbar",
    toolbarHintTitle: "Formatting tip",
    toolbarHintBody: "Select text and choose a formatting button. Use Split to check the finished result.",
    unsavedDiscard: "The current file has unsaved changes. Discard them?",
    unsavedExit: "The current file has unsaved changes. Exit anyway?",
    openFailed: "Open failed",
    saveFailed: "Save failed",
    exportFailed: "Export failed",
    filePropertiesUnavailable: "File properties unavailable",
    saveBeforeProperties: "Save the file before viewing file properties.",
    saveBeforeOpeningLink: "Save this document before opening a relative Markdown link.",
    filePropertiesFailed: "File properties failed",
    jsonFormatFailed: "JSON format failed",
    linkOpenFailed: "Link open failed",
    reloadFailed: "Reload failed",
    startupOpenFailed: "Startup open failed",
    excalidrawSaveFailed: "Excalidraw save failed",
    loadingExcalidraw: "Loading Excalidraw...",
    appearanceTitle: "Display settings",
    appearanceDescription: "Startup mode, text size, line spacing, and colors",
    startupMode: "Startup mode",
    lastMode: "Last selected mode",
    editorFontSize: "Editor Font Size",
    editorLineHeight: "Editor Line Height",
    previewFontSize: "Preview Font Size",
    previewLineHeight: "Preview Line Height",
    interfaceFontSize: "Interface Font Size",
    resetAppearance: "Reset display settings",
    path: "Path",
    created: "Created",
    modified: "Modified",
    size: "Size",
    unavailable: "Unavailable",
    bytes: "bytes",
  },
  ja: {
    help: "ヘルプ",
    howToUseKoharu: "Koharuの使い方",
    file: "ファイル",
    edit: "編集",
    formattingToolbar: "書式ツールバー",
    view: "表示",
    settings: "設定",
    search: "検索",
    format: "書式",
    new: "新規",
    open: "開く...",
    save: "保存",
    saveAs: "名前を付けて保存...",
    exportHtml: "HTMLとしてエクスポート...",
    exportPdf: "PDFとしてエクスポート...",
    pdfExporting: "PDFを作成中…",
    pdfSaved: "PDFを保存しました",
    fileProperties: "ファイル情報...",
    history: "履歴",
    noRecentFiles: "最近使ったファイルはありません",
    recentFiles: "最近使ったファイル",
    clearRecentFiles: "履歴をすべて削除",
    removeRecentFile: "履歴から削除",
    exit: "終了",
    systemTheme: "システムテーマ",
    lightTheme: "ライトテーマ",
    darkTheme: "ダークテーマ",
    englishUi: "英語UI",
    japaneseUi: "日本語UI",
    previewPane: "プレビュー",
    resetSplit: "分割をリセット",
    appearance: "表示設定...",
    find: "検索",
    bold: "太字",
    italic: "斜体",
    insertLink: "リンクを挿入",
    formatJson: "JSON整形",
    editor: "エディタ",
    preview: "プレビュー",
    editMode: "編集",
    splitMode: "分割",
    previewMode: "プレビュー",
    outline: "アウトライン",
    noHeadings: "見出しがありません",
    untitled: "無題",
    updating: "更新中...",
    markdownPreview: "Markdownプレビュー",
    fileStatus: "ファイル:",
    saved: "保存済み",
    unsaved: "未保存",
    previewOn: "プレビュー: オン",
    previewOff: "プレビュー: オフ",
    lines: "行:",
    chars: "文字:",
    showPreview: "プレビューを表示",
    hidePreview: "プレビューを隠す",
    dropToOpen: "ドロップして開く",
    dropDescription: "ここにドロップするとファイルごとにタブで開きます。",
    findText: "検索語",
    noSearch: "検索なし",
    previous: "前へ",
    next: "次へ",
    clear: "クリア",
    close: "閉じる",
    dismiss: "閉じる",
    showFormattingToolbar: "書式バーを表示する",
    hideFormattingToolbar: "書式バーを隠す",
    toolbarHintTitle: "書式設定のヒント",
    toolbarHintBody: "文字を選択して書式ボタンを選びます。分割表示で仕上がりを確認できます。",
    unsavedDiscard: "現在のファイルには未保存の変更があります。破棄しますか?",
    unsavedExit: "現在のファイルには未保存の変更があります。終了しますか?",
    openFailed: "開くことに失敗しました",
    saveFailed: "保存に失敗しました",
    exportFailed: "エクスポートに失敗しました",
    filePropertiesUnavailable: "ファイル情報を表示できません",
    saveBeforeProperties: "ファイル情報を見る前に保存してください。",
    saveBeforeOpeningLink: "相対Markdownリンクを開く前に、この文書を保存してください。",
    filePropertiesFailed: "ファイル情報の取得に失敗しました",
    jsonFormatFailed: "JSON整形に失敗しました",
    linkOpenFailed: "リンクを開けませんでした",
    reloadFailed: "再読み込みに失敗しました",
    startupOpenFailed: "起動時のファイル読み込みに失敗しました",
    excalidrawSaveFailed: "Excalidrawの保存に失敗しました",
    loadingExcalidraw: "Excalidrawを読み込み中...",
    appearanceTitle: "表示設定",
    appearanceDescription: "起動時のモード、文字サイズ、行間、配色",
    startupMode: "起動時のモード",
    lastMode: "前回選択したモード",
    editorFontSize: "エディタ文字サイズ",
    editorLineHeight: "エディタ行間",
    previewFontSize: "プレビュー文字サイズ",
    previewLineHeight: "プレビュー行間",
    interfaceFontSize: "UI文字サイズ",
    resetAppearance: "表示設定をリセット",
    path: "パス",
    created: "作成日時",
    modified: "更新日時",
    size: "サイズ",
    unavailable: "利用不可",
    bytes: "バイト",
  },
} as const;

function readStoredValue(key: string, legacyKey?: string) {
  try {
    const storage = window.localStorage;
    return storage.getItem(key) ?? (legacyKey ? storage.getItem(legacyKey) : null);
  } catch {
    return null;
  }
}

function readStoredColorScheme(key: string): ColorScheme | null {
  const saved = readStoredValue(key);
  try {
    return saved ? parseColorScheme(saved) : null;
  } catch {
    return null;
  }
}

function readStoredNumber(key: string, fallback: number, min: number, max: number) {
  const value = Number(readStoredValue(key));
  return Number.isFinite(value) && value >= min && value <= max ? value : fallback;
}

function writeStoredValue(key: string, value: string) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Preferences remain in memory when browser storage is unavailable.
  }
}

function getDocumentStats(markdown: string) {
  if (markdown.length === 0) {
    return { lines: 0, chars: 0 };
  }

  let lines = 1;
  for (let index = 0; index < markdown.length; index += 1) {
    const char = markdown[index];
    if (char === "\n") {
      lines += 1;
    } else if (char === "\r" && markdown[index + 1] !== "\n") {
      lines += 1;
    }
  }

  return { lines, chars: markdown.length };
}

function formatFileDate(value: number | null) {
  if (value === null) {
    return "Unavailable";
  }

  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "medium",
  }).format(new Date(value));
}

export default function App() {
  const initialDocument = useMemo(() => createUntitledDocument(), []);
  const [content, setContent] = useState(initialDocument.content);
  const [documentSessionId, setDocumentSessionId] = useState(0);
  const [currentFile, setCurrentFile] = useState<string | null>(initialDocument.path);
  const [recentFiles, setRecentFiles] = useState(() => parseRecentFiles(
    readStoredValue(RECENT_FILES_STORAGE_KEY),
  ));
  const [modified, setModified] = useState(initialDocument.modified);
  const [error, setError] = useState<EditorError | null>(null);
  const [isFileDragOver, setIsFileDragOver] = useState(false);
  const [fileProperties, setFileProperties] = useState<FileProperties | null>(null);
  const [isAppearanceSettingsOpen, setIsAppearanceSettingsOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isToolbarHintVisible, setIsToolbarHintVisible] = useState(() => shouldShowToolbarHint(
    readStoredValue(TOOLBAR_HINT_STORAGE_KEY),
  ));
  const [isFormattingToolbarVisible, setIsFormattingToolbarVisible] = useState(
    readFormattingToolbarVisibility,
  );
  const [formattingAnnouncement, setFormattingAnnouncement] = useState(EMPTY_FORMATTING_ANNOUNCEMENT);
  const [isOutlineVisible, setIsOutlineVisible] = useState(false);
  const [previewContent, setPreviewContent] = useState(initialDocument.content);
  const [isPreviewPending, setIsPreviewPending] = useState(false);
  const [previewRefreshToken, setPreviewRefreshToken] = useState(0);
  const [startupMode, setStartupMode] = useState(() => resolveStartupMode(readStoredValue(STARTUP_MODE_STORAGE_KEY)));
  const [editorMode, setEditorMode] = useState<ViewMode>(() =>
    startupMode === "last" ? resolveViewMode(readStoredValue(EDITOR_MODE_STORAGE_KEY)) : startupMode,
  );
  const [formattingContext, setFormattingContext] = useState<FormattingContext>({
    headingLevel: null,
    bold: false,
    italic: false,
    strikethrough: false,
    inlineCode: false,
  });
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const saved = readStoredValue(THEME_STORAGE_KEY, LEGACY_THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  });
  const [appLanguage, setAppLanguage] = useState<AppLanguage>(() => {
    return resolveInitialAppLanguage(
      readStoredValue(LANGUAGE_STORAGE_KEY),
      navigator.languages.length > 0 ? navigator.languages : [navigator.language],
    );
  });
  const [editorFontSize, setEditorFontSize] = useState(() => readStoredNumber(EDITOR_FONT_SIZE_STORAGE_KEY, 14, 10, 28));
  const [colorScheme, setColorScheme] = useState(() => readStoredColorScheme(COLOR_SCHEME_STORAGE_KEY));
  const [customScheme, setCustomScheme] = useState(() => readStoredColorScheme(CUSTOM_COLOR_SCHEME_STORAGE_KEY));
  const changeColorScheme = (next: ColorScheme | null) => {
    if (colorScheme && colorPresetName(colorScheme) === "Custom" && colorPresetName(next) !== "Custom") {
      setCustomScheme(colorScheme);
      writeStoredValue(CUSTOM_COLOR_SCHEME_STORAGE_KEY, JSON.stringify(colorScheme));
    }
    setColorScheme(next);
  };
  const [systemDark, setSystemDark] = useState(() => window.matchMedia("(prefers-color-scheme: dark)").matches);
  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const update = () => setSystemDark(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    writeStoredValue(COLOR_SCHEME_STORAGE_KEY, colorScheme ? JSON.stringify(colorScheme) : "");
  }, [colorScheme]);
  const [editorLineHeight, setEditorLineHeight] = useState(() => readStoredNumber(EDITOR_LINE_HEIGHT_STORAGE_KEY, 1.55, 1.1, 2.4));
  const [previewFontSize, setPreviewFontSize] = useState(() => readStoredNumber(PREVIEW_FONT_SIZE_STORAGE_KEY, 16, 10, 30));
  const [previewLineHeight, setPreviewLineHeight] = useState(() => readStoredNumber(PREVIEW_LINE_HEIGHT_STORAGE_KEY, 1.65, 1.1, 2.4));
  const [uiFontSize, setUiFontSize] = useState(() => readStoredNumber(UI_FONT_SIZE_STORAGE_KEY, 13, 10, 18));
  const [splitPercent, setSplitPercent] = useState(() => {
    const saved = Number(readStoredValue(SPLIT_STORAGE_KEY, LEGACY_SPLIT_STORAGE_KEY));
    return Number.isFinite(saved) && saved >= 25 && saved <= 75 ? saved : 58;
  });
  const [splitOrientation, setSplitOrientation] = useState<SplitOrientation>(() => (
    splitOrientationForWidth(window.innerWidth)
  ));
  const pdfExportPendingRef = useRef(false);
  const [isPdfExporting, setIsPdfExporting] = useState(false);
  const [pdfExportStatus, setPdfExportStatus] = useState("");
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isFormatOpen, setIsFormatOpen] = useState(false);
  const [isRecentFilesOpen, setIsRecentFilesOpen] = useState(false);
  const [activeMenu, setActiveMenu] = useState<MenuId | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [isNoteSearchVisible, setIsNoteSearchVisible] = useState(false);
  const [activeSearchIndex, setActiveSearchIndex] = useState(0);
  const [hasSearchSelection, setHasSearchSelection] = useState(false);
  const [isDraggingSplit, setIsDraggingSplit] = useState(false);
  const [excalidrawSession, setExcalidrawSession] = useState<ExcalidrawSession | null>(null);
  const [excalidrawDirty, setExcalidrawDirty] = useState(false);
  const [isUnsavedPromptOpen, setIsUnsavedPromptOpen] = useState(false);
  const [drafts, setDrafts] = useState<[string, RecoveryDraft][]>([]);
  const [draftId, startupRecoveryDraft] = drafts[0] ?? [null, null];
  const [pendingStartupPath, setPendingStartupPath] = useState<string | null>(null);
  const [resumeStartupPathAfterRecovery, setResumeStartupPathAfterRecovery] = useState(false);
  const [isStartupResolutionPending, setIsStartupResolutionPending] = useState(isTauriRuntime);
  const [isDocumentTransitionPending, setIsDocumentTransitionPending] = useState(false);
  const [isDirectSavePending, setIsDirectSavePending] = useState(false);
  const [isRelativeLinkPreflightPending, setIsRelativeLinkPreflightPending] = useState(false);
  const menubarRef = useRef<HTMLElement | null>(null);
  const helpMenuButtonRef = useRef<HTMLButtonElement | null>(null);
  const workspaceRef = useRef<HTMLElement | null>(null);
  const editorRef = useRef<MarkdownEditorHandle | null>(null);
  const excalidrawEditorRef = useRef<ExcalidrawEditorHandle | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<MarkdownPreviewHandle | null>(null);
  const isSyncingScrollRef = useRef(false);
  const syncScrollFrameRef = useRef<number | null>(null);
  const unsavedPromptRef = useRef<{
    promise: Promise<UnsavedDecision>;
    resolve: (decision: UnsavedDecision) => void;
  } | null>(null);
  const transitionInProgressRef = useRef(false);
  const lastRecoveryWriteMsRef = useRef(0);
  const startupLoadedRef = useRef(false);
  const lastHandledEditorFocusSessionRef = useRef<number | null>(null);
  const [firstTab] = useState(() => createTab(editorMode));
  const tabs = useRef([firstTab]);
  const active = useRef(firstTab);
  const recoveryQueueRef = useRef(firstTab.recovery);
  const actionGateRef = useRef(
    new DocumentActionGate(isTauriRuntime() ? ["startup"] : []),
  );
  const latestDocumentRef = useRef(new LatestValue({ content, currentFile, modified }));
  const latestDocumentSessionIdRef = useRef(documentSessionId);
  const pendingEditorPreparationRef = useRef<{
    sessionId: number;
    promise: Promise<boolean>;
  } | null>(null);
  const openDialogInProgressRef = useRef(false);
  const latestExcalidrawDirtyRef = useRef(false);
  const latestCloseRequestRef = useRef<() => Promise<unknown>>(async () => false);
  const closeErrorReporterRef = useRef<(error: unknown) => void>(() => undefined);
  const latestDroppedPathOpenRef = useRef<(...paths: string[]) => Promise<unknown>>(async () => false);
  const dragDropErrorReporterRef = useRef<(error: unknown) => void>(() => undefined);
  const startupRecoveryDecisionInProgressRef = useRef(false);

  const preparePendingDocumentEdits = useCallback(async () => {
    const sessionId = latestDocumentSessionIdRef.current;
    let pending = pendingEditorPreparationRef.current;
    if (!pending || pending.sessionId !== sessionId) {
      const promise = editorRef.current?.preparePendingEdits() ?? Promise.resolve(true);
      pending = { sessionId, promise };
      pendingEditorPreparationRef.current = pending;
      const clearPending = () => {
        if (pendingEditorPreparationRef.current?.promise === promise) {
          pendingEditorPreparationRef.current = null;
        }
      };
      void promise.then(clearPending, clearPending);
    }

    const prepared = await pending.promise;
    return prepared && latestDocumentSessionIdRef.current === sessionId;
  }, []);

  const selectEditorMode = useCallback(async (mode: ViewMode) => {
    if (!(await preparePendingDocumentEdits()) || actionGateRef.current.isBlocked()) return false;
    setEditorMode(mode);
    writeStoredValue(EDITOR_MODE_STORAGE_KEY, mode);
    return true;
  }, [preparePendingDocumentEdits]);

  const isNativeRuntime = isTauriRuntime();
  const isSplitMode = editorMode === "split";
  const { editorVisible: isEditorVisible, previewVisible: isPreviewVisible } = resolvePaneVisibility(editorMode);
  const text = UI_TEXT[appLanguage];
  const formattingUi = getFormattingUi(appLanguage);
  const unsavedResourceNames = [
    ...(modified ? [currentFile || text.untitled + " " + (tabs.current.indexOf(active.current) + 1)] : []),
    ...(excalidrawDirty && excalidrawSession ? [fileNameFromPath(excalidrawSession.path)] : []),
  ].filter((name, index, names) => names.indexOf(name) === index);
  const safetyText = getDocumentSafetyText(
    appLanguage,
    unsavedResourceNames.join(" / ") || fileNameFromPath(currentFile),
  );
  const isDocumentSafetyActive = isStartupResolutionPending
    || isDocumentTransitionPending
    || isDirectSavePending
    || isRelativeLinkPreflightPending
    || isUnsavedPromptOpen;
  const isDecisionModalOpen = isUnsavedPromptOpen || !!startupRecoveryDraft;
  const isFormattingDisabled = isDocumentSafetyActive || editorMode === "preview";
  latestDocumentRef.current.set({ content, currentFile, modified });
  const activePalette = themeMode === "dark" || (themeMode === "system" && systemDark) ? "dark" : "light";
  const appStyle = useMemo(() => ({
    ...(colorScheme ? colorSchemeStyle(colorScheme, activePalette) : {}),
    "--editor-font-size": `${editorFontSize}px`,
    "--editor-line-height": String(editorLineHeight),
    "--preview-font-size": `${previewFontSize}px`,
    "--preview-line-height": String(previewLineHeight),
    "--ui-font-size": `${uiFontSize}px`,
    "--split-percent": `${splitPercent}%`,
  }) as CSSProperties, [colorScheme, activePalette, editorFontSize, editorLineHeight, previewFontSize, previewLineHeight, splitPercent, uiFontSize]);
  useEffect(() => {
    const workspace = workspaceRef.current;
    if (!workspace) return;
    return bindFontZoom(workspace, (pane, delta) => {
      if (pane === "editor") setEditorFontSize(size => zoomFontSize(size, delta, 28));
      else setPreviewFontSize(size => zoomFontSize(size, delta, 30));
    });
  }, []);
  const stats = useMemo(() => getDocumentStats(content), [content]);
  const fileStatusText = currentFile
    ? `${text.fileStatus} ${currentFile}`
    : `${text.fileStatus} ${text.untitled}`;
  const outlineContent = editorMode === "preview" ? previewContent : content;
  const outlineHeadings = useMemo(() => parseMarkdownOutline(outlineContent), [outlineContent]);
  const searchMatches = useMemo(() => {
    if (!searchQuery) {
      return [];
    }

    const matches: number[] = [];
    const normalizedContent = content.toLocaleLowerCase();
    const normalizedQuery = searchQuery.toLocaleLowerCase();
    let index = normalizedContent.indexOf(normalizedQuery);
    while (index !== -1) {
      matches.push(index);
      index = normalizedContent.indexOf(normalizedQuery, index + normalizedQuery.length);
    }
    return matches;
  }, [content, searchQuery]);

  const showError = useCallback((title: string, message: string) => {
    setError({ title, message });
    void logDebug("error", title, message);
  }, []);

  const recordRecentFile = useCallback((path: string) => {
    setRecentFiles((history) => updateRecentFiles(history, path));
  }, []);

  const requestUnsavedDecision = useCallback(() => {
    if (unsavedPromptRef.current) {
      return unsavedPromptRef.current.promise;
    }

    let resolve!: (decision: UnsavedDecision) => void;
    const promise = new Promise<UnsavedDecision>((next) => { resolve = next; });
    unsavedPromptRef.current = { promise, resolve };
    setIsHelpOpen(false);
    setIsUnsavedPromptOpen(true);
    return promise;
  }, []);

  const resolveUnsavedDecision = useCallback((decision: UnsavedDecision) => {
    const prompt = unsavedPromptRef.current;
    if (!prompt) return;
    unsavedPromptRef.current = null;
    setIsUnsavedPromptOpen(false);
    prompt.resolve(decision);
  }, []);

  const clearRecoverySafely = useCallback(async (abortTransitionOnFailure = false) => {
    try {
      await recoveryQueueRef.current.clear();
      lastRecoveryWriteMsRef.current = 0;
    } catch (recoveryError) {
      showError(
        safetyText.recoveryFailed,
        recoveryError instanceof Error ? recoveryError.message : String(recoveryError),
      );
      if (abortTransitionOnFailure) {
        recoveryQueueRef.current.resume();
        throw recoveryError;
      }
    }
  }, [safetyText.recoveryFailed, showError]);

  const loadDocument = useCallback((path: string, nextContent: string) => {
    latestDocumentRef.current.set({ content: nextContent, currentFile: path, modified: false });
    latestDocumentSessionIdRef.current += 1;
    setDocumentSessionId(latestDocumentSessionIdRef.current);
    setContent(nextContent);
    setPreviewContent(nextContent);
    setCurrentFile(path);
    setModified(false);
    setSearchQuery("");
    setHasSearchSelection(false);
    recordRecentFile(path);
  }, [recordRecentFile]);

  // Only the foreground document owns a mounted editor and preview.
  const viewState = useRef({ editorMode, searchQuery, isNoteSearchVisible });
  viewState.current = { editorMode, searchQuery, isNoteSearchVisible };
  const captureTab = useCallback(() => {
    const tab = active.current;
    const state = viewState.current;
    Object.assign(tab, latestDocumentRef.current.get(), {
      mode: state.editorMode, query: state.searchQuery, searching: state.isNoteSearchVisible,
      snapshot: editorRef.current?.snapshot(),
      editorTop: editorRef.current?.getScrollElement()?.scrollTop ?? tab.editorTop,
      previewTop: previewRef.current?.getScrollElement()?.scrollTop ?? tab.previewTop,
    });
    if (tab.modified && isTauriRuntime()) {
      void tab.recovery.write({ schemaVersion: 1, documentPath: tab.currentFile,
        content: tab.content, updatedMs: Date.now() }).catch(error => showError(safetyText.recoveryFailed, String(error)));
    }
  }, [showError, safetyText.recoveryFailed]);

  const activate = useCallback((tab: Tab) => {
    active.current = tab;
    recoveryQueueRef.current = tab.recovery;
    lastRecoveryWriteMsRef.current = 0;
    const session = ++latestDocumentSessionIdRef.current;
    latestDocumentRef.current.set({ currentFile: tab.currentFile, content: tab.content, modified: tab.modified });
    flushSync(() => {
      setDocumentSessionId(session);
      setContent(tab.content);
      setPreviewContent(tab.content);
      setPreviewRefreshToken(token => token + 1);
      setCurrentFile(tab.currentFile);
      setModified(tab.modified);
      setEditorMode(tab.mode);
      setSearchQuery(tab.query);
      setIsNoteSearchVisible(tab.searching);
      setHasSearchSelection(false);
      setActiveSearchIndex(0);
      setFileProperties(null);
      setActiveMenu(null);
      setPdfExportStatus("");
      setFormattingAnnouncement(EMPTY_FORMATTING_ANNOUNCEMENT);
    });
    requestAnimationFrame(() => {
      if (latestDocumentSessionIdRef.current !== session) return;
      const editor = editorRef.current?.getScrollElement();
      const preview = previewRef.current?.getScrollElement();
      if (editor) editor.scrollTop = tab.editorTop;
      if (preview) preview.scrollTop = tab.previewTop;
    });
  }, []);

  const appendTab = useCallback((tab: Tab, reuseEmpty = false) => {
    const previous = active.current;
    const doc = latestDocumentRef.current.get();
    if (reuseEmpty && !doc.currentFile && !doc.modified && !doc.content) {
      tabs.current[tabs.current.indexOf(previous)] = tab;
    } else {
      captureTab();
      tabs.current.push(tab);
    }
    activate(tab);
  }, [activate, captureTab]);

  const openFilePath = useCallback(async (path: string, failure?: { title: string; onFailure?: () => void }) => {
    try {
      const existing = (p: string) => tabs.current.find(t =>
        fileKey(t === active.current ? latestDocumentRef.current.get().currentFile : t.currentFile) === fileKey(p));
      let target = existing(path);
      if (!target) {
        const file = await readTextFile(path);
        target = existing(file.path);
        if (!target) {
          appendTab(createTab(viewState.current.editorMode, file.path, file.content), true);
          recordRecentFile(file.path);
          return true;
        }
      }
      if (target !== active.current) {
        captureTab();
        activate(target);
      }
      return true;
    } catch (openError) {
      failure?.onFailure?.();
      showError(failure?.title ?? text.openFailed, openError instanceof Error ? openError.message : String(openError));
      return false;
    }
  }, [activate, appendTab, captureTab, recordRecentFile, showError, text.openFailed]);

  const reportSaveError = useCallback((saveError: unknown) => {
    showError(
      text.saveFailed,
      saveError instanceof Error ? saveError.message : String(saveError),
    );
  }, [showError, text.saveFailed]);

  const handleSaveAs = useCallback(() => runSaveOperationSafely(async () => {
    const documentBeforePicker = latestDocumentRef.current.get();
    let selected = await save({
      defaultPath: defaultSaveAsPath(documentBeforePicker.currentFile),
      filters: [
        { name: "Markdown", extensions: ["md", "markdown"] },
        { name: "Text files", extensions: ["txt"] },
        { name: "All files", extensions: ["*"] },
      ],
    });
    if (!selected) return false;

    const latestDocument = latestDocumentRef.current.get();
    if (isTauriRuntime()) selected = await canonicalFile(selected);
    if (tabs.current.some(t => t !== active.current && fileKey(t.currentFile) === fileKey(selected))) {
      throw new Error(appLanguage === "ja" ? "別のタブで開いているファイルです。" : "Already open in another tab.");
    }
    await writeTextFile(selected, latestDocument.content);
    latestDocumentRef.current.set({ ...latestDocument, currentFile: selected, modified: false });
    setCurrentFile(selected);
    recordRecentFile(selected);
    await clearRecoverySafely();
    setModified(false);
    return true;
  }, reportSaveError), [appLanguage, clearRecoverySafely, recordRecentFile, reportSaveError]);

  const handleSave = useCallback(async () => {
    const latestDocument = latestDocumentRef.current.get();
    const path = latestDocument.currentFile;
    if (!path) {
      return handleSaveAs();
    }

    return runSaveOperationSafely(async () => {
      await writeTextFile(path, latestDocument.content);
      recordRecentFile(path);
      latestDocumentRef.current.set({ ...latestDocument, modified: false });
      await clearRecoverySafely();
      setModified(false);
      return true;
    }, reportSaveError);
  }, [clearRecoverySafely, handleSaveAs, recordRecentFile, reportSaveError]);

  const requestDocumentTransition = useCallback(async (
    proceed: () => Promise<boolean>,
    options: { allowExistingActionBlock?: boolean } = {},
  ) => {
    if (!(await preparePendingDocumentEdits())) return false;
    if (transitionInProgressRef.current
      || (!options.allowExistingActionBlock && actionGateRef.current.isBlocked())) return false;
    transitionInProgressRef.current = true;
    actionGateRef.current.block("transition");
    setIsDocumentTransitionPending(true);
    try {
      return await proceed();
    } finally {
      transitionInProgressRef.current = false;
      actionGateRef.current.release("transition");
      setIsDocumentTransitionPending(false);
    }
  }, [preparePendingDocumentEdits]);

  const switchTab = useCallback((target: Tab) => requestDocumentTransition(async () => {
    if (target !== active.current && tabs.current.includes(target)) {
      captureTab();
      activate(target);
    }
    return true;
  }), [requestDocumentTransition, captureTab, activate]);

  const openDroppedPath = useCallback((...paths: string[]) => requestDocumentTransition(async () => {
    for (const path of paths) await openFilePath(path);
    return true;
  }), [openFilePath, requestDocumentTransition]);
  const reportDragDropError = useCallback((dragDropError: unknown) => {
    showError(
      text.openFailed,
      dragDropError instanceof Error ? dragDropError.message : String(dragDropError),
    );
  }, [showError, text.openFailed]);
  latestDroppedPathOpenRef.current = openDroppedPath;
  dragDropErrorReporterRef.current = reportDragDropError;

  const [incoming, setIncoming] = useState<string[]>([]);
  useEffect(() => {
    if (!isTauriRuntime()) return;
    let disposed = false;
    let off: (() => void) | undefined;
    const accept = async () => {
      if (disposed) return;
      try {
        const paths = await takeIncomingPaths();
        if (paths?.length) setIncoming(list => [...list, ...paths]);
      } catch (error) { dragDropErrorReporterRef.current(error); }
    };
    void listen("incoming-files", accept).then(unlisten => {
      if (disposed) unlisten();
      else { off = unlisten; void accept(); }
    }).catch(error => dragDropErrorReporterRef.current(error));
    return () => { disposed = true; off?.(); };
  }, []);
  useEffect(() => {
    if (!incoming.length || isDocumentSafetyActive || excalidrawSession || isHelpOpen || isAppearanceSettingsOpen) return;
    void openDroppedPath(...incoming).then(opened => {
      if (opened) setIncoming(list => list.slice(incoming.length));
    });
  }, [incoming, isDocumentSafetyActive, excalidrawSession, isHelpOpen, isAppearanceSettingsOpen, openDroppedPath]);

  const handleNew = useCallback(async () => {
    await requestDocumentTransition(async () => {
      appendTab(createTab("edit"));
      return true;
    });
  }, [requestDocumentTransition, appendTab]);

  const handleOpen = useCallback(async () => {
    if (!(await preparePendingDocumentEdits())
      || actionGateRef.current.isBlocked()
      || openDialogInProgressRef.current) return;
    openDialogInProgressRef.current = true;
    try {
      const selected = await open({
        multiple: true,
        filters: [
          { name: "Text files", extensions: ["txt", "md", "markdown", "json", "csv", "log"] },
          { name: "All files", extensions: ["*"] },
        ],
      });
      if (selected) await openDroppedPath(...(Array.isArray(selected) ? selected : [selected]));
    } finally {
      openDialogInProgressRef.current = false;
    }
  }, [openDroppedPath, preparePendingDocumentEdits]);

  const reportCloseError = useCallback((closeError: unknown) => {
    showError(
      text.exit,
      closeError instanceof Error ? closeError.message : String(closeError),
    );
  }, [showError, text.exit]);

  const closeTab = useCallback((tab: Tab) => requestDocumentTransition(async () => {
    if (!tabs.current.includes(tab)) return false;
    if (tab !== active.current) {
      captureTab();
      activate(tab);
    }
    if (latestDocumentRef.current.get().modified) {
      const decision = await requestUnsavedDecision();
      if (decision === "cancel" || (decision === "save" && !(await handleSave()))) return false;
      if (decision === "discard") {
        try { await clearRecoverySafely(true); } catch { return false; }
      }
    }
    const index = tabs.current.indexOf(tab);
    tabs.current.splice(index, 1);
    if (!tabs.current.length) tabs.current.push(createTab("edit"));
    activate(tabs.current[Math.min(index, tabs.current.length - 1)]);
    return true;
  }), [activate, captureTab, clearRecoverySafely, handleSave, requestDocumentTransition, requestUnsavedDecision]);

  const requestAppClose = useCallback(async () => runCloseRequestSafely(() =>
    requestDocumentTransition(async () => {
      const pendingDiscard: Tab[] = [];
      const current = active.current;
      const order = [current, ...tabs.current.filter(t => t !== current && t.modified)];
      for (const tab of order) {
        if (tab !== current) {
          captureTab();
          activate(tab);
        }
        const ok = await runApplicationCloseTransition({
          markdownModified: latestDocumentRef.current.get().modified,
          diagramDirty: tab === current && latestExcalidrawDirtyRef.current,
          requestDecision: requestUnsavedDecision,
          saveDiagram: async () => excalidrawEditorRef.current?.save() ?? false,
          saveMarkdown: handleSave,
          discardMarkdownRecovery: async () => { pendingDiscard.push(tab); },
          proceed: async () => {},
        });
        if (!ok) return false;
      }
      // Keep all drafts until every prompt has been accepted.
      try {
        for (const tab of pendingDiscard) await tab.recovery.clear();
        await saveCurrentWindowState();
        if (isTauriRuntime()) await exitApp();
        else window.close();
        return true;
      } catch (error) {
        for (const tab of pendingDiscard) {
          tab.recovery.resume();
          const doc = tab === active.current ? latestDocumentRef.current.get() : tab;
          await tab.recovery.write({ schemaVersion: 1, documentPath: doc.currentFile,
            content: doc.content, updatedMs: Date.now() });
        }
        throw error;
      }
    }), reportCloseError),
  [activate, captureTab, handleSave, requestDocumentTransition, reportCloseError, requestUnsavedDecision]);
  latestCloseRequestRef.current = requestAppClose;
  closeErrorReporterRef.current = reportCloseError;

  const handleSaveAction = useCallback(async () => {
    const focusedCell = document.activeElement instanceof HTMLTextAreaElement
      && document.activeElement.dataset.tableCell
      ? document.activeElement
      : null;
    const saveSessionId = latestDocumentSessionIdRef.current;
    if (!(await preparePendingDocumentEdits())) return false;
    const result = await runExclusiveDocumentAction(
      actionGateRef.current,
      "direct-save",
      handleSave,
      setIsDirectSavePending,
    );
    if (result === true && focusedCell && latestDocumentSessionIdRef.current === saveSessionId) {
      window.setTimeout(() => {
        const activeElement = document.activeElement;
        const focusStayedInEditor = activeElement === document.body
          || (activeElement instanceof HTMLElement && activeElement.closest(".cm-editor") !== null);
        if (focusedCell.isConnected
          && focusStayedInEditor
          && latestDocumentSessionIdRef.current === saveSessionId
          && !actionGateRef.current.isBlocked()
          && !document.querySelector('[role="dialog"]')) {
          focusedCell.focus();
        }
      }, 0);
    }
    return result ?? false;
  }, [handleSave, preparePendingDocumentEdits]);

  const handleSaveAsAction = useCallback(async () => {
    if (!(await preparePendingDocumentEdits())) return false;
    const result = await runExclusiveDocumentAction(
      actionGateRef.current,
      "direct-save-as",
      handleSaveAs,
      setIsDirectSavePending,
    );
    return result ?? false;
  }, [handleSaveAs, preparePendingDocumentEdits]);

  const handleExit = useCallback(async () => {
    await requestAppClose();
  }, [requestAppClose]);

  const handleExportPdf = useCallback(async () => {
    if (pdfExportPendingRef.current) return;
    pdfExportPendingRef.current = true;
    setIsPdfExporting(true);
    setPdfExportStatus("");
    try {
      if (!(await preparePendingDocumentEdits()) || actionGateRef.current.isBlocked()) return;
      // Snapshot after IME composition and pending cell edits have reached the document.
      const latestDocument = latestDocumentRef.current.get();
      const snapshot = {
        content: latestDocument.content,
        currentFile: latestDocument.currentFile,
        title: fileNameFromPath(latestDocument.currentFile),
        language: appLanguage,
      };
      const selected = await save({
        defaultPath: `${snapshot.title.replace(/\.[^.]+$/, "") || "Untitled"}.pdf`,
        filters: [{ name: "PDF", extensions: ["pdf"] }],
      });
      if (!selected) return;
      setPdfExportStatus(text.pdfExporting);
      const { createPdfHtml } = await import("./exportPdf");
      await exportPdf(selected, await createPdfHtml(snapshot));
      setPdfExportStatus(`${text.pdfSaved}: ${selected}`);
    } catch (exportError) {
      setPdfExportStatus("");
      showError(text.exportFailed, exportError instanceof Error ? exportError.message : String(exportError));
    } finally {
      pdfExportPendingRef.current = false;
      setIsPdfExporting(false);
    }
  }, [preparePendingDocumentEdits, appLanguage, showError, text.exportFailed, text.pdfExporting, text.pdfSaved]);

  const handleExportHtml = useCallback(async () => {
    if (!(await preparePendingDocumentEdits()) || actionGateRef.current.isBlocked()) return;
    const exportSessionId = latestDocumentSessionIdRef.current;
    const documentBeforePicker = latestDocumentRef.current.get();
    const selected = await save({
      defaultPath: `${fileNameFromPath(documentBeforePicker.currentFile).replace(/\.[^.]+$/, "") || "Untitled"}.html`,
      filters: [{ name: "HTML", extensions: ["html", "htm"] }],
    });
    if (!selected || latestDocumentSessionIdRef.current !== exportSessionId) {
      return;
    }

    try {
      const latestDocument = latestDocumentRef.current.get();
      await writeTextFile(selected, await buildStandaloneHtml({
        title: fileNameFromPath(latestDocument.currentFile),
        bodyHtml: markdownToHtml(latestDocument.content),
      }));
    } catch (exportError) {
      showError(text.exportFailed, exportError instanceof Error ? exportError.message : String(exportError));
    }
  }, [preparePendingDocumentEdits, showError, text.exportFailed]);

  const handleFileProperties = useCallback(async () => {
    if (!currentFile) {
      showError(text.filePropertiesUnavailable, text.saveBeforeProperties);
      return;
    }

    try {
      setFileProperties(await getFileProperties(currentFile));
    } catch (propertiesError) {
      showError(text.filePropertiesFailed, propertiesError instanceof Error ? propertiesError.message : String(propertiesError));
    }
  }, [currentFile, showError, text.filePropertiesFailed, text.filePropertiesUnavailable, text.saveBeforeProperties]);

  const handleContentChange = useCallback((value: string) => {
    if (actionGateRef.current.isBlocked()) return;
    recoveryQueueRef.current.resume();
    latestDocumentRef.current.set({
      ...latestDocumentRef.current.get(),
      content: value,
      modified: true,
    });
    setContent(value);
    setModified(true);
  }, []);

  const moveSearch = useCallback((direction: 1 | -1) => {
    if (searchMatches.length === 0) {
      setHasSearchSelection(false);
      return;
    }

    const nextIndex = hasSearchSelection
      ? (activeSearchIndex + direction + searchMatches.length) % searchMatches.length
      : direction > 0 ? 0 : searchMatches.length - 1;
    const start = searchMatches[nextIndex];
    setActiveSearchIndex(nextIndex);
    setHasSearchSelection(true);
    editorRef.current?.selectRange(start, start + searchQuery.length);
  }, [activeSearchIndex, hasSearchSelection, searchMatches, searchQuery.length]);

  const closeNoteSearch = useCallback(() => {
    setIsNoteSearchVisible(false);
    setSearchQuery("");
    setHasSearchSelection(false);
    requestAnimationFrame(() => editorRef.current?.focus());
  }, []);

  const handleExcalidrawDirtyChange = useCallback((dirty: boolean) => {
    latestExcalidrawDirtyRef.current = dirty;
    setExcalidrawDirty(dirty);
  }, []);

  const handleOpenExcalidrawPreview = useCallback((path: string, scene: ExcalidrawScene | null) => {
    handleExcalidrawDirtyChange(false);
    setExcalidrawSession({ path, scene });
  }, [handleExcalidrawDirtyChange]);

  const handleOpenRelativeMarkdownLink = useCallback((relativePath: string) => {
    if (!currentFile) {
      showError(text.linkOpenFailed, text.saveBeforeOpeningLink);
      return;
    }

    void (async () => {
      if (!(await preparePendingDocumentEdits())) return;
      await runExclusiveDocumentAction(
        actionGateRef.current,
        "relative-link-preflight",
        async () => {
          try {
            const path = await resolveRelativePath(currentFile, relativePath);
            await requestDocumentTransition(
              () => openFilePath(path),
              { allowExistingActionBlock: true },
            );
          } catch (linkError) {
            showError(
              text.linkOpenFailed,
              linkError instanceof Error ? linkError.message : String(linkError),
            );
          }
        },
        setIsRelativeLinkPreflightPending,
      );
    })();
  }, [currentFile, openFilePath, preparePendingDocumentEdits, requestDocumentTransition, showError, text.linkOpenFailed, text.saveBeforeOpeningLink]);

  const handleOpenExternalLink = useCallback((url: string) => {
    void openUrl(url).catch((linkError) => {
      showError(
        text.linkOpenFailed,
        linkError instanceof Error ? linkError.message : String(linkError),
      );
    });
  }, [showError, text.linkOpenFailed]);

  const handleExcalidrawSaved = useCallback(async (path: string) => {
    if (path === currentFile) {
      try {
        const file = await readTextFile(path);
        loadDocument(file.path, file.content);
      } catch (readError) {
        showError(text.reloadFailed, readError instanceof Error ? readError.message : String(readError));
      }
    }
  }, [currentFile, loadDocument, showError, text.reloadFailed]);

  const completeStartupResolution = useCallback(() => {
    actionGateRef.current.release("startup");
    setIsStartupResolutionPending(false);
  }, []);

  const finishStartupRecovery = useCallback(async (recover: boolean) => {
    if (startupRecoveryDecisionInProgressRef.current) return;
    const draft = startupRecoveryDraft;
    if (!draft) return;
    startupRecoveryDecisionInProgressRef.current = true;
    try {
      if (recover) {
        const duplicate = draft.documentPath && tabs.current.some(t =>
          fileKey(t.currentFile) === fileKey(draft.documentPath));
        appendTab(createTab(viewState.current.editorMode, duplicate ? null : draft.documentPath,
          draft.content, draftId, true), true);
      } else {
        await deleteRecoveryDraft(draftId);
      }
      setDrafts(drafts.slice(1));
      if (drafts.length > 1) return;
      if (pendingStartupPath) {
        if (recover) {
          setResumeStartupPathAfterRecovery(true);
        } else {
          const path = pendingStartupPath;
          setPendingStartupPath(null);
          await requestDocumentTransition(
            () => openFilePath(path),
            { allowExistingActionBlock: true },
          );
          completeStartupResolution();
        }
      } else {
        completeStartupResolution();
      }
    } catch (startupError) {
      showError(
        text.startupOpenFailed,
        startupError instanceof Error ? startupError.message : String(startupError),
      );
    } finally {
      startupRecoveryDecisionInProgressRef.current = false;
    }
  }, [appendTab, drafts, draftId, completeStartupResolution, openFilePath, pendingStartupPath, requestDocumentTransition, showError, startupRecoveryDraft, text.startupOpenFailed]);

  const openNoteSearch = useCallback(() => {
    if (editorMode === "preview") setEditorMode("split");
    setIsNoteSearchVisible(true);
    requestAnimationFrame(() => {
      searchInputRef.current?.focus();
      searchInputRef.current?.select();
    });
  }, [editorMode]);

  const toggleNoteSearch = useCallback(() => {
    if (isNoteSearchVisible) {
      closeNoteSearch();
      return;
    }
    openNoteSearch();
  }, [closeNoteSearch, isNoteSearchVisible, openNoteSearch]);

  const handleMarkdownFormat = useCallback((command: MarkdownCommand) => {
    if (actionGateRef.current.isBlocked() || editorMode === "preview") return;
    const result = editorRef.current?.applyFormat(command, formattingUi.placeholders);
    if (result) {
      setFormattingAnnouncement((current) => nextFormattingAnnouncement(
        current,
        result,
        formattingUi.feedback,
      ));
    }
  }, [editorMode, formattingUi]);

  const dismissToolbarHint = useCallback(() => {
    writeStoredValue(TOOLBAR_HINT_STORAGE_KEY, "true");
    setIsToolbarHintVisible(false);
  }, []);

  const toggleFormattingToolbar = useCallback(() => {
    setIsFormattingToolbarVisible((visible) => {
      const nextVisible = !visible;
      writeFormattingToolbarVisibility(nextVisible);
      return nextVisible;
    });
  }, []);

  const handleFormatJson = useCallback(async () => {
    const focusedElement = document.activeElement;
    const tableCellFocused = focusedElement instanceof HTMLTextAreaElement
      && Boolean(focusedElement.dataset.tableCell);
    if (formattingContext.tableCell || tableCellFocused || editorMode === "preview") return;
    if (!(await preparePendingDocumentEdits()) || actionGateRef.current.isBlocked()) return;
    const latestDocument = latestDocumentRef.current.get();
    const result = formatJsonContent(latestDocument.content);
    if (!result.ok) {
      showError(text.jsonFormatFailed, result.message);
      return;
    }
    recoveryQueueRef.current.resume();
    latestDocumentRef.current.set({
      ...latestDocument,
      content: result.content,
      modified: true,
    });
    setContent(result.content);
    setModified(true);
  }, [editorMode, formattingContext.tableCell, preparePendingDocumentEdits, showError, text.jsonFormatFailed]);

  const handleBold = useCallback(() => {
    handleMarkdownFormat({ kind: "bold" });
  }, [handleMarkdownFormat]);

  const handleItalic = useCallback(() => {
    handleMarkdownFormat({ kind: "italic" });
  }, [handleMarkdownFormat]);

  const runMenuAction = useCallback((action: () => void | Promise<unknown>) => {
    const menuRoot = menubarRef.current?.querySelector<HTMLElement>('.menu-root[data-open="true"]');
    if (menuRoot?.contains(document.activeElement)) menuRoot.querySelector<HTMLElement>(".menu-title")?.focus();
    setActiveMenu(null);
    if (actionGateRef.current.isBlocked()) return;
    void action();
  }, []);

  const updateSplitFromPointer = useCallback((clientX: number, clientY: number) => {
    const workspace = workspaceRef.current;
    if (!workspace) {
      return;
    }

    const bounds = workspace.getBoundingClientRect();
    setSplitPercent(splitPercentFromPointer({
      orientation: splitOrientation,
      clientX,
      clientY,
      left: bounds.left,
      top: bounds.top,
      width: bounds.width,
      height: bounds.height,
    }));
  }, [splitOrientation]);

  const handleOutlineSelect = useCallback((heading: OutlineHeading) => {
    if (editorMode === "preview") {
      previewRef.current?.scrollToSourceOffset(heading.offset);
      return;
    }
    editorRef.current?.selectRange(heading.offset, heading.offset + heading.text.length + heading.level + 1);
  }, [editorMode]);

  useEffect(() => {
    if (lastHandledEditorFocusSessionRef.current === documentSessionId) {
      return undefined;
    }
    if (editorMode === "preview") {
      lastHandledEditorFocusSessionRef.current = documentSessionId;
      return undefined;
    }
    if (isDocumentSafetyActive) {
      return undefined;
    }

    const frame = window.requestAnimationFrame(() => {
      if (actionGateRef.current.isBlocked()) return;
      lastHandledEditorFocusSessionRef.current = documentSessionId;
      const editor = editorRef.current;
      const activeElement = document.activeElement;
      if (activeElement instanceof HTMLElement && editor?.getScrollElement()?.contains(activeElement)) {
        return;
      }
      editor?.focus();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [documentSessionId, editorMode, isDocumentSafetyActive]);

  useEffect(() => {
    const title = formatDocumentTitle(currentFile, modified);
    void synchronizeDocumentTitle(
      title,
      isTauriRuntime() ? (nativeTitle) => getCurrentWindow().setTitle(nativeTitle) : undefined,
    );
  }, [currentFile, modified]);

  useEffect(() => {
    writeStoredValue(THEME_STORAGE_KEY, themeMode);
  }, [themeMode]);

  useEffect(() => {
    writeStoredValue(STARTUP_MODE_STORAGE_KEY, startupMode);
  }, [startupMode]);

  useEffect(() => {
    writeStoredValue(LANGUAGE_STORAGE_KEY, appLanguage);
  }, [appLanguage]);

  useEffect(() => {
    writeStoredValue(SPLIT_STORAGE_KEY, String(splitPercent));
  }, [splitPercent]);

  useEffect(() => {
    const media = window.matchMedia("(max-width: 820px)");
    const updateOrientation = () => {
      setSplitOrientation(media.matches ? "horizontal" : "vertical");
    };
    updateOrientation();
    media.addEventListener("change", updateOrientation);
    return () => media.removeEventListener("change", updateOrientation);
  }, []);

  useEffect(() => {
    writeStoredValue(EDITOR_FONT_SIZE_STORAGE_KEY, String(editorFontSize));
  }, [editorFontSize]);

  useEffect(() => {
    writeStoredValue(EDITOR_LINE_HEIGHT_STORAGE_KEY, String(editorLineHeight));
  }, [editorLineHeight]);

  useEffect(() => {
    writeStoredValue(PREVIEW_FONT_SIZE_STORAGE_KEY, String(previewFontSize));
  }, [previewFontSize]);

  useEffect(() => {
    writeStoredValue(PREVIEW_LINE_HEIGHT_STORAGE_KEY, String(previewLineHeight));
  }, [previewLineHeight]);

  useEffect(() => {
    writeStoredValue(UI_FONT_SIZE_STORAGE_KEY, String(uiFontSize));
  }, [uiFontSize]);

  useEffect(() => {
    writeStoredValue(RECENT_FILES_STORAGE_KEY, JSON.stringify(recentFiles));
  }, [recentFiles]);

  useEffect(() => {
    setIsPreviewPending(true);
    const delay = content.length >= LARGE_DOCUMENT_CHAR_THRESHOLD
      ? LARGE_DOCUMENT_PREVIEW_UPDATE_DELAY_MS
      : PREVIEW_UPDATE_DELAY_MS;
    const timer = window.setTimeout(() => {
      setPreviewContent(content);
      setIsPreviewPending(false);
    }, delay);

    return () => window.clearTimeout(timer);
  }, [content]);

  useEffect(() => {
    setActiveSearchIndex(0);
    setHasSearchSelection(false);
  }, [searchQuery]);

  useEffect(() => {
    if (!isTauriRuntime() || !modified) return undefined;
    if (lastRecoveryWriteMsRef.current === 0) {
      lastRecoveryWriteMsRef.current = Date.now();
    }
    const elapsed = Date.now() - lastRecoveryWriteMsRef.current;
    const delay = Math.min(2000, Math.max(0, 30_000 - elapsed));
    const queue = recoveryQueueRef.current;
    const scheduledWrite = queue.scheduleWrite({
      schemaVersion: 1,
      documentPath: currentFile,
      content,
      updatedMs: Date.now(),
    });
    const timer = window.setTimeout(() => {
      void scheduledWrite().then((wrote) => {
        if (wrote && queue === recoveryQueueRef.current) lastRecoveryWriteMsRef.current = Date.now();
      }, (recoveryError) => {
        showError(
          safetyText.recoveryFailed,
          recoveryError instanceof Error ? recoveryError.message : String(recoveryError),
        );
      });
    }, delay);
    return () => window.clearTimeout(timer);
  }, [content, currentFile, modified, documentSessionId, safetyText.recoveryFailed, showError]);

  useEffect(() => {
    if (!isTauriRuntime() || startupLoadedRef.current) return;
    startupLoadedRef.current = true;
    const recovery = readRecoveryDraft().catch((recoveryError) => {
      showError(
        safetyText.recoveryFailed,
        recoveryError instanceof Error ? recoveryError.message : String(recoveryError),
      );
      return null;
    });
    void Promise.all([recovery, getStartupFilePath()])
      .then(async ([draft, startupPath]) => {
        setPendingStartupPath(startupPath);
        if (draft?.length) {
          setDrafts(draft);
          return;
        }
        if (startupPath) {
          await requestDocumentTransition(
            () => openFilePath(startupPath),
            { allowExistingActionBlock: true },
          );
        }
        completeStartupResolution();
      })
      .catch((startupError) => {
        showError(text.startupOpenFailed, startupError instanceof Error ? startupError.message : String(startupError));
        completeStartupResolution();
      });
  }, [completeStartupResolution, openFilePath, requestDocumentTransition, safetyText.recoveryFailed, showError, text.startupOpenFailed]);

  useEffect(() => {
    if (!resumeStartupPathAfterRecovery || !pendingStartupPath) return;
    const path = pendingStartupPath;
    setResumeStartupPathAfterRecovery(false);
    setPendingStartupPath(null);
    void requestDocumentTransition(
      () => openFilePath(path),
      { allowExistingActionBlock: true },
    )
      .catch((startupError) => {
        showError(text.startupOpenFailed, startupError instanceof Error ? startupError.message : String(startupError));
      })
      .finally(completeStartupResolution);
  }, [completeStartupResolution, openFilePath, pendingStartupPath, requestDocumentTransition, resumeStartupPathAfterRecovery, showError, text.startupOpenFailed]);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }
    return installNativeCloseListener(
      (listener) => getCurrentWindow().onCloseRequested(listener),
      () => latestCloseRequestRef.current,
      (closeError) => closeErrorReporterRef.current(closeError),
    );
  }, []);

  useEffect(() => {
    if (!isTauriRuntime()) {
      return undefined;
    }
    return installNativeDragDropListener(
      (listener) => getCurrentWebview().onDragDropEvent(listener),
      () => actionGateRef.current.isBlocked(),
      () => latestDroppedPathOpenRef.current,
      setIsFileDragOver,
      (dragDropError) => dragDropErrorReporterRef.current(dragDropError),
    );
  }, []);

  useEffect(() => {
    if (!activeMenu) {
      return undefined;
    }

    const handlePointerDown = (event: PointerEvent) => {
      if (shouldDismissMenuForPointerTarget(menubarRef.current, event.target)) {
        setActiveMenu(null);
      }
    };

    window.addEventListener("pointerdown", handlePointerDown, true);
    return () => window.removeEventListener("pointerdown", handlePointerDown, true);
  }, [activeMenu]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented) {
        return;
      }

      if (event.isComposing || event.keyCode === 229) {
        if (isPrimaryShortcut(event, "s")) {
          // Saving waits for compositionend through preparePendingDocumentEdits.
        } else {
          const isAppShortcut = ["n", "t", "w", "Tab", "o", "f", "b", "i"]
            .some((key) => isPrimaryShortcut(event, key))
            || ((event.ctrlKey || event.metaKey) && event.altKey && event.key.toLowerCase() === "m");
          if (isAppShortcut) event.preventDefault();
          return;
        }
      }

      if (actionGateRef.current.isBlocked()) {
        if (event.ctrlKey || event.metaKey) event.preventDefault();
        return;
      }

      if (isHelpOpen) {
        return;
      }

      if (excalidrawSession || isAppearanceSettingsOpen || fileProperties) return;
      if (isPrimaryShortcut(event, "w")) {
        event.preventDefault();
        void closeTab(active.current);
      } else if (isPrimaryShortcut(event, "Tab") ||
          ((event.ctrlKey || event.metaKey) && !event.altKey && /^[1-9]$/.test(event.key))) {
        event.preventDefault();
        const list = tabs.current;
        const index = isPrimaryShortcut(event, "Tab")
          ? (list.indexOf(active.current) + (event.shiftKey ? -1 : 1) + list.length) % list.length
          : Number(event.key) - 1;
        if (list[index]) void switchTab(list[index]);
      } else if (isPrimaryShortcut(event, "n") || isPrimaryShortcut(event, "t")) {
        event.preventDefault();
        handleNew();
      } else if (isPrimaryShortcut(event, "o")) {
        event.preventDefault();
        void handleOpen();
      } else if (isPrimaryShortcut(event, "s")) {
        event.preventDefault();
        if (event.shiftKey) {
          void handleSaveAsAction();
        } else {
          void handleSaveAction();
        }
      } else if (isPrimaryShortcut(event, "f")) {
        event.preventDefault();
        openNoteSearch();
      } else if (isPrimaryShortcut(event, "b")) {
        event.preventDefault();
        handleBold();
      } else if (isPrimaryShortcut(event, "i")) {
        event.preventDefault();
        handleItalic();
      } else if (shouldCycleViewMode(event)) {
        event.preventDefault();
        void selectEditorMode(cycleViewMode(editorMode));
      } else if (event.key === "Escape") {
        setActiveMenu(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [closeTab, switchTab, excalidrawSession, isAppearanceSettingsOpen, fileProperties, editorMode, handleBold, handleItalic, handleNew, handleOpen, handleSaveAction, handleSaveAsAction, isHelpOpen, openNoteSearch, selectEditorMode]);

  useEffect(() => {
    const handlePointerMove = (event: PointerEvent) => {
      if (!isDraggingSplit) {
        return;
      }
      updateSplitFromPointer(event.clientX, event.clientY);
    };
    const handlePointerUp = () => setIsDraggingSplit(false);

    window.addEventListener("pointermove", handlePointerMove);
    window.addEventListener("pointerup", handlePointerUp);
    return () => {
      window.removeEventListener("pointermove", handlePointerMove);
      window.removeEventListener("pointerup", handlePointerUp);
    };
  }, [isDraggingSplit, updateSplitFromPointer]);

  useEffect(() => {
    if (!isSplitMode) {
      return undefined;
    }

    const editor = editorRef.current?.getScrollElement();
    const preview = previewRef.current?.getScrollElement();
    if (!editor || !preview) {
      return undefined;
    }

    const syncScroll = (source: HTMLElement, target: HTMLElement) => {
      if (isSyncingScrollRef.current) {
        return;
      }
      if (syncScrollFrameRef.current !== null) {
        window.cancelAnimationFrame(syncScrollFrameRef.current);
      }
      syncScrollFrameRef.current = window.requestAnimationFrame(() => {
        const maxSource = source.scrollHeight - source.clientHeight;
        const maxTarget = target.scrollHeight - target.clientHeight;
        const ratio = maxSource <= 0 ? 0 : source.scrollTop / maxSource;
        isSyncingScrollRef.current = true;
        target.scrollTop = ratio * Math.max(0, maxTarget);
        window.setTimeout(() => {
          isSyncingScrollRef.current = false;
        }, 0);
      });
    };

    const syncFromEditor = () => syncScroll(editor, preview);
    const syncFromPreview = () => syncScroll(preview, editor);
    editor.addEventListener("scroll", syncFromEditor, { passive: true });
    preview.addEventListener("scroll", syncFromPreview, { passive: true });
    return () => {
      editor.removeEventListener("scroll", syncFromEditor);
      preview.removeEventListener("scroll", syncFromPreview);
    };
  }, [isSplitMode, previewContent, documentSessionId, previewRefreshToken]);

  const tabLabel = (tab: Tab) => {
    const path = tab === active.current ? currentFile : tab.currentFile;
    return path ? fileNameFromPath(path) : text.untitled + " " + (tabs.current.indexOf(tab) + 1);
  };
  const newTabLabel = appLanguage === "ja" ? "新しいタブ" : "New tab";
  const closeTabLabel = appLanguage === "ja" ? "タブを閉じる" : "Close tab";
  return (
    <main
      className="app-shell"
      data-theme={themeMode}
      aria-busy={isDocumentSafetyActive}
      style={appStyle}
      onDragOver={isNativeRuntime ? undefined : (event) => {
        event.preventDefault();
        setIsFileDragOver(true);
      }}
      onDragLeave={isNativeRuntime ? undefined : () => setIsFileDragOver(false)}
      onDrop={isNativeRuntime ? undefined : (event) => {
        event.preventDefault();
        setIsFileDragOver(false);
        if (actionGateRef.current.isBlocked()) return;
        const file = event.dataTransfer.files.item(0);
        const path = file ? "path" in file ? String(file.path) : "" : "";
        if (path) {
          void requestDocumentTransition(() => openFilePath(path));
        }
      }}
    >
      <header className="app-header">
        <nav onClick={e => { if (!(e.target as HTMLElement).closest(".menu-root")) setActiveMenu(null); }} data-restore-toolbar={isEditorVisible && !isFormattingToolbarVisible} className="menubar-shell" aria-label="Application menu" ref={menubarRef} onKeyDown={(event) => handleMenuKeyDown<MenuId>(event, setActiveMenu)}>
          <div className="menu-root" data-menu-id="file" data-open={activeMenu === "file"} onMouseEnter={() => activeMenu && setActiveMenu("file")}>
            <button className="menu-title" aria-haspopup="menu" aria-expanded={activeMenu === "file"} onClick={() => setActiveMenu((menu) => (menu === "file" ? null : "file"))}>{text.file}</button>
            <div className="menu-popover" role="menu">
              <button role="menuitem" onClick={() => runMenuAction(handleNew)}>{text.new} <kbd>Ctrl+N</kbd></button>
              <button role="menuitem" onClick={() => runMenuAction(() => closeTab(active.current))}>{closeTabLabel} <kbd>Ctrl+W</kbd></button>
              <button role="menuitem" onClick={() => runMenuAction(handleOpen)}>{text.open} <kbd>Ctrl+O</kbd></button>
              <button role="menuitem" aria-label={text.recentFiles} aria-expanded={isRecentFilesOpen} aria-controls="recent-files-group" onClick={() => setIsRecentFilesOpen((visible) => !visible)}>{text.recentFiles}<span aria-hidden="true">{isRecentFilesOpen ? "▴" : "▾"}</span></button>
              {isRecentFilesOpen && <div id="recent-files-group" className="recent-files-group" role="group" aria-label={text.recentFiles}>
              {recentFiles.length === 0 ? (
                <div className="menu-empty" role="menuitem" aria-disabled="true">
                  {text.noRecentFiles}
                </div>
              ) : (
                <>
                  {recentFiles.map((entry) => {
                    const fileName = fileNameFromPath(entry.path);
                    return (
                      <div className="recent-file-row" key={entry.path.toLocaleLowerCase()}>
                        <button
                          role="menuitem"
                          title={fileName}
                          onClick={() => runMenuAction(() => requestDocumentTransition(() => openFilePath(entry.path, {
                            title: "File not found",
                            onFailure: () => setRecentFiles((history) => removeRecentFile(history, entry.path)),
                          })))}
                        >
                          <span className="recent-file-name">{fileName}</span>
                        </button>
                        <button
                          type="button"
                          className="recent-file-remove"
                          aria-label={`${text.removeRecentFile}: ${fileName}`}
                          title={text.removeRecentFile}
                          onClick={() => setRecentFiles((history) => removeRecentFile(history, entry.path))}
                        >×</button>
                      </div>
                    );
                  })}
                  <div className="menu-separator" />
                  <button role="menuitem" onClick={() => setRecentFiles([])}>{text.clearRecentFiles}</button>
                </>
              )}
              </div>}
              <button role="menuitem" onClick={() => runMenuAction(handleSaveAction)}>{text.save} <kbd>Ctrl+S</kbd></button>
              <button role="menuitem" onClick={() => runMenuAction(handleSaveAsAction)}>{text.saveAs}</button>
              <button role="menuitem" onClick={() => runMenuAction(handleExportHtml)}>{text.exportHtml}</button>
              <button role="menuitem" disabled={isPdfExporting || isDocumentSafetyActive} onClick={() => runMenuAction(handleExportPdf)}>{text.exportPdf}</button>
              <div className="menu-separator" />
              <button role="menuitem" onClick={() => runMenuAction(handleFileProperties)} disabled={!currentFile}>{text.fileProperties}</button>
              <div className="menu-separator" />
              <button role="menuitem" aria-label={text.settings} aria-expanded={isSettingsOpen} aria-controls="settings-group" onClick={() => setIsSettingsOpen((open) => !open)}>{text.settings}<span aria-hidden="true">{isSettingsOpen ? "▴" : "▾"}</span></button>
              {isSettingsOpen && <div id="settings-group" className="menu-command-group" role="group" aria-label={text.settings}>
                <MenuRadioItem name="language" value="en" checked={appLanguage === "en"} label={text.englishUi} onSelect={() => runMenuAction(() => setAppLanguage("en"))} />
                <MenuRadioItem name="language" value="ja" checked={appLanguage === "ja"} label={text.japaneseUi} onSelect={() => runMenuAction(() => setAppLanguage("ja"))} />
              </div>}
              <button role="menuitem" onClick={() => runMenuAction(handleExit)}>{text.exit}</button>
            </div>
          </div>

          <div className="menu-root" data-menu-id="edit" data-open={activeMenu === "edit"} onMouseEnter={() => activeMenu && setActiveMenu("edit")}>
            <button className="menu-title" aria-haspopup="menu" aria-expanded={activeMenu === "edit"} onClick={() => setActiveMenu((menu) => menu === "edit" ? null : "edit")}>{text.edit}</button>
            <div className="menu-popover" role="menu">
              <button role="menuitem" aria-label={text.search} aria-pressed={isNoteSearchVisible} onClick={() => runMenuAction(toggleNoteSearch)}>{text.search}<kbd>Ctrl+F</kbd></button>
              <button role="menuitem" aria-label={text.format} aria-expanded={isFormatOpen} aria-controls="format-group" onClick={() => setIsFormatOpen((open) => !open)}>{text.format}<span aria-hidden="true">{isFormatOpen ? "▴" : "▾"}</span></button>
              {isFormatOpen && <div id="format-group" className="menu-command-group" role="group" aria-label={text.format}>
                <MarkdownFormatMenu
                  language={appLanguage}
                  disabled={isFormattingDisabled}
                  formatJsonLabel={text.formatJson}
                  formattingContext={formattingContext}
                  onFormat={(command) => runMenuAction(() => handleMarkdownFormat(command))}
                  onFormatJson={() => runMenuAction(handleFormatJson)}
                />
              </div>}
            </div>
          </div>

          <div className="menu-root" data-menu-id="view" data-open={activeMenu === "view"} onMouseEnter={() => activeMenu && setActiveMenu("view")}>
            <button className="menu-title" aria-haspopup="menu" aria-expanded={activeMenu === "view"} onClick={() => setActiveMenu((menu) => (menu === "view" ? null : "view"))}>{text.view}</button>
            <div className="menu-popover" role="menu">
              <MenuRadioItem name="theme" value="system" checked={themeMode === "system"} label={text.systemTheme} onSelect={() => runMenuAction(() => setThemeMode("system"))} />
              <MenuRadioItem name="theme" value="light" checked={themeMode === "light"} label={text.lightTheme} onSelect={() => runMenuAction(() => setThemeMode("light"))} />
              <MenuRadioItem name="theme" value="dark" checked={themeMode === "dark"} label={text.darkTheme} onSelect={() => runMenuAction(() => setThemeMode("dark"))} />
              <div className="menu-separator" />
              <MenuRadioItem name="view-mode" value="edit" checked={editorMode === "edit"} label={text.editMode} onSelect={() => runMenuAction(() => selectEditorMode("edit"))} onReselect={() => runMenuAction(() => selectEditorMode("edit"))} />
              <MenuRadioItem name="view-mode" value="split" checked={editorMode === "split"} label={text.splitMode} onSelect={() => runMenuAction(() => selectEditorMode("split"))} onReselect={() => runMenuAction(() => selectEditorMode("split"))} />
              <MenuRadioItem name="view-mode" value="preview" checked={editorMode === "preview"} label={text.previewMode} onSelect={() => runMenuAction(() => selectEditorMode("preview"))} onReselect={() => runMenuAction(() => selectEditorMode("preview"))} />
              <MenuCheckboxItem checked={isOutlineVisible} label={text.outline} onToggle={() => runMenuAction(() => setIsOutlineVisible((visible) => !visible))} />
              <MenuCheckboxItem checked={isFormattingToolbarVisible} label={text.formattingToolbar} onToggle={() => runMenuAction(toggleFormattingToolbar)} />
              <div className="menu-separator" role="separator" />
              <button role="menuitem" onClick={() => runMenuAction(() => setIsAppearanceSettingsOpen(true))}>{text.appearance}</button>
              <button role="menuitem" onClick={() => runMenuAction(() => setSplitPercent(58))}>{text.resetSplit}</button>
            </div>
          </div>

          <div className="menu-root" data-menu-id="help" data-open={activeMenu === "help"} onMouseEnter={() => activeMenu && setActiveMenu("help")}>
            <button
              ref={helpMenuButtonRef}
              className="menu-title"
              aria-haspopup="menu"
              aria-expanded={activeMenu === "help"}
              disabled={isDecisionModalOpen}
              onClick={() => setActiveMenu((menu) => (menu === "help" ? null : "help"))}
            >{text.help}</button>
            <div className="menu-popover" role="menu">
              <button
                role="menuitem"
                disabled={isDecisionModalOpen}
                onClick={() => runMenuAction(() => {
                  if (!isDecisionModalOpen) setIsHelpOpen(true);
                })}
              >{text.howToUseKoharu}</button>
            </div>
          </div>

          <TabStrip tabs={tabs.current} active={active.current} label={tabLabel}
            file={currentFile} dirty={modified} disabled={isDocumentSafetyActive}
            newLabel={newTabLabel} closeLabel={closeTabLabel} language={appLanguage}
            onNew={handleNew} onClose={closeTab} onSelect={switchTab} />
          <ViewModeSwitcher
            mode={editorMode}
            labels={{ edit: text.editMode, split: text.splitMode, preview: text.previewMode }}
            onChange={selectEditorMode}
          />
        </nav>

      </header>

      {error && (
        <section className="error-banner" role="alert">
          <div>
            <strong>{error.title}</strong>
            <span>{error.message}</span>
          </div>
          <button onClick={() => setError(null)} aria-label={text.dismiss}>{text.dismiss}</button>
        </section>
      )}

      {isFileDragOver && (
        <section className="drop-overlay" aria-live="polite">
          <strong>{text.dropToOpen}</strong>
          <span>{text.dropDescription}</span>
        </section>
      )}

      <section className={`app-body${isOutlineVisible ? " has-outline" : ""}`}>
        {isOutlineVisible && (
          <OutlinePanel
            title={text.outline}
            emptyText={text.noHeadings}
            headings={outlineHeadings}
            onSelect={handleOutlineSelect}
            onClose={() => setIsOutlineVisible(false)}
          />
        )}
        <section
          className={`workspace${isSplitMode ? " is-split" : ""}${isDraggingSplit ? " resizing-pane" : ""}`}
          data-split-orientation={splitOrientation}
          ref={workspaceRef}
        >
          <article
            className={`editor-pane${isFormattingToolbarVisible ? " has-formatting-toolbar" : ""}`}
            hidden={!isEditorVisible}
            aria-hidden={!isEditorVisible}
          >
            <header className={`pane-header${isNoteSearchVisible ? " has-note-search" : ""}`}>
              <div className="pane-title">
                <span>{text.editor}</span>
              </div>
              <button
                type="button"
                className={`formatting-toolbar-toggle${isSplitMode ? " is-compact" : ""}`}
                aria-controls="formatting-toolbar-region"
                aria-expanded={isFormattingToolbarVisible}
                aria-label={isFormattingToolbarVisible ? text.hideFormattingToolbar : text.showFormattingToolbar}
                title={isFormattingToolbarVisible ? text.hideFormattingToolbar : text.showFormattingToolbar}
                onClick={toggleFormattingToolbar}
              >
                <svg aria-hidden="true" width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6">
                  <path d={isFormattingToolbarVisible ? "M3 10l5-5 5 5" : "M3 6l5 5 5-5"}/>
                </svg>
                <span className="formatting-toolbar-toggle-label">
                  {isFormattingToolbarVisible ? text.hideFormattingToolbar : text.showFormattingToolbar}
                </span>
              </button>
              {isNoteSearchVisible && (
                <div className="note-search" role="search" aria-label={text.find}>
                  <label htmlFor="note-search-input">{text.find}</label>
                  <div className="note-search-controls">
                    <input
                      id="note-search-input"
                      ref={searchInputRef}
                      type="search"
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          moveSearch(event.shiftKey ? -1 : 1);
                        } else if (event.key === "Escape") {
                          closeNoteSearch();
                        }
                      }}
                      placeholder={text.findText}
                      aria-label={text.find}
                    />
                    <span aria-live="polite" className="note-search-count">
                      {searchQuery ? `${hasSearchSelection ? activeSearchIndex + 1 : 0} / ${searchMatches.length}` : text.noSearch}
                    </span>
                    <button type="button" onClick={() => moveSearch(-1)} disabled={searchMatches.length === 0} aria-label={text.previous}>{text.previous}</button>
                    <button type="button" onClick={() => moveSearch(1)} disabled={searchMatches.length === 0} aria-label={text.next}>{text.next}</button>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery("");
                        setHasSearchSelection(false);
                        searchInputRef.current?.focus();
                      }}
                      disabled={!searchQuery}
                      aria-label={text.clear}
                    >
                      {text.clear}
                    </button>
                    <button type="button" onClick={closeNoteSearch} aria-label={text.close}>{text.close}</button>
                  </div>
                </div>
              )}
            </header>
            {isFormattingToolbarVisible && (
              <div id="formatting-toolbar-region" className="formatting-toolbar-region">
                <MarkdownToolbar
                  language={appLanguage}
                  disabled={isFormattingDisabled}
                  disabledReason={isDocumentSafetyActive && editorMode !== "preview" ? "documentSafety" : undefined}
                  formattingContext={formattingContext}
                  onFormat={handleMarkdownFormat}
                />
              </div>
            )}
            <MarkdownEditor
              key={documentSessionId}
              ref={editorRef}
              snapshot={active.current.snapshot}
              value={content}
              mode="source"
              themeMode={themeMode}
              language={appLanguage}
              placeholder={formattingUi.placeholders.editor}
              readOnly={isFormattingDisabled}
              onChange={handleContentChange}
              onFormattingContextChange={setFormattingContext}
            />
            <div className="editor-message-area">
              {formattingAnnouncement.message ? (
                <FormattingFeedback announcement={formattingAnnouncement} />
              ) : isToolbarHintVisible ? (
                <aside className="toolbar-hint" aria-label={text.toolbarHintTitle}>
                  <span>{text.toolbarHintBody}</span>
                  <button type="button" onClick={dismissToolbarHint}>{text.dismiss}</button>
                </aside>
              ) : (
                <FormattingFeedback announcement={formattingAnnouncement} />
              )}
            </div>
          </article>

          {isPreviewVisible && (
            <>
              {isSplitMode && <div
                className="splitter"
                role="separator"
                aria-label="Resize editor and preview panes"
                aria-orientation={splitOrientation}
                aria-valuemin={25}
                aria-valuemax={75}
                aria-valuenow={Math.round(splitPercent)}
                tabIndex={0}
                onPointerDown={(event) => {
                  event.currentTarget.setPointerCapture(event.pointerId);
                  setIsDraggingSplit(true);
                  updateSplitFromPointer(event.clientX, event.clientY);
                }}
                onKeyDown={(event) => {
                  const next = splitPercentFromKey(splitPercent, splitOrientation, event.key);
                  if (next === null) return;
                  event.preventDefault();
                  setSplitPercent(next);
                }}
              />}

              <article className={`preview-pane${editorMode === "preview" ? " has-preview-status" : ""}`}>
                <header className="pane-header">
                  <span>{text.preview}</span>
                  <small>{isPreviewPending ? text.updating : text.markdownPreview}</small>
                </header>
                {editorMode === "preview" && (
                  <p className="preview-formatting-status" role="status" tabIndex={0}>
                    {formattingUi.disabledReasons.preview}
                  </p>
                )}
                <MarkdownPreview
                  key={previewRefreshToken}
                  ref={previewRef}
                  markdown={previewContent}
                  currentFile={currentFile}
                  themeMode={themeMode}
                  onOpenExcalidraw={handleOpenExcalidrawPreview}
                  onOpenExternalLink={handleOpenExternalLink}
                  onOpenRelativeMarkdownLink={handleOpenRelativeMarkdownLink}
                />
              </article>
            </>
          )}
        </section>
      </section>

      <footer className="statusbar">
        <span className="pdf-export-status" role="status" aria-live="polite" title={pdfExportStatus}>{pdfExportStatus}</span>
        <span className="statusbar-file" title={fileStatusText}>
          {fileStatusText}
        </span>
        <span>{modified ? text.unsaved : text.saved}</span>
        <span>{editorMode === "edit" ? text.previewOff : text.previewOn}</span>
        <span>{text.lines} {stats.lines}</span>
        <span>{text.chars} {stats.chars}</span>
        <span className="statusbar-build">{formatBuildLabel(BUILD_INFO.buildNumber)}</span>
      </footer>

      {fileProperties && (
        <section className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="file-properties-title">
          <div className="file-properties-modal">
            <header className="modal-toolbar">
              <div>
                <strong id="file-properties-title">{text.fileProperties.replace("...", "")}</strong>
                <span>{fileProperties.path}</span>
              </div>
              <button type="button" onClick={() => setFileProperties(null)}>{text.close}</button>
            </header>
            <dl className="file-properties-grid">
              <dt>{text.path}</dt>
              <dd>{fileProperties.path}</dd>
              <dt>{text.created}</dt>
              <dd>{fileProperties.createdMs === null ? text.unavailable : formatFileDate(fileProperties.createdMs)}</dd>
              <dt>{text.modified}</dt>
              <dd>{fileProperties.modifiedMs === null ? text.unavailable : formatFileDate(fileProperties.modifiedMs)}</dd>
              <dt>{text.size}</dt>
              <dd>{fileProperties.size.toLocaleString()} {text.bytes}</dd>
            </dl>
          </div>
        </section>
      )}

      {isHelpOpen && !isDecisionModalOpen && (
        <HelpDialog
          language={appLanguage}
          returnFocusTo={helpMenuButtonRef.current}
          onClose={() => setIsHelpOpen(false)}
        />
      )}

      {isAppearanceSettingsOpen && (
        <section className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="appearance-settings-title">
          <div className="file-properties-modal">
            <header className="modal-toolbar">
              <div>
                <strong id="appearance-settings-title">{text.appearanceTitle}</strong>
                <span>{text.appearanceDescription}</span>
              </div>
              <button type="button" onClick={() => setIsAppearanceSettingsOpen(false)}>{text.close}</button>
            </header>
            <div className="appearance-settings-body">
              <label>
                <span>{text.startupMode}</span>
                <select
                  name="startup-mode"
                  value={startupMode}
                  onChange={(event) => setStartupMode(resolveStartupMode(event.target.value))}
                >
                  <option value="edit">{text.editMode}</option>
                  <option value="split">{text.splitMode}</option>
                  <option value="preview">{text.previewMode}</option>
                  <option value="last">{text.lastMode}</option>
                </select>
              </label>
              <label>
                <span>{text.editorFontSize}</span>
                <input type="range" min="10" max="28" step="1" value={editorFontSize} onChange={(event) => setEditorFontSize(Number(event.target.value))} />
                <output>{editorFontSize}px</output>
              </label>
              <label>
                <span>{text.editorLineHeight}</span>
                <input type="range" min="1.1" max="2.4" step="0.05" value={editorLineHeight} onChange={(event) => setEditorLineHeight(Number(event.target.value))} />
                <output>{editorLineHeight.toFixed(2)}</output>
              </label>
              <label>
                <span>{text.previewFontSize}</span>
                <input type="range" min="10" max="30" step="1" value={previewFontSize} onChange={(event) => setPreviewFontSize(Number(event.target.value))} />
                <output>{previewFontSize}px</output>
              </label>
              <label>
                <span>{text.previewLineHeight}</span>
                <input type="range" min="1.1" max="2.4" step="0.05" value={previewLineHeight} onChange={(event) => setPreviewLineHeight(Number(event.target.value))} />
                <output>{previewLineHeight.toFixed(2)}</output>
              </label>
              <label>
                <span>{text.interfaceFontSize}</span>
                <input type="range" min="10" max="18" step="1" value={uiFontSize} onChange={(event) => setUiFontSize(Number(event.target.value))} />
                <output>{uiFontSize}px</output>
              </label>
              <button
                type="button"
                onClick={() => {
                  setStartupMode("edit");
                  setEditorFontSize(14);
                  setEditorLineHeight(1.55);
                  setPreviewFontSize(16);
                  setPreviewLineHeight(1.65);
                  setUiFontSize(13);
                }}
              >
                {text.resetAppearance}
              </button>
              <ColorSchemeSettings
                language={appLanguage}
                scheme={colorScheme}
                customScheme={customScheme}
                onChange={changeColorScheme}
                activeTheme={activePalette}
                onThemeChange={setThemeMode}
              />
            </div>
          </div>
        </section>
      )}

      {isUnsavedPromptOpen && (
        <DecisionDialog
          title={safetyText.unsavedTitle}
          message={safetyText.unsavedMessage}
          actions={[
            { id: "save", label: safetyText.save, emphasis: "primary" },
            { id: "discard", label: safetyText.dontSave, emphasis: "danger" },
            { id: "cancel", label: safetyText.cancel },
          ]}
          cancelId="cancel"
          onDecision={(id) => resolveUnsavedDecision(id as UnsavedDecision)}
        />
      )}

      {startupRecoveryDraft && (
        <DecisionDialog
          title={safetyText.recoveryTitle}
          message={(startupRecoveryDraft.documentPath || text.untitled) + " — " + safetyText.recoveryMessage}
          actions={[
            { id: "recover", label: safetyText.recover, emphasis: "primary" },
            { id: "discard", label: safetyText.discardRecovery, emphasis: "danger" },
          ]}
          cancelId="recover"
          onDecision={(id) => void finishStartupRecovery(id === "recover")}
        />
      )}

      {excalidrawSession && (
        <Suspense fallback={<div className="modal-backdrop">{text.loadingExcalidraw}</div>}>
          <ExcalidrawEditor
            ref={excalidrawEditorRef}
            path={excalidrawSession.path}
            initialScene={excalidrawSession.scene}
            onClose={() => {
              handleExcalidrawDirtyChange(false);
              setExcalidrawSession(null);
            }}
            onSaved={() => void handleExcalidrawSaved(excalidrawSession.path)}
            onDirtyChange={handleExcalidrawDirtyChange}
            onError={(message) => showError(text.excalidrawSaveFailed, message)}
          />
        </Suspense>
      )}
    </main>
  );
}
