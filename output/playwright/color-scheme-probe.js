async (page) => {
  await page.getByRole('textbox', { name: '背景', exact: true }).fill('#fff0dc');
  await page.getByRole('textbox', { name: 'リンク', exact: true }).fill('#127856');
  await page.screenshot({ path: 'output/playwright/color-scheme-settings.png' });
  await page.getByRole('dialog').getByRole('button', { name: '閉じる', exact: true }).click();
  await page.getByRole('textbox').fill('# Palette\n\n[Link](https://example.com) and `code`\n\n> Quote');
  await page.getByRole('button', { name: '分割', exact: true }).click();
  const colors = await page.evaluate(() => ({
    editor: getComputedStyle(document.querySelector('.cm-editor')).backgroundColor,
    preview: getComputedStyle(document.querySelector('.preview-body')).backgroundColor,
  }));
  if (colors.editor !== colors.preview || colors.editor !== 'rgb(255, 240, 220)') throw new Error(JSON.stringify(colors));
  await page.locator('.cm-scroller').hover();
  await page.keyboard.down('Control'); await page.mouse.wheel(0, -120); await page.keyboard.up('Control');
  await page.waitForFunction(() => localStorage.getItem('koharu-editor-font-size') === '15');
  await page.locator('.preview-body').hover();
  await page.keyboard.down('Control'); await page.mouse.wheel(0, 120); await page.keyboard.up('Control');
  await page.waitForFunction(() => localStorage.getItem('koharu-preview-font-size') === '15');
  console.log(JSON.stringify({ colors, zoom: 'editor=15 preview=15' }));
  await page.screenshot({ path: 'output/playwright/color-scheme-split.png' });
}
