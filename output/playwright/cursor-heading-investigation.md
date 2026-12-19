# Heading cursor investigation — 2026-10-06

Scope: reproduce the reported ArrowUp jumps near Markdown headings. No application code was changed.

Environment: current Koharu frontend served by Vite in Chromium through Playwright CLI. This is not a verification of the running Windows WebView2 desktop instance or the user's original document.

Checks:

- 17 basic cases: plain text control and H1–H6, with and without surrounding blank lines; H2 with wrapped paragraphs and font sizes 10, 14 and 24px. Start at the beginning of the fifth paragraph below the heading; press ArrowUp to the beginning, then ArrowDown. No logical document lines were skipped.
- 36 additional configurations: source and split modes, viewport widths 650 and 1200px, font sizes 14, 24 and 28px, long wrapped H2 and paragraphs. No logical document lines were skipped. Requested shell line-height variations were included; these do not establish the effective CodeMirror scroller line height changed.
- Four visual-row checks: source mode, widths 650/1200px and sizes 14/28px, with 30ms between each key press. Record the CodeMirror position, document line, and visual row using actual position rectangles. Heading rows were visited in order in both directions, with no visual rows skipped.

The rapid expanded run showed different up/down step counts in some 28px cases, so those conditions were rechecked with per-key measurement time. The visual-row checks did not reproduce skips. The cause of the rapid-run count difference is not established.

Evidence: `cursor-heading-results.json`, `cursor-heading-expanded-results.json`, `cursor-heading-visual-results.json`, their probe scripts and CLI logs in this directory.

Next evidence needed: original Markdown around the affected heading, editor font size, and whether source or split mode is being used. No fix has been attempted.

## Follow-up with the user's exact text

The user supplied an H3, rather than H2, and its two surrounding Japanese paragraphs. `cursor-exact-probe.js` uses the exact text. Short-document checks with widths 450/650/1100 and font sizes 14/16/20/28 did not skip logical lines. The same short-document checks in Microsoft Edge, with font size persisted before reloading the editor, also passed.

**Reproduced with a rendered Markdown table before the supplied text.** In `cursor-exact-stable-scroll-results.json`, source mode at 16px moved from document line 161 (the start of the paragraph after H3) directly to line 157 (the preceding paragraph) on one ArrowUp. It skipped blank line 160, heading line 159 and blank line 158. Source at 20px and split at 16/20px also reproduce. With the same 150-line prefix but no table, the line sequence is 155 → 154 → 153 → 152 → 151, as expected. These checks reload with the intended font size, center the cursor in the viewport, click the actual visible cursor position, and use real ArrowUp key presses with 100ms between presses.

The earlier mid-scroll log includes invalid clicks outside the viewport in four cases and is not proof for those cases. The stable-scroll run corrects this with measured cursor centering and a visible-position guard. The earlier dynamic-font scroll fluctuation is also not the main reproduction evidence.

No application code changed. The table rendering and coordinate-based cursor navigation need investigation next; a root cause has not been confirmed.

Microsoft Edge reproduced the same four table cases and passed all four no-table controls (`cursor-exact-edge-scroll-results.json`). The capture probe records one ArrowUp and saves `cursor-exact-before.png`, `cursor-exact-after.png`, and `cursor-heading-reproduction.md` containing the full reproducing document.

## Fix verified

The table block widget had 12px top and 16px bottom margins. CodeMirror excludes these margins from its block height measurement. The layout probe shows a 28px offset after the widget and incorrect coordinate-to-line round trips. The installed CodeMirror declaration explicitly requires block decorations without vertical margins.

Changed rendered table spacing to padding, and source-controls spacing to padding as well. The browser regression fails in all four table configurations before the change and passes all eight table/control configurations after it. ArrowDown is also checked. Source-table mode and switching back to rendered mode pass in both directions. Full existing test suite: 54 files, 408 tests; frontend production build passed. Desktop executable has not been rebuilt because two Koharu processes are running.

The auxiliary source-menu mouse check encountered the formatting-hint overlay intercepting a menu click; keyboard focus and Enter were used to activate the source and rendered actions. That separate overlay behavior was not changed in this cursor fix.
