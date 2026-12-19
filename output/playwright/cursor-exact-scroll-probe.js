async (page) => {
 const text='この反論は、Web化に価値がないという断定ではない。**Web化の完了と、本来の問題の解決を結びつける説明が成立していないのではないか**という指摘である。最新の状況を正確に把握できることと、実際に調整して収益を改善できることは、別の達成対象として扱う。\n\n### プロジェクトの立て付けで要検証のポイント\n\n2026年10月4日の議論から整理した要検証事項。現時点の仮説は、**性質の違う問題を分けないまま、「正確性を上げるためにWeb化する」という一つの解決策でプロジェクトが進んでいるのではないか**、というものである。\n';
 const results=[];
 await page.setViewportSize({width:1100,height:800});
 for(const mode of ['編集','分割']) for(const count of [150]) for(const table of [false,true]) for(const font of [16,20]) {
  await page.evaluate(font=>localStorage.setItem('koharu-editor-font-size',String(font)),font);
  await page.reload();await page.locator('.cm-content').waitFor();
  await page.getByRole('group',{name:'View mode',exact:true}).getByRole('button',{name:mode,exact:true}).click();
  const prefix=Array.from({length:count},(_,i)=>i%7===0?'### 前の見出し '+i:i%7===1||i%7===6?'':`前の本文${i}。`+'文書の途中でのカーソル移動を確認するための本文です。'.repeat(4)).join('\n')+'\n'+(table?'\n| 項目 | 内容 |\n| --- | --- |\n| A | 内容です |\n| B | 別の内容です |\n\n':'');
  await page.locator('.cm-content').focus();await page.keyboard.press('Control+a');await page.keyboard.insertText(prefix+text+'\n'+ '後ろの本文です。\n'.repeat(30));
  const paraLine=prefix.split('\n').length+4;
  await page.evaluate(async ({paraLine})=>{const v=(await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));window.exactView=v;v.dispatch({selection:{anchor:v.state.doc.line(paraLine).from},scrollIntoView:true});v.focus();},{paraLine});
  await page.waitForTimeout(200);
  for(let i=0;i<3;i++){await page.evaluate(()=>{const v=window.exactView,c=v.coordsAtPos(v.state.selection.main.head),r=v.scrollDOM.getBoundingClientRect();v.scrollDOM.scrollTop+=c.top-(r.top+r.bottom)/2;});await page.waitForTimeout(100);}
  const clickPos=await page.evaluate(()=>{const v=window.exactView,c=v.coordsAtPos(v.state.selection.main.head);return {x:c.left+1,y:(c.top+c.bottom)/2};});
  if(clickPos.y<150||clickPos.y>700)throw new Error('Cursor was not visible for click: '+JSON.stringify(clickPos));
  await page.mouse.click(clickPos.x,clickPos.y);
  const read=()=>page.evaluate(()=>{const v=window.exactView,s=v.state.selection.main,l=v.state.doc.lineAt(s.head),r=v.coordsAtPos(s.head,s.assoc);return {line:l.number,column:s.head-l.from,assoc:s.assoc,y:r?.top,scroll:v.scrollDOM.scrollTop,documentTop:v.documentTop,excerpt:l.text.slice(0,25)};});
  const seq=[await read()];
  for(let i=0;i<6;i++){await page.keyboard.press('ArrowUp');await page.waitForTimeout(100);seq.push(await read());}
  await page.evaluate(paraLine=>{const v=window.exactView;v.dispatch({selection:{anchor:v.state.doc.line(paraLine-3).from},scrollIntoView:true});v.focus();},paraLine);
  await page.waitForTimeout(100);
  const down=[await read()];
  for(let i=0;i<6;i++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(100);down.push(await read());if(down.at(-1).line===paraLine)break;}
  results.push({mode,count,table,font,paraLine,seq,down});
 }
 await page.evaluate(results=>window.exactScrollResults=results,results);
 const failures=results.filter(r=>r.seq.slice(1,4).some((p,i)=>p.line!==r.seq[i].line-1));
 if(failures.length)throw new Error('ArrowUp skipped lines in '+failures.length+' cases: '+JSON.stringify(failures.map(r=>({mode:r.mode,table:r.table,font:r.font,lines:r.seq.map(p=>p.line)}))));
 if(results.some(r=>r.down.slice(1).some((p,i)=>p.line-r.down[i].line>1)||!r.down.some(p=>p.line===r.paraLine)))throw new Error('ArrowDown skipped heading lines');
 return results;
}
