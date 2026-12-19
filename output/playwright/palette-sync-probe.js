async (page) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
  await page.getByRole('menuitem', { name: '外観...', exact: true }).dispatchEvent('click');
  const selector = page.getByRole('combobox', { name: '編集する配色' });
  if (await selector.inputValue() !== 'dark') throw new Error('System dark opened the wrong palette');
  await page.getByRole('textbox', { name: '見出し2（H2）', exact: true }).fill('#e74b4b');
  await page.getByRole('dialog').getByRole('button', { name: '閉じる', exact: true }).click();
  await page.getByRole('textbox').click();
  await page.keyboard.press('Control+a');
  await page.keyboard.insertText('## 色の反映テスト');
  await page.getByRole('button', { name: '分割', exact: true }).click();
  await page.waitForFunction(() => document.querySelector('.preview-body h2')?.textContent === '色の反映テスト');
  await page.getByRole('button', { name: '表示', exact: true }).dispatchEvent('click');
  await page.getByRole('menuitem', { name: '外観...', exact: true }).dispatchEvent('click');
  const check = async (expected) => {
    const colors = await page.evaluate(() => [
      getComputedStyle(document.querySelector('.hotaru-source-h2 span')).color,
      getComputedStyle(document.querySelector('.preview-body h2')).color,
    ]);
    if (colors.some(color => color !== expected)) throw new Error(JSON.stringify(colors));
  };
  await check('rgb(231, 75, 75)');
  await page.screenshot({ path: 'output/playwright/palette-sync-dark.png' });
  await selector.selectOption('light');
  if (await page.locator('.app-shell').getAttribute('data-theme') !== 'light') throw new Error('Palette selector did not switch display');
  await page.getByRole('textbox', { name: '見出し2（H2）', exact: true }).fill('#3366cc');
  await check('rgb(51, 102, 204)');
  await selector.selectOption('dark');
  await check('rgb(231, 75, 75)');
}
