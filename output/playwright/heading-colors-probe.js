async (page) => {
  if (await page.getByRole('dialog').count() === 0) {
    await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
    await page.getByRole('menuitem', { name: '外観...', exact: true }).dispatchEvent('click');
  }
  const palettes = {
    light: ['#714a29', '#216078', '#386641', '#805089', '#9a5424', '#5e6472'],
    dark: ['#f2cf9f', '#8dc9dc', '#a8d5a2', '#d5b0df', '#e9b18f', '#b6c0d4'],
  };
  for (const theme of ['light', 'dark']) {
    await page.getByRole('combobox', { name: '編集する配色' }).selectOption(theme);
    for (let level = 1; level <= 6; level++) {
      await page.getByRole('textbox', { name: `見出し${level}（H${level}）`, exact: true }).fill(palettes[theme][level - 1]);
    }
  }
  await page.screenshot({ path: 'output/playwright/heading-colors-settings.png' });
  await page.getByRole('dialog').getByRole('button', { name: '閉じる', exact: true }).click();
  await page.getByRole('textbox').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('# 見出し1\n\n## 見出し2\n\n### 見出し3\n\n#### 見出し4\n\n##### 見出し5\n\n###### 見出し6');
  await page.getByRole('button', { name: '分割', exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll('.preview-body h6').length === 1 && document.querySelector('.preview-body h6').textContent === '見出し6');
  for (const theme of ['light', 'dark']) {
    const menu = page.getByRole('button', { name: '表示', exact: true });
    if (await menu.getAttribute('aria-expanded') !== 'true') await menu.dispatchEvent('click');
    await page.getByRole('radio', { name: theme === 'dark' ? 'ダークテーマ' : 'ライトテーマ', exact: true }).dispatchEvent('click');
    await page.keyboard.press('Escape');
    const colors = await page.evaluate(() => Array.from({ length: 6 }, (_, index) => ({
      editor: getComputedStyle(document.querySelector(`.hotaru-source-h${index + 1}`)).color,
      token: getComputedStyle(document.querySelector(`.hotaru-source-h${index + 1} span`)).color,
      preview: getComputedStyle(document.querySelector(`.preview-body h${index + 1}`)).color,
    })));
    colors.forEach((color, index) => {
      const hex = palettes[theme][index];
      const expected = `rgb(${parseInt(hex.slice(1, 3), 16)}, ${parseInt(hex.slice(3, 5), 16)}, ${parseInt(hex.slice(5, 7), 16)})`;
      if (color.editor !== expected || color.token !== expected || color.preview !== expected) throw new Error(JSON.stringify({ theme, level: index + 1, color, expected }));
    });
    await page.screenshot({ path: `output/playwright/heading-colors-${theme}.png` });
  }
}
