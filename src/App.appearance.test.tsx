// @vitest-environment jsdom

import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { defaultColorScheme } from "./colorScheme";

const dialogMocks = vi.hoisted(() => ({
  open: vi.fn(),
  save: vi.fn(),
}));

const tauriMocks = vi.hoisted(() => ({
  appendDebugLog: vi.fn(),
  deleteRecoveryDraft: vi.fn(),
  exitApp: vi.fn(),
  getDebugLogPath: vi.fn(),
  getFileProperties: vi.fn(),
  getStartupFilePath: vi.fn(),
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

async function renderApp(): Promise<void> {
  container = document.createElement("div");
  document.body.append(container);
  root = createRoot(container);
  await act(async () => {
    root.render(<App />);
    await Promise.resolve();
  });
}

async function click(target: HTMLElement): Promise<void> {
  await act(async () => {
    target.click();
    await Promise.resolve();
  });
}

function button(label: string, scope: ParentNode = container): HTMLButtonElement {
  const match = Array.from(scope.querySelectorAll<HTMLButtonElement>("button"))
    .find((candidate) => candidate.getAttribute("aria-label") === label || candidate.textContent === label);
  if (!match) throw new Error(`Button not found: ${label}`);
  return match;
}

function presetSelect() {
  return container.querySelector<HTMLSelectElement>('select[name="color-preset"]')!;
}

async function choosePreset(name: string) {
  await act(async () => {
    const select = presetSelect();
    select.value = name;
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

beforeEach(() => {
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
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  window.localStorage.clear();
  delete (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT;
  vi.clearAllMocks();
});

describe("Appearance integration", () => {
  it("applies a preset to both palettes without changing the current theme, and remembers it", async () => {
    window.localStorage.setItem("koharu-theme", "dark");
    await renderApp();
    await click(button("View"));
    await click(button("Display settings..."));
    expect(presetSelect().value).toBe("Default");
    expect(presetSelect().options.length).toBeGreaterThanOrEqual(6);
    await choosePreset("Aurora");
    const saved = JSON.parse(window.localStorage.getItem("koharu-color-scheme")!);
    const shell = container.querySelector<HTMLElement>(".app-shell")!;
    expect(saved.name).toBe("Aurora");
    expect(shell.dataset.theme).toBe("dark");
    expect(shell.style.getPropertyValue("--preview-heading-1")).toBe(saved.dark.heading1);
    expect(shell.style.getPropertyValue("--preview-bg")).toBe(saved.dark.background);
    await act(async () => root.unmount());
    container.remove();
    await renderApp();
    await click(button("View"));
    await click(container.querySelector<HTMLInputElement>('input[name="theme"][value="light"]')!);
    await click(button("View"));
    await click(button("Display settings..."));
    expect(presetSelect().value).toBe("Aurora");
    expect(container.querySelector<HTMLElement>(".app-shell")!.style.getPropertyValue("--preview-bg")).toBe(saved.light.background);
  });

  it("edits the displayed dark palette and switches display when selecting light", async () => {
    window.localStorage.setItem("koharu-theme", "dark");
    await renderApp();
    await click(button("View"));
    await click(button("Display settings..."));
    const palette = container.querySelector<HTMLSelectElement>('select[name="color-palette"]')!;
    expect(palette.value).toBe("dark");
    const heading = container.querySelector<HTMLInputElement>('input[aria-label="Heading 2 (H2)"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(heading, "#e74b4b");
      heading.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const shell = container.querySelector<HTMLElement>(".app-shell")!;
    expect(shell.style.getPropertyValue("--preview-heading-2")).toBe("#e74b4b");
    expect(presetSelect().value).toBe("Custom");
    await act(async () => {
      palette.value = "light";
      palette.dispatchEvent(new Event("change", { bubbles: true }));
    });
    expect(shell.dataset.theme).toBe("light");
    expect(shell.style.getPropertyValue("--preview-heading-2")).toBe("#202020");
    expect(JSON.parse(window.localStorage.getItem("koharu-color-scheme")!).dark.heading2).toBe("#e74b4b");
  });
  it("opens the OS dark palette while keeping system theme enabled", async () => {
    Object.defineProperty(window, "matchMedia", { configurable: true, value: (query: string) => ({ ...matchMedia(query), matches: query === "(prefers-color-scheme: dark)" }) });
    await renderApp();
    await click(button("View"));
    await click(button("Display settings..."));
    expect(container.querySelector<HTMLSelectElement>('select[name="color-palette"]')!.value).toBe("dark");
    expect(container.querySelector<HTMLElement>(".app-shell")!.dataset.theme).toBe("system");
  });
  it("zooms editor and preview independently and persists the sizes", async () => {
    await renderApp();
    const wheel = async (selector: string, deltaY: number) => {
      await act(async () => container.querySelector(selector)!.dispatchEvent(new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey: true, deltaY })));
    };
    await wheel(".cm-scroller", -120);
    const shell = container.querySelector<HTMLElement>(".app-shell")!;
    expect(shell.style.getPropertyValue("--editor-font-size")).toBe("15px");
    expect(window.localStorage.getItem("koharu-editor-font-size")).toBe("15");
    await click(button("Split"));
    await wheel(".preview-body", 120);
    expect(shell.style.getPropertyValue("--preview-font-size")).toBe("15px");
    expect(window.localStorage.getItem("koharu-preview-font-size")).toBe("15");
    await click(button("Preview"));
    await wheel(".preview-body", -120);
    expect(shell.style.getPropertyValue("--preview-font-size")).toBe("16px");
    expect(shell.style.getPropertyValue("--editor-font-size")).toBe("15px");
  });
  it("restores a saved palette, switches light/dark and resets to system defaults", async () => {
    const scheme = defaultColorScheme();
    scheme.light.background = "#fff0dc";
    scheme.dark.background = "#123456";
    window.localStorage.setItem("koharu-color-scheme", JSON.stringify(scheme));
    await renderApp();
    const shell = container.querySelector<HTMLElement>(".app-shell")!;
    expect(shell.style.getPropertyValue("--preview-bg")).toBe("#fff0dc");
    await click(button("View"));
    await click(container.querySelector<HTMLInputElement>('input[name="theme"][value="dark"]')!);
    expect(shell.style.getPropertyValue("--preview-bg")).toBe("#123456");
    await click(button("View"));
    await click(button("Display settings..."));
    expect(presetSelect().value).toBe("Custom");
    await choosePreset("Sakura");
    await choosePreset("Default");
    expect(shell.style.getPropertyValue("--preview-bg")).toBe("");
    expect(window.localStorage.getItem("koharu-color-scheme")).toBe("");
    await choosePreset("Custom");
    expect(shell.style.getPropertyValue("--preview-bg")).toBe("#123456");
    expect(JSON.parse(window.localStorage.getItem("koharu-color-scheme")!)).toEqual(scheme);
  });
  it("ignores corrupted saved schemes", async () => {
    window.localStorage.setItem("koharu-color-scheme", '{"version":2}');
    await renderApp();
    expect(container.querySelector<HTMLElement>(".app-shell")!.style.getPropertyValue("--preview-bg")).toBe("");
  });
});


