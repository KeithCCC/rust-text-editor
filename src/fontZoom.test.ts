// @vitest-environment jsdom
import { expect, it, vi } from "vitest";
import { bindFontZoom, zoomFontSize } from "./fontZoom";

it("changes font sizes by one and respects the appearance limits", () => {
  expect(zoomFontSize(14, -120, 28)).toBe(15);
  expect(zoomFontSize(14, 120, 28)).toBe(13);
  expect(zoomFontSize(10, 120, 28)).toBe(10);
  expect(zoomFontSize(28, -120, 28)).toBe(28);
});
it("intercepts Ctrl wheel only over the relevant document pane and cleans up", () => {
  const root = document.createElement("div");
  root.innerHTML = '<div class="markdown-editor"><div class="cm-scroller"></div></div><div class="preview-body"></div><button>Menu</button>';
  const zoom = vi.fn();
  const cleanup = bindFontZoom(root, zoom);
  const wheel = (target: Element, ctrlKey: boolean) => {
    const event = new WheelEvent("wheel", { bubbles: true, cancelable: true, ctrlKey, deltaY: -120 });
    target.dispatchEvent(event);
    return event;
  };
  expect(wheel(root.querySelector(".cm-scroller")!, false).defaultPrevented).toBe(false);
  expect(wheel(root.querySelector(".cm-scroller")!, true).defaultPrevented).toBe(true);
  expect(zoom).toHaveBeenLastCalledWith("editor", -120);
  wheel(root.querySelector(".preview-body")!, true);
  expect(zoom).toHaveBeenLastCalledWith("preview", -120);
  expect(wheel(root.querySelector("button")!, true).defaultPrevented).toBe(false);
  cleanup();
  zoom.mockClear();
  wheel(root.querySelector(".preview-body")!, true);
  expect(zoom).not.toHaveBeenCalled();
});
