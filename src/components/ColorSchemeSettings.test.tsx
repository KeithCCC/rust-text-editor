// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { ColorSchemeSettings } from "./ColorSchemeSettings";
import { defaultColorScheme } from "../colorScheme";

const native = vi.hoisted(() => ({ open: vi.fn(), save: vi.fn(), read: vi.fn(), write: vi.fn() }));
vi.mock("@tauri-apps/plugin-dialog", () => ({ open: native.open, save: native.save }));
vi.mock("../tauri", () => ({ readTextFile: native.read, writeTextFile: native.write }));
vi.mock("../tauriRuntime", () => ({ isTauriRuntime: () => true }));
let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  container = document.createElement("div"); document.body.append(container);
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.resetAllMocks(); });
const click = async (label: string) => {
  const button = [...container.querySelectorAll("button")].find(button => button.textContent === label)!;
  await act(async () => button.click());
};
it("changes one heading level without changing the others", async () => {
  const scheme = defaultColorScheme();
  const change = vi.fn();
  await act(async () => root.render(<ColorSchemeSettings language="en" scheme={scheme} onChange={change} activeTheme="light" onThemeChange={() => undefined} />));
  const input = container.querySelector<HTMLInputElement>('input[aria-label="Heading 2 (H2)"]');
  expect(input).not.toBeNull();
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "#123456");
    input!.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(change.mock.calls[0][0].light.heading2).toBe("#123456");
  expect(change.mock.calls[0][0].light.heading1).toBe(scheme.light.heading1);
});
it("saves the JSON palette and loads only valid files", async () => {
  const scheme = defaultColorScheme();
  scheme.dark.background = "#123456";
  const change = vi.fn();
  await act(async () => root.render(<ColorSchemeSettings language="en" scheme={scheme} onChange={change} activeTheme="light" onThemeChange={() => undefined} />));
  native.save.mockResolvedValue("C:/colors.json");
  native.write.mockResolvedValue(undefined);
  await click("Save JSON...");
  expect(JSON.parse(native.write.mock.calls[0][1]).dark.background).toBe("#123456");
  native.open.mockResolvedValue("C:/colors.json");
  native.read.mockResolvedValue({ path: "C:/colors.json", content: JSON.stringify(scheme) });
  await click("Load JSON...");
  expect(change).toHaveBeenLastCalledWith(scheme);
  change.mockClear();
  native.read.mockResolvedValue({ path: "C:/colors.json", content: '{"version":2}' });
  await click("Load JSON...");
  expect(change).not.toHaveBeenCalled();
  expect(container.querySelector('[role="status"]')?.textContent).toContain("Invalid");
});
it("imports CSS and preserves changes on cancellation", async () => {
  const change = vi.fn();
  await act(async () => root.render(<ColorSchemeSettings language="en" scheme={null} onChange={change} activeTheme="light" onThemeChange={() => undefined} />));
  native.open.mockResolvedValue("C:/colors.css");
  native.read.mockResolvedValue({ path: "C:/colors.css", content: ':root { --preview-text: #123456; }' });
  await click("Import CSS...");
  expect(change.mock.calls[0][0].light.text).toBe("#123456");
  change.mockClear();
  native.open.mockResolvedValue(null);
  await click("Load JSON...");
  expect(change).not.toHaveBeenCalled();
});

it("offers Japanese presets and restores defaults from the same dropdown", async () => {
  const change = vi.fn();
  const scheme = defaultColorScheme();
  scheme.light.text = "#123456";
  await act(async () => root.render(<ColorSchemeSettings language="ja" scheme={scheme} onChange={change} activeTheme="light" onThemeChange={() => undefined} />));
  const select = container.querySelector<HTMLSelectElement>('select[name="color-preset"]')!;
  expect(select.labels?.[0].textContent).toContain("プリセット");
  expect(select.selectedOptions[0].textContent).toBe("カスタム");
  expect(select.textContent).toContain("桜");
  expect([...container.querySelectorAll("button")].some(button => button.textContent === "Default")).toBe(false);
  await act(async () => {
    select.value = "Default";
    select.dispatchEvent(new Event("change", { bubbles: true }));
  });
  expect(change).toHaveBeenLastCalledWith(null);
});

