async (page) => {
  await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
  await page.getByRole('radio', { name: 'ダークテーマ', exact: true }).dispatchEvent('click');
  await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
  await page.getByRole('menuitem', { name: '外観...', exact: true }).dispatchEvent('click');
  const chooserPromise = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'CSSを読み込む...', exact: true }).click();
  await (await chooserPromise).setFiles('C:/Development/projects/rust-text-editor/docs/examples/color-scheme.css');
  await page.getByText('カラースキームを読み込みました', { exact: true }).waitFor();
  await page.getByRole('combobox', { name: '編集する配色' }).selectOption('dark');
  await page.getByRole('textbox', { name: 'リンク', exact: true }).fill('#ff8899');
  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'JSONを保存...', exact: true }).click();
  const download = await downloadPromise;
  await download.saveAs('C:/Development/projects/rust-text-editor/output/playwright/color-scheme-roundtrip.json');
  await page.getByRole('button', { name: 'Default', exact: true }).click();
  const jsonChooser = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: 'JSONを読み込む...', exact: true }).click();
  await (await jsonChooser).setFiles('C:/Development/projects/rust-text-editor/output/playwright/color-scheme-roundtrip.json');
  await page.getByText('カラースキームを読み込みました', { exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: '閉じる', exact: true }).click();
  const colors = await page.evaluate(() => ({
    editor: getComputedStyle([...document.querySelectorAll('.cm-line span')].find(span => span.textContent.includes('Link'))).color,
    preview: getComputedStyle(document.querySelector('.preview-body a')).color,
  }));
  if (colors.editor !== 'rgb(255, 136, 153)' || colors.editor !== colors.preview) throw new Error(JSON.stringify(colors));
  await page.screenshot({ path: 'output/playwright/color-scheme-dark.png' });
  await page.reload();
  await page.waitForFunction(() => document.querySelector('.app-shell').style.getPropertyValue('--preview-link') === '#ff8899');
  await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
  await page.getByRole('menuitem', { name: '外観...', exact: true }).dispatchEvent('click');
  await page.setViewportSize({ width: 600, height: 720 });
  const dimensions = await page.getByRole('dialog').evaluate(dialog => ({ width: dialog.getBoundingClientRect().width, scroll: dialog.scrollWidth }));
  if (dimensions.scroll > dimensions.width + 1) throw new Error(JSON.stringify(dimensions));
  await page.getByRole('button', { name: 'Default', exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({ path: 'output/playwright/color-scheme-narrow.png' });
}
