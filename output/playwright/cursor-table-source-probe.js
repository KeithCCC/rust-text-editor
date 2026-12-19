async (page) => {
 const check=async(label)=>{
  await page.evaluate(()=>{const v=window.exactView;v.dispatch({selection:{anchor:v.state.doc.line(161).from},scrollIntoView:true});v.focus();});await page.waitForTimeout(150);
  const read=()=>page.evaluate(()=>window.exactView.state.doc.lineAt(window.exactView.state.selection.main.head).number);
  const up=[await read()];for(let i=0;i<3;i++){await page.keyboard.press('ArrowUp');await page.waitForTimeout(70);up.push(await read());}
  if(up.join(',')!=='161,160,159,158')throw new Error(label+': '+up.join(','));
  const down=[await read()];for(let i=0;i<3;i++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(70);down.push(await read());}
  if(down.join(',')!=='158,159,160,161')throw new Error(label+': '+down.join(','));
  return{label,up,down};
 };
 const sourceAction=page.getByRole('menuitem',{name:'ソースを編集',exact:true});
 if(!await sourceAction.isVisible())await page.locator('.koharu-table-cell-menu').first().click();
 await sourceAction.focus();await page.keyboard.press('Enter');
 const source=await check('table source');
 await page.getByRole('button',{name:'表に戻す',exact:true}).focus();await page.keyboard.press('Enter');
 const rendered=await check('table rendered again');
 await page.screenshot({path:'output/playwright/cursor-table-fixed.png'});
 return{source,rendered};
}
