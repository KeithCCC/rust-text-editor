async (page) => {
 const text='この反論は、Web化に価値がないという断定ではない。**Web化の完了と、本来の問題の解決を結びつける説明が成立していないのではないか**という指摘である。最新の状況を正確に把握できることと、実際に調整して収益を改善できることは、別の達成対象として扱う。\n\n### プロジェクトの立て付けで要検証のポイント\n\n2026年10月4日の議論から整理した要検証事項。現時点の仮説は、**性質の違う問題を分けないまま、「正確性を上げるためにWeb化する」という一つの解決策でプロジェクトが進んでいるのではないか**、というものである。\n';
 const results=[];
 for(const width of [450,650,1100]) for(const font of [14,16,20,28]) {
  await page.setViewportSize({width,height:800});
  await page.evaluate(font=>localStorage.setItem('koharu-editor-font-size',String(font)),font);
  await page.reload();await page.locator('.cm-content').waitFor();
  await page.getByRole('textbox').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);
  await page.evaluate(async ()=>{window.exactView=(await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));});
  await page.waitForTimeout(180);
  await page.evaluate(()=>{const v=window.exactView;v.dispatch({selection:{anchor:v.state.doc.line(5).from},scrollIntoView:true});v.focus();});await page.waitForTimeout(100);
  const read=()=>page.evaluate(()=>{const v=window.exactView,s=v.state.selection.main,l=v.state.doc.lineAt(s.head),r=v.coordsAtPos(s.head,s.assoc);return {line:l.number,column:s.head-l.from,assoc:s.assoc,y:r?.top,scroll:v.scrollDOM.scrollTop,docTop:v.documentTop,lineHeights:Array.from(v.contentDOM.children).map(el=>({text:el.textContent?.slice(0,25),height:el.getBoundingClientRect().height,y:el.getBoundingClientRect().top,font:getComputedStyle(el).fontSize,lineHeight:getComputedStyle(el).lineHeight}))};});
  const seq=[await read()];
  for(let i=0;i<8;i++){await page.keyboard.press('ArrowUp');await page.waitForTimeout(50);seq.push(await read());}
  results.push({width,font,seq});
 }
 await page.evaluate(results=>window.exactResults=results,results);
 return results;
}
