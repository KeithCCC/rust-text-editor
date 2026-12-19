// @vitest-environment jsdom

import { afterEach, describe, expect, it } from "vitest";
// @ts-expect-error The frontend tsconfig intentionally excludes Node builtin types.
import { readFileSync } from "node:fs";

const applicationStyles = readFileSync("src/styles.css", "utf8");

describe("preview mode layout", () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.head.querySelectorAll("style").forEach((style) => style.remove());
  });

  it("keeps the menu outside the scrolling preview in narrow windows", () => {
    const style = document.createElement("style");
    // jsdom doesn't evaluate viewport widths, so activate the narrow layout explicitly.
    style.textContent = applicationStyles.replace("@media (max-width: 820px)", "@media all");
    document.head.append(style);
    document.body.innerHTML = `
      <main class="app-shell">
        <header class="app-header"></header>
        <section class="app-body">
          <section class="workspace">
            <article class="preview-pane has-preview-status">
              <div class="preview-body"></div>
            </article>
          </section>
        </section>
      </main>`;

    const styles = (selector: string) => getComputedStyle(document.querySelector(selector)!);
    expect(styles("body").overflow).toBe("hidden");
    expect(styles(".app-shell").height).toBe("100%");
    expect(styles(".app-body").overflowY).toBe("auto");
    expect(styles(".workspace").minHeight).toBe("0px");
    expect(styles(".preview-pane").minHeight).toBe("0px");
    expect(styles(".preview-body").overflow).toBe("auto");
  });

  it("removes the aria-hidden editor pane from layout", () => {
    const style = document.createElement("style");
    style.textContent = applicationStyles;
    const editorPane = document.createElement("article");
    editorPane.className = "editor-pane";
    editorPane.setAttribute("aria-hidden", "true");
    document.head.append(style);
    document.body.append(editorPane);

    expect(getComputedStyle(editorPane).display).toBe("none");
  });

  it("keeps Split editor and preview headers at the same compact height", () => {
    const style = document.createElement("style");
    style.textContent = applicationStyles;
    const workspace = document.createElement("section");
    workspace.className = "workspace is-split";
    const editorPane = document.createElement("article");
    editorPane.className = "editor-pane";
    const editorHeader = document.createElement("header");
    editorHeader.className = "pane-header";
    const editorTitle = document.createElement("div");
    editorTitle.className = "pane-title";
    editorTitle.textContent = "Editor";
    const toolbarToggle = document.createElement("button");
    toolbarToggle.className = "formatting-toolbar-toggle is-compact";
    toolbarToggle.textContent = "-";
    const toolbarToggleLabel = document.createElement("span");
    toolbarToggleLabel.className = "formatting-toolbar-toggle-label";
    toolbarToggleLabel.textContent = "Hide formatting toolbar";
    toolbarToggle.append(toolbarToggleLabel);
    editorHeader.append(editorTitle, toolbarToggle);
    const previewPane = document.createElement("article");
    previewPane.className = "preview-pane";
    const previewHeader = document.createElement("header");
    previewHeader.className = "pane-header";
    previewHeader.innerHTML = "<span>Preview</span><small>Markdown preview</small>";
    const searchHeader = document.createElement("header");
    searchHeader.className = "pane-header has-note-search";
    searchHeader.innerHTML = '<div class="note-search"><label>Find</label><input type="search" /></div>';
    editorPane.append(editorHeader, searchHeader);
    previewPane.append(previewHeader);
    workspace.append(editorPane, previewPane);
    document.head.append(style);
    document.body.append(workspace);

    expect(getComputedStyle(editorHeader).height).toBe("24px");
    expect(getComputedStyle(previewHeader).height).toBe("24px");
    expect(getComputedStyle(searchHeader).height).not.toBe("24px");
  });

  it("places the Preview-only status and body in separate grid rows below the compact header", () => {
    const style = document.createElement("style");
    style.textContent = applicationStyles;
    const previewPane = document.createElement("article");
    previewPane.className = "preview-pane has-preview-status";
    const previewHeader = document.createElement("header");
    previewHeader.className = "pane-header";
    const previewStatus = document.createElement("p");
    previewStatus.className = "preview-formatting-status";
    const previewBody = document.createElement("div");
    previewBody.className = "preview-body";
    previewPane.append(previewHeader, previewStatus, previewBody);
    document.head.append(style);
    document.body.append(previewPane);

    expect(getComputedStyle(previewPane).gridTemplateRows).toBe("24px auto minmax(0, 1fr)");
    expect(getComputedStyle(previewHeader).height).toBe("24px");
    expect(getComputedStyle(previewStatus).gridRow).toBe("2");
    expect(getComputedStyle(previewBody).gridRow).toBe("3");
  });
});
