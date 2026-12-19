// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { mockIPC, mockWindows } from "@tauri-apps/api/mocks";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";

const dialogMocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
}));

const tauriMocks = vi.hoisted(() => ({
  exportPdf: vi.fn(),
  appendDebugLog: vi.fn(),
  deleteRecoveryDraft: vi.fn(),
  exitApp: vi.fn(),
  getDebugLogPath: vi.fn(),
  getFileProperties: vi.fn(),
  getStartupFilePath: vi.fn(),
  takeIncomingPaths: vi.fn(async () => []),
  openFileInNewInstance: vi.fn(),
  readExcalidrawFile: vi.fn(),
  readRecoveryDraft: vi.fn(),
  readTextFile: vi.fn(),
  resolveRelativePath: vi.fn(),
  writeBinaryFile: vi.fn(),
  writeExcalidrawFile: vi.fn(),
  writeRecoveryDraft: vi.fn(),
  writeTextFile: vi.fn(),
}));

vi.mock("@tauri-apps/plugin-dialog", () => dialogMocks);
vi.mock("./tauri", () => tauriMocks);
const pdfMocks = vi.hoisted(() => ({ createPdfHtml: vi.fn() }));
vi.mock("./exportPdf", () => pdfMocks);

let container: HTMLDivElement;
let root: Root;

function matchMedia(query: string): MediaQueryList {
  return {
    matches: false,
    media: query,
    onchange: null,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
    addListener: vi.fn(),
    removeListener: vi.fn(),
    dispatchEvent: vi.fn(),
  };
}

async function shortcut(target: EventTarget, key: string, options: KeyboardEventInit = {}) {
  const event = new KeyboardEvent("keydown", {
    key,
    bubbles: true,
    cancelable: true,
    ctrlKey: true,
    ...options,
  });
  await act(async () => {
    target.dispatchEvent(event);
    await new Promise((resolve) => window.setTimeout(resolve, 0));
  });
  return event;
}

function editorContent() {
  const editor = container.querySelector<HTMLElement>(".cm-content");
  if (!editor) throw new Error("CodeMirror content element not found");
  const content = editor.cloneNode(true) as HTMLElement;
  content.querySelector(".cm-placeholder")?.remove();
  return content.textContent ?? "";
}

function button(label: string, scope: ParentNode = container) {
  const match = Array.from(scope.querySelectorAll<HTMLButtonElement>("button"))
    .find((candidate) => candidate.getAttribute("aria-label") === label || candidate.textContent === label);
  if (!match) throw new Error(`Button not found: ${label}`);
  return match;
}

function editorPane() {
  const pane = container.querySelector<HTMLElement>(".editor-pane");
  if (!pane) throw new Error("Editor pane not found");
  return pane;
}

async function click(target: HTMLElement) {
  await act(async () => {
    target.click();
    await Promise.resolve();
  });
}

async function remountApp() {
  act(() => root.unmount());
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
    await Promise.resolve();
  });
}

async function openStartupModeSetting() {
  await click(button("View"));
  await click(button("Display settings..."));
  const select = container.querySelector<HTMLSelectElement>('select[name="startup-mode"]');
  if (!select) throw new Error("Startup mode setting not found");
  return select;
}

function focus(target: HTMLElement) {
  act(() => target.focus());
}

async function openHelpFromMenu() {
  const invoker = button("Help");
  await click(invoker);
  const menuItem = button("How to use Koharu");
  focus(menuItem);
  await click(menuItem);
  return { invoker, menuItem };
}

beforeEach(async () => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  window.localStorage.clear();
  window.localStorage.setItem("koharu-language", "en");
  window.localStorage.setItem("koharu-editor-mode", "edit");
  window.localStorage.setItem("koharu-toolbar-hint-dismissed", "true");
  Object.defineProperty(window, "matchMedia", { configurable: true, value: vi.fn(matchMedia) });
  Object.defineProperty(Range.prototype, "getClientRects", {
    configurable: true,
    value: () => [],
  });
  tauriMocks.appendDebugLog.mockResolvedValue(undefined);
  tauriMocks.deleteRecoveryDraft.mockResolvedValue(undefined);
  tauriMocks.writeTextFile.mockResolvedValue(undefined);
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
    await Promise.resolve();
  });
});

afterEach(() => {
  act(() => root.unmount());
  vi.unstubAllGlobals();
  container.remove();
  window.localStorage.clear();
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
  vi.clearAllMocks();
});

describe("document session safety", () => {
  it("exports unsaved content without changing document identity or display mode", async () => {
    await shortcut(window, "b");
    const content = editorContent();
    dialogMocks.save.mockResolvedValueOnce("C:\\notes\\export.pdf");
    pdfMocks.createPdfHtml.mockResolvedValueOnce("<html>PDF snapshot</html>");
    tauriMocks.exportPdf.mockResolvedValueOnce(undefined);
    await click(button("File"));
    await click(button("Export as PDF..."));
    expect(pdfMocks.createPdfHtml).toHaveBeenCalledWith(expect.objectContaining({ content, currentFile: null }));
    expect(tauriMocks.exportPdf).toHaveBeenCalledWith("C:\\notes\\export.pdf", "<html>PDF snapshot</html>");
    expect(editorContent()).toBe(content);
    expect(container.querySelector(".statusbar-file")?.textContent).toBe("File: Untitled");
    expect(container.querySelector(".statusbar")?.textContent).toContain("Unsaved");
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
    expect(container.querySelector('[role="status"].pdf-export-status')?.textContent).toContain("PDF saved");
  });

  it("treats a canceled PDF save dialog as a no-op", async () => {
    dialogMocks.save.mockResolvedValueOnce(null);
    await click(button("File"));
    await click(button("Export as PDF..."));
    expect(pdfMocks.createPdfHtml).not.toHaveBeenCalled();
    expect(tauriMocks.exportPdf).not.toHaveBeenCalled();
    expect(container.querySelector(".error-banner")).toBeNull();
  });

  it("blocks a second PDF export while rendering and reports failure", async () => {
    let reject!: (error: Error) => void;
    pdfMocks.createPdfHtml.mockImplementationOnce(() => new Promise((_resolve, onReject) => { reject = onReject; }));
    dialogMocks.save.mockResolvedValueOnce("C:\\notes\\export.pdf");
    await click(button("File"));
    const exportButton = button("Export as PDF...");
    await click(exportButton);
    expect(exportButton.disabled).toBe(true);
    await click(exportButton);
    expect(dialogMocks.save).toHaveBeenCalledTimes(1);
    await act(async () => { reject(new Error("Broken diagram")); });
    expect(container.querySelector(".error-banner")?.textContent).toContain("Broken diagram");
    expect(exportButton.disabled).toBe(false);
    expect(container.querySelector(".pdf-export-status")?.textContent).not.toContain("PDF saved");
  });

  it.each(["preview", "split", "edit", "invalid", null])("defaults to Edit regardless of the last mode %s", async (mode) => {
    window.localStorage.removeItem("koharu-startup-mode");
    if (mode) window.localStorage.setItem("koharu-editor-mode", mode);
    else window.localStorage.removeItem("koharu-editor-mode");
    await remountApp();
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
    expect(container.querySelector(".preview-pane")).toBeNull();
    expect(container.querySelector(".outline-panel")).toBeNull();
    expect(editorPane().hidden).toBe(false);
  });

  it.each(["split", "preview", "last"])("applies the %s startup choice only on the next launch", async (mode) => {
    const select = await openStartupModeSetting();
    expect(select.value).toBe("edit");
    await act(async () => {
      select.value = mode;
      select.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await click(button("Close"));
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher")!;
    expect(switcher.dataset.mode).toBe("edit");
    await click(button(mode === "preview" ? "Split" : "Preview", switcher));
    await remountApp();

    const expected = mode === "last" ? "preview" : mode;
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe(expected);
    expect(editorPane().hidden).toBe(expected === "preview");
    expect(container.querySelector(".preview-pane")).not.toBeNull();
    expect((await openStartupModeSetting()).value).toBe(mode);
    await click(button("Reset display settings"));
    await remountApp();
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
  });

  it.each([
    ["file", null, "edit"],
    ["file", "invalid", "edit"],
    ["file", "split", "split"],
    ["Recover", "preview", "preview"],
    ["Discard", "split", "split"],
  ] as const)("uses the startup preference for %s with setting %s", async (action, setting, expected) => {
    vi.stubGlobal("__TAURI_INTERNALS__", {});
    vi.stubGlobal("__TAURI_EVENT_PLUGIN_INTERNALS__", {});
    mockWindows("main");
    mockIPC(() => undefined);
    window.localStorage.setItem("koharu-editor-mode", expected === "preview" ? "split" : "preview");
    if (setting) window.localStorage.setItem("koharu-startup-mode", setting);
    else window.localStorage.removeItem("koharu-startup-mode");
    const path = "C:\\notes\\startup.md";
    tauriMocks.getStartupFilePath.mockResolvedValueOnce(action === "Recover" ? null : path);
    tauriMocks.readRecoveryDraft.mockResolvedValueOnce(action === "file" ? [] : [["a", {
      schemaVersion: 1, documentPath: null, content: "draft", updatedMs: 1,
    }]]);
    if (action !== "Recover") tauriMocks.readTextFile.mockResolvedValueOnce({ path, content: "file" });
    await remountApp();
    if (action !== "file") await click(button(action, container.querySelector('[role="dialog"]')!));

    expect(editorContent()).toBe(action === "Recover" ? "draft" : "file");
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe(expected);
  });

  it("groups appearance under View and language under Settings", async () => {
    await click(button("View"));
    const view = container.querySelector('.menu-root[data-open="true"]')!;
    expect(button("Display settings...", view)).toBeTruthy();
    expect(view.textContent).not.toContain("English UI");
    await click(button("File"));
    await click(button("Settings"));
    const settings = container.querySelector('.menu-root[data-open="true"]')!;
    expect(settings.textContent).toContain("English UI");
    expect(settings.textContent).not.toContain("Display settings...");
  });

  it.each(["getter", "getItem", "setItem"] as const)(
    "mounts with a visible, usable formatting toolbar when the localStorage %s throws",
    async (failure) => {
      act(() => root.unmount());
      const localStorageDescriptor = Object.getOwnPropertyDescriptor(window, "localStorage");
      if (!localStorageDescriptor) throw new Error("localStorage descriptor not found");
      Object.defineProperty(window, "localStorage", failure === "getter" ? {
        configurable: true,
        get: () => {
          throw new Error("storage denied");
        },
      } : {
        configurable: true,
        value: {
          getItem: () => {
            if (failure === "getItem") throw new Error("storage denied");
            return null;
          },
          setItem: () => {
            if (failure === "setItem") throw new Error("storage denied");
          },
        },
      });
      root = createRoot(container);

      try {
        await act(async () => {
          root.render(<App />);
          await Promise.resolve();
        });

        const toggle = container.querySelector<HTMLButtonElement>(".formatting-toolbar-toggle");
        expect(toggle?.getAttribute("aria-expanded")).toBe("true");
        expect(editorPane().querySelector("#formatting-toolbar-region")).not.toBeNull();

        if (!toggle) throw new Error("Formatting toolbar toggle not found");
        await click(toggle);

        expect(toggle.getAttribute("aria-expanded")).toBe("false");
        expect(container.querySelector('[role="alert"]')).toBeNull();
      } finally {
        Object.defineProperty(window, "localStorage", localStorageDescriptor);
      }
    },
  );

  it("toggles the formatting toolbar from the pane header and persists the choice", async () => {
    const toggle = button("Hide formatting toolbar", editorPane());
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(toggle.getAttribute("aria-controls")).toBe("formatting-toolbar-region");
    expect(editorPane().classList.contains("has-formatting-toolbar")).toBe(true);
    expect(editorPane().querySelector("#formatting-toolbar-region")).not.toBeNull();

    await click(toggle);

    expect(button("Show formatting toolbar", editorPane()).getAttribute("aria-expanded")).toBe("false");
    expect(editorPane().classList.contains("has-formatting-toolbar")).toBe(false);
    expect(editorPane().querySelector("#formatting-toolbar-region")).toBeNull();
    expect(window.localStorage.getItem("koharu-formatting-toolbar-visibility")).toBe("hidden");
  });

  it("restores a hidden formatting toolbar preference on mount", async () => {
    act(() => root.unmount());
    window.localStorage.setItem("koharu-formatting-toolbar-visibility", "hidden");
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
      await Promise.resolve();
    });

    expect(button("Show formatting toolbar", editorPane()).getAttribute("aria-expanded")).toBe("false");
    expect(editorPane().querySelector("#formatting-toolbar-region")).toBeNull();
  });

  it("renders the message area after the editor and localizes the toggle", async () => {
    const pane = editorPane();
    const editor = pane.querySelector(".markdown-editor");
    const messageArea = pane.querySelector(".editor-message-area");
    if (!editor || !messageArea) throw new Error("Editor layout regions not found");
    expect(editor.compareDocumentPosition(messageArea) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
    expect(messageArea.querySelector(".formatting-feedback")).not.toBeNull();

    await click(button("File"));
    await click(button("Settings"));
    const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    const japaneseUi = viewMenu?.querySelector<HTMLInputElement>('input[name="language"][value="ja"]');
    if (!japaneseUi) throw new Error("Japanese UI choice not found");
    await click(japaneseUi);

    expect(button("書式バーを隠す", editorPane()).getAttribute("aria-expanded")).toBe("true");
  });

  it("keeps guidance at the bottom and the toggle available only with a visible editor pane", async () => {
    act(() => root.unmount());
    window.localStorage.removeItem("koharu-toolbar-hint-dismissed");
    root = createRoot(container);
    await act(async () => {
      root.render(<App />);
      await Promise.resolve();
    });

    const pane = editorPane();
    expect(pane.querySelector(".editor-message-area .toolbar-hint")).not.toBeNull();
    expect(pane.querySelector(".formatting-toolbar-region .toolbar-hint")).toBeNull();

    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");
    await click(button("Split", switcher));
    expect(pane.hidden).toBe(false);
    expect(button("Hide formatting toolbar", pane)).not.toBeNull();

    await click(button("Preview", switcher));
    expect(pane.hidden).toBe(true);
    expect(pane.getAttribute("aria-hidden")).toBe("true");
  });

  it("compacts the minimum-width Split toggle while retaining localized accessible names", async () => {
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");

    const editToggle = button("Hide formatting toolbar", editorPane());
    expect(editToggle.classList.contains("is-compact")).toBe(false);

    await click(button("Split", switcher));

    const splitToggle = button("Hide formatting toolbar", editorPane());
    expect(splitToggle.classList.contains("is-compact")).toBe(true);
    expect(splitToggle.getAttribute("aria-label")).toBe("Hide formatting toolbar");

    await click(button("File"));
    await click(button("Settings"));
    const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    const japaneseUi = viewMenu?.querySelector<HTMLInputElement>('input[name="language"][value="ja"]');
    if (!japaneseUi) throw new Error("Japanese UI choice not found");
    await click(japaneseUi);

    const japaneseToggle = button("書式バーを隠す", editorPane());
    expect(japaneseToggle.classList.contains("is-compact")).toBe(true);
    expect(japaneseToggle.getAttribute("aria-label")).toBe("書式バーを隠す");
  });

  it("keeps untitled file identity in the status bar instead of the editor header", () => {
    const pane = editorPane();
    const paneTitle = pane.querySelector<HTMLElement>(".pane-title");
    const statusFile = container.querySelector<HTMLElement>(".statusbar-file");
    if (!paneTitle || !statusFile) throw new Error("File identity regions not found");

    expect(paneTitle.textContent).toBe("Editor");
    expect(paneTitle.querySelector("small")).toBeNull();
    expect(statusFile.textContent).toBe("File: Untitled");
    expect(statusFile.title).toBe("File: Untitled");
  });

  it("keeps a long opened path only in the shrinkable status item", async () => {
    const path = "C:\\notes\\a-very-long-folder-name\\another-long-folder-name\\compact-header.md";
    dialogMocks.open.mockResolvedValueOnce(path);
    tauriMocks.readTextFile.mockResolvedValueOnce({ path, content: "# Compact" });

    await shortcut(window, "o");

    const pane = editorPane();
    const statusFile = container.querySelector<HTMLElement>(".statusbar-file");
    if (!statusFile) throw new Error("Status file item not found");
    expect(pane.querySelector(".pane-title")?.textContent).toBe("Editor");
    expect(pane.textContent).not.toContain(path);
    expect(statusFile.textContent).toBe(`File: ${path}`);
    expect(statusFile.title).toBe(`File: ${path}`);
  });

  it("marks only an active search header as expanded", async () => {
    const pane = editorPane();
    const header = pane.querySelector<HTMLElement>(".pane-header");
    if (!header) throw new Error("Editor header not found");
    expect(header.classList.contains("has-note-search")).toBe(false);

    await shortcut(window, "f");

    expect(header.classList.contains("has-note-search")).toBe(true);
    expect(header.querySelector('[role="search"]')).not.toBeNull();
  });

  it("toggles search through the Edit menu", async () => {
    await click(button("Edit", container.querySelector(".menubar-shell")!));
    const searchToggle = button("Search");
    expect(container.querySelector('[role="search"]')).toBeNull();

    await click(searchToggle);
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 25));
    });

    expect(container.querySelector('[role="search"]')).not.toBeNull();
    expect(searchToggle.getAttribute("aria-pressed")).toBe("true");
    expect(container.querySelector('.menu-root[data-open="true"] .menu-popover')).toBeNull();

    await click(button("Edit", container.querySelector(".menubar-shell")!));
    await click(searchToggle);

    expect(container.querySelector('[role="search"]')).toBeNull();
    expect(searchToggle.getAttribute("aria-pressed")).toBe("false");
  });

  it("switches Preview to Split before Ctrl+F exposes and focuses Find", async () => {
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");
    await click(button("Preview", switcher));
    expect(editorPane().hidden).toBe(true);

    expect((await shortcut(window, "f")).defaultPrevented).toBe(true);
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 25));
    });

    const searchInput = container.querySelector<HTMLInputElement>("#note-search-input");
    if (!searchInput) throw new Error("Find input not found");
    expect(button("Split", switcher).getAttribute("aria-pressed")).toBe("true");
    expect(editorPane().hidden).toBe(false);
    expect(editorPane().getAttribute("aria-hidden")).toBe("false");
    expect(searchInput.closest(".editor-pane")).toBe(editorPane());
    expect(document.activeElement).toBe(searchInput);
    expect(container.querySelector(".preview-pane")).not.toBeNull();
    expect(window.localStorage.getItem("koharu-toolbar-hint-dismissed")).toBe("true");
  });

  it("focuses the replacement editor after a successful Open from the focused editor", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\focused-open.md");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\focused-open.md",
      content: "replacement",
    });
    const previousEditor = container.querySelector<HTMLElement>(".cm-content");
    if (!previousEditor) throw new Error("CodeMirror content element not found");
    focus(previousEditor);
    expect(document.activeElement).toBe(previousEditor);

    await shortcut(previousEditor, "o");

    const replacementEditor = container.querySelector<HTMLElement>(".cm-content");
    if (!replacementEditor) throw new Error("Replacement CodeMirror editor not found");
    expect(replacementEditor).not.toBe(previousEditor);
    expect(editorContent()).toBe("replacement");
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 25));
    });
    expect(document.activeElement).toBe(replacementEditor);
  });

  it("keeps the existing editor focused when Open is canceled", async () => {
    dialogMocks.open.mockResolvedValueOnce(null);
    const editor = container.querySelector<HTMLElement>(".cm-content");
    if (!editor) throw new Error("CodeMirror content element not found");
    focus(editor);

    await shortcut(editor, "o");

    expect(container.querySelector(".cm-content")).toBe(editor);
    expect(document.activeElement).toBe(editor);
  });

  it("keeps the existing editor focused when Open fails", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\missing.md");
    tauriMocks.readTextFile.mockRejectedValueOnce(new Error("File not found"));
    const editor = container.querySelector<HTMLElement>(".cm-content");
    if (!editor) throw new Error("CodeMirror content element not found");
    focus(editor);

    await shortcut(editor, "o");

    expect(container.querySelector(".cm-content")).toBe(editor);
    expect(document.activeElement).toBe(editor);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("File not found");
  });

  it("preserves the dirty tab without prompting when opening a second file", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\after-dialog.md");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\after-dialog.md",
      content: "after dialog",
    });
    const previousEditor = container.querySelector<HTMLElement>(".cm-content");
    if (!previousEditor) throw new Error("CodeMirror content element not found");
    focus(previousEditor);
    await shortcut(previousEditor, "b");

    await shortcut(previousEditor, "o");

    expect(container.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelectorAll(".doc-tab")).toHaveLength(2);
    expect(container.querySelector(".tab-dirty")).not.toBeNull();
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 25));
    });

    const replacementEditor = container.querySelector<HTMLElement>(".cm-content");
    if (!replacementEditor) throw new Error("Replacement CodeMirror editor not found");
    expect(replacementEditor).not.toBe(previousEditor);
    expect(editorContent()).toBe("after dialog");
    expect(document.activeElement).toBe(replacementEditor);
  });

  it("does not focus the hidden replacement editor when Open succeeds in Preview", async () => {
    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");
    const previewButton = button("Preview", viewModeSwitcher);
    focus(previewButton);
    await click(previewButton);
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\preview-open.md");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\preview-open.md",
      content: "preview replacement",
    });

    await shortcut(window, "o");

    expect(editorContent()).toBe("preview replacement");
    expect(document.activeElement).toBe(previewButton);
    expect(document.activeElement).not.toBe(container.querySelector(".cm-content"));
  });

  it("saves newly opened B after Undo instead of restoring and saving document A", async () => {
    dialogMocks.open
      .mockResolvedValueOnce("C:\\notes\\A.md")
      .mockResolvedValueOnce("C:\\notes\\B.md");
    tauriMocks.readTextFile
      .mockResolvedValueOnce({ path: "C:\\notes\\A.md", content: "alpha" })
      .mockResolvedValueOnce({ path: "C:\\notes\\B.md", content: "bravo" });

    await shortcut(window, "o");
    expect(editorContent()).toBe("alpha");

    await shortcut(window, "b");
    expect(editorContent()).not.toBe("alpha");
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 250));
    });
    await shortcut(window, "s");
    expect(tauriMocks.writeTextFile).toHaveBeenLastCalledWith(
      "C:\\notes\\A.md",
      editorContent(),
    );

    await shortcut(window, "o");
    expect(dialogMocks.open).toHaveBeenCalledTimes(2);
    expect(tauriMocks.readTextFile).toHaveBeenLastCalledWith("C:\\notes\\B.md");

    const editor = container.querySelector<HTMLElement>(".cm-content");
    if (!editor) throw new Error("CodeMirror content element not found");
    await shortcut(editor, "z");
    await shortcut(window, "s");

    expect(tauriMocks.writeTextFile).toHaveBeenLastCalledWith("C:\\notes\\B.md", "bravo");
  });

  it("suppresses Markdown formatting shortcuts while Preview is active", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\preview.md");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\preview.md",
      content: "plain text",
    });
    await shortcut(window, "o");
    expect(editorContent()).toBe("plain text");

    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");
    await click(button("Preview", viewModeSwitcher));
    const before = editorContent();

    expect((await shortcut(window, "b")).defaultPrevented).toBe(true);
    expect((await shortcut(window, "i")).defaultPrevented).toBe(true);
    expect(editorContent()).toBe(before);
  });

  it("switches a successfully created blank document to Edit without replacing the saved startup mode", async () => {
    window.localStorage.setItem("koharu-startup-mode", "split");
    await remountApp();
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");
    await click(button("Preview", switcher));

    await shortcut(window, "n");

    expect(switcher.getAttribute("data-mode")).toBe("edit");
    expect(editorContent()).toBe("");
    await remountApp();
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("split");
  });

  it.each([
    ["View mode switcher", async () => {
      const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
      if (!switcher) throw new Error("View mode switcher not found");
      await click(button("Edit", switcher));
    }],
    ["View menu", async () => {
      await click(button("View"));
      const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
      const editChoice = viewMenu?.querySelector<HTMLInputElement>('input[name="view-mode"][value="edit"]');
      if (!editChoice) throw new Error("Edit menu choice not found");
      expect(editChoice.checked).toBe(true);
      await click(editChoice);
    }],
  ])("allows reselecting Edit after New from the %s", async (_control, selectEdit) => {
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");
    await click(button("Preview", switcher));

    await shortcut(window, "n");
    expect(switcher.getAttribute("data-mode")).toBe("edit");

    await selectEdit();

    await remountApp();
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
  });

  it("starts a blank session in Edit after cycling modes", async () => {
    expect((await shortcut(window, "m", { altKey: true })).defaultPrevented).toBe(true);

    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("split");
    await remountApp();
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
  });

  it.each(["Edit", "Split", "Preview"])("remembers %s selected with the mode switcher across launches", async (mode) => {
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher")!;
    await click(button("Split", switcher));
    await click(button(mode, switcher));
    await remountApp();
    expect(window.localStorage.getItem("koharu-editor-mode")).toBe(mode.toLowerCase());
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("edit");
  });

  it("preserves Preview and the current document when tab close is canceled", async () => {
    await shortcut(window, "b");
    const contentBeforeNew = editorContent();
    const switcher = container.querySelector<HTMLElement>(".view-mode-switcher");
    if (!switcher) throw new Error("View mode switcher not found");
    await click(button("Preview", switcher));

    await shortcut(window, "w");
    const dialog = container.querySelector<HTMLElement>('[role="dialog"]');
    if (!dialog) throw new Error("Unsaved-decision dialog not found");
    await click(button("Cancel", dialog));
    await act(async () => { await Promise.resolve(); });

    expect(switcher.getAttribute("data-mode")).toBe("preview");
    expect(editorContent()).toBe(contentBeforeNew);
  });

  it("disables Markdown and JSON Format-menu actions while Preview is active", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\preview.json");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\preview.json",
      content: '{"name":"Koharu","ready":true}',
    });
    await shortcut(window, "o");
    const before = editorContent();

    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");
    await click(button("Preview", viewModeSwitcher));
    await click(button("Edit"));
    await click(button("Format", container.querySelector('.menu-root[data-open="true"]')!));

    const formatMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!formatMenu) throw new Error("Format menu not found");
    const bold = button("Bold", formatMenu);
    const formatJson = button("Format JSON", formatMenu);
    expect(bold.disabled).toBe(true);
    expect(formatJson.disabled).toBe(true);

    await click(bold);
    await click(formatJson);
    expect(editorContent()).toBe(before);
  });

  it("exposes one focusable English Preview reason outside the hidden editor pane", async () => {
    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");

    await click(button("Preview", viewModeSwitcher));

    const toolbar = container.querySelector<HTMLElement>('[role="toolbar"]');
    if (!toolbar) throw new Error("Markdown toolbar not found");
    const previewPane = container.querySelector<HTMLElement>(".preview-pane");
    if (!previewPane) throw new Error("Preview pane not found");
    const previewHeader = previewPane.querySelector<HTMLElement>(":scope > .pane-header");
    const status = previewPane.querySelector<HTMLElement>('[role="status"]');
    const previewBody = previewPane.querySelector<HTMLElement>(":scope > .preview-body");
    if (!previewHeader || !status || !previewBody) throw new Error("Preview regions not found");
    expect(status?.textContent).toBe(
      "Formatting is unavailable in Preview. Switch to Edit or Split to make changes.",
    );
    expect(status?.tabIndex).toBe(0);
    expect(previewPane.classList.contains("has-preview-status")).toBe(true);
    expect(status.parentElement).toBe(previewPane);
    expect(previewHeader.nextElementSibling).toBe(status);
    expect(status.nextElementSibling).toBe(previewBody);
    expect(previewHeader.contains(status)).toBe(false);
    expect(status?.closest(".editor-pane")).toBeNull();
    expect(toolbar.getAttribute("aria-describedby")).toBeNull();
    expect(toolbar.querySelector('[role="status"]')).toBeNull();
    expect(Array.from(container.querySelectorAll('.preview-pane [role="status"]')).filter((candidate) => (
      candidate.textContent?.includes("Formatting is unavailable in Preview")
    ))).toHaveLength(1);
  });

  it("exposes one focusable Japanese Preview reason in the visible preview pane", async () => {
    await click(button("File"));
    await click(button("Settings"));
    const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!viewMenu) throw new Error("View menu not found");
    const japaneseUi = viewMenu.querySelector<HTMLInputElement>('input[name="language"][value="ja"]');
    if (!japaneseUi) throw new Error("Japanese UI choice not found");
    await click(japaneseUi);
    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");

    await click(button("プレビュー", viewModeSwitcher));

    const status = container.querySelector<HTMLElement>('.preview-pane [role="status"]');
    expect(status?.textContent).toBe(
      "プレビュー表示では書式設定を使用できません。編集または分割表示に切り替えてください。",
    );
    expect(status?.tabIndex).toBe(0);
    expect(container.querySelectorAll('.preview-pane [role="status"]')).toHaveLength(1);
  });

  it("describes document-safety-disabled formatting in Japanese through the real toolbar", async () => {
    await click(button("File"));
    await click(button("Settings"));
    const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!viewMenu) throw new Error("View menu not found");
    const japaneseUi = viewMenu.querySelector<HTMLInputElement>('input[name="language"][value="ja"]');
    if (!japaneseUi) throw new Error("Japanese UI choice not found");
    await click(japaneseUi);
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\pending-ja.md");
    tauriMocks.readTextFile.mockReturnValueOnce(new Promise(() => undefined));

    await shortcut(window, "o");

    const toolbar = container.querySelector<HTMLElement>('[role="toolbar"]');
    if (!toolbar) throw new Error("Markdown toolbar not found");
    const reasonId = toolbar.getAttribute("aria-describedby");
    expect(reasonId ? document.getElementById(reasonId)?.textContent : null).toBe(
      "文書を安全に処理している間は書式設定を使用できません。",
    );
  });

  it("uses the same Japanese placeholders from the toolbar and Format menu", async () => {
    await click(button("File"));
    await click(button("Settings"));
    const viewMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!viewMenu) throw new Error("View menu not found");
    const japaneseUi = viewMenu.querySelector<HTMLInputElement>('input[name="language"][value="ja"]');
    if (!japaneseUi) throw new Error("Japanese UI choice not found");
    await click(japaneseUi);

    expect(container.querySelector(".cm-placeholder")?.textContent).toBe("ここに Markdown を入力してください。");
    const toolbar = container.querySelector<HTMLElement>('[role="toolbar"]');
    if (!toolbar) throw new Error("Markdown toolbar not found");
    await click(button("太字", toolbar));
    expect(editorContent()).toBe("**太字**");

    const editor = container.querySelector<HTMLElement>(".cm-content");
    if (!editor) throw new Error("CodeMirror editor not found");
    await shortcut(editor, "z");
    expect(container.querySelector(".cm-placeholder")?.textContent).toBe("ここに Markdown を入力してください。");

    await click(button("編集"));
    await click(button("書式", container.querySelector('.menu-root[data-open="true"]')!));
    const formatMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!formatMenu) throw new Error("Format menu not found");
    await click(button("太字", formatMenu));
    expect(editorContent()).toBe("**太字**");
  });

  it("preserves same-document editor history, selection, caret, and scroll across Preview", async () => {
    dialogMocks.open.mockResolvedValueOnce("C:\\notes\\roundtrip.md");
    tauriMocks.readTextFile.mockResolvedValueOnce({
      path: "C:\\notes\\roundtrip.md",
      content: "alpha",
    });
    await shortcut(window, "o");
    await shortcut(window, "b");
    const afterBold = editorContent();
    expect(afterBold).toBe("**bold text**alpha");

    const editor = container.querySelector<HTMLElement>(".cm-content");
    const scrollElement = container.querySelector<HTMLElement>(".cm-scroller");
    if (!editor || !scrollElement) throw new Error("CodeMirror editor not found");
    scrollElement.scrollTop = 37;

    const viewModeSwitcher = container.querySelector(".view-mode-switcher");
    if (!viewModeSwitcher) throw new Error("View mode switcher not found");
    await click(button("Preview", viewModeSwitcher));
    await shortcut(editor, "z");
    expect(editorContent()).toBe(afterBold);
    await click(button("Edit", viewModeSwitcher));

    expect(container.querySelector(".cm-content")).toBe(editor);
    expect(container.querySelector(".cm-scroller")).toBe(scrollElement);
    expect(scrollElement.scrollTop).toBe(37);

    await shortcut(window, "i");
    expect(editorContent()).toBe("***bold text***alpha");
    await shortcut(editor, "z");
    expect(editorContent()).toBe(afterBold);
    await shortcut(editor, "z");
    expect(editorContent()).toBe("alpha");
  });

  it("restores Help focus to the visible top-level Help button instead of its hidden menu item", async () => {
    const { invoker, menuItem } = await openHelpFromMenu();
    const close = button("Close How to use Koharu");
    expect(document.activeElement).toBe(close);

    await shortcut(close, "Escape", { ctrlKey: false });

    expect(container.querySelector('#help-dialog-title')).toBeNull();
    expect(invoker.closest('.menu-root')?.getAttribute('data-open')).toBe("false");
    expect(document.activeElement).toBe(invoker);
    expect(document.activeElement).not.toBe(menuItem);
  });

  it("does not open Help while an unsaved-decision dialog owns the modal layer", async () => {
    await shortcut(window, "b");
    await shortcut(window, "w");
    const cancel = button("Cancel");
    expect(document.activeElement).toBe(cancel);

    const helpInvoker = button("Help");
    expect(helpInvoker.disabled).toBe(true);
    await click(helpInvoker);
    await click(button("How to use Koharu"));

    expect(container.querySelector('#help-dialog-title')).toBeNull();
    expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(document.activeElement).toBe(cancel);
  });

  it("closes Help before a new unsaved-decision dialog takes focus", async () => {
    await shortcut(window, "b");
    await openHelpFromMenu();
    await click(button("File"));
    const fileMenu = container.querySelector<HTMLElement>('.menu-root[data-open="true"] .menu-popover');
    if (!fileMenu) throw new Error("File menu not found");
    const openItem = Array.from(fileMenu.querySelectorAll<HTMLButtonElement>('button[role="menuitem"]'))
      .find((candidate) => candidate.textContent?.startsWith("Close tab"));
    if (!openItem) throw new Error("Open menu item not found");

    await click(openItem);
    await act(async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 0));
    });

    expect(container.querySelector('#help-dialog-title')).toBeNull();
    expect(container.querySelectorAll('[role="dialog"]')).toHaveLength(1);
    expect(document.activeElement).toBe(button("Cancel"));
  });

  it("keeps undo, redo, selection and view mode independent across tabs", async () => {
    await shortcut(window, "b");
    const first = editorContent();
    expect(first).toContain("**");
    await click(button("Split", container.querySelector(".view-mode-switcher")!));
    await shortcut(window, "t");
    expect(editorContent()).toBe("");
    await shortcut(window, "i");
    const other = editorContent();
    await shortcut(window, "Tab", { shiftKey: true });
    expect(editorContent()).toBe(first);
    expect(container.querySelector(".view-mode-switcher")?.getAttribute("data-mode")).toBe("split");
    await shortcut(container.querySelector(".cm-content")!, "z");
    expect(editorContent()).toBe("");
    await shortcut(window, "2");
    expect(editorContent()).toBe(other);
    await shortcut(window, "1");
    await shortcut(container.querySelector(".cm-content")!, "y");
    expect(editorContent()).toBe(first);
  });

  it("opens ten files, reuses duplicates and returns to one tab without a strip", async () => {
    const files = Array.from({ length: 10 }, (_, i) => "C:\\a\\" + i + ".md");
    dialogMocks.open.mockResolvedValueOnce([...files, "c:/A/1.md"]);
    tauriMocks.readTextFile.mockImplementation(async (path: string) => ({ path, content: path }));
    await shortcut(window, "o");
    expect(container.querySelectorAll(".doc-tab")).toHaveLength(10);
    expect(editorContent()).toBe(files[1]);
    expect(container.querySelectorAll(".cm-editor")).toHaveLength(1);
    for (let i = 0; i < 9; i++) await shortcut(window, "w");
    expect(container.querySelector(".tab-rail")).toBeNull();
    expect(editorContent()).toBe(files[0]);
  });

  it("retains both drafts if exit is canceled on the second decision", async () => {
    await shortcut(window, "b");
    const first = editorContent();
    await shortcut(window, "n");
    await shortcut(window, "i");
    const second = editorContent();
    await click(button("File"));
    await click(button("Exit"));
    await click(button("Don't Save"));
    await click(button("Cancel"));
    expect(tauriMocks.deleteRecoveryDraft).not.toHaveBeenCalled();
    expect(editorContent()).toBe(first);
    await shortcut(window, "2");
    expect(editorContent()).toBe(second);
  });
});
