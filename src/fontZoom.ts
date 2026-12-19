export function zoomFontSize(size: number, delta: number, max: number) {
  return Math.max(10, Math.min(max, size + (delta < 0 ? 1 : delta > 0 ? -1 : 0)));
}

export function bindFontZoom(root: HTMLElement, zoom: (pane: "editor" | "preview", delta: number) => void) {
  const listener = (event: WheelEvent) => {
    if (!event.ctrlKey || event.deltaY === 0 || !(event.target instanceof Element)) return;
    const pane = event.target.closest(".cm-scroller, .preview-body");
    if (!pane || !root.contains(pane)) return;
    event.preventDefault();
    event.stopPropagation();
    zoom(pane.classList.contains("preview-body") ? "preview" : "editor", event.deltaY);
  };
  root.addEventListener("wheel", listener, { passive: false, capture: true });
  return () => root.removeEventListener("wheel", listener, true);
}
