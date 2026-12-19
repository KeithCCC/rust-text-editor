async (page) => {
 const results=[];
 for(const width of [650,1200]) for(const font of [14,28]) {
  await page.setViewportSize({width,height:800});
  await page.getByRole('group',{name:'View mode',exact:true}).getByRole('button',{name:'編集',exact:true}).click();
  const text=['上の本文です。'.repeat(20),'','## '+'プロジェクトの立て付けで要検証のポイント'.repeat(4),'',...Array.from({length:5},(_,i)=>`下の本文${i+1} `+'これは長い段落で、画面幅によって複数の表示行に折り返されます。'.repeat(8))].join('\n');
  await page.getByRole('textbox').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(text);
  await page.evaluate(async font=>{document.querySelector('.app-shell').style.setProperty('--editor-font-size',font+'px');window.cursorProbeView=(await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));},font);
  await page.waitForTimeout(150);
  const read=()=>page.evaluate(()=>{
   const v=window.cursorProbeView,s=v.state.selection.main,l=v.state.doc.lineAt(s.head),c=v.coordsAtPos(s.head,s.assoc);
   const rows=[];
   for(let pos=l.from;pos<=l.to;pos++){const rect=v.coordsAtPos(pos,1);if(rect&&!rows.some(y=>Math.abs(y-rect.top)<1))rows.push(rect.top);}
   rows.sort((a,b)=>a-b);
   return {line:l.number,column:s.head-l.from,row:rows.findIndex(y=>Math.abs(y-c?.top)<1),rows:rows.length,y:c?.top-v.documentTop};
  });
  await page.evaluate(()=>{const v=window.cursorProbeView;v.dispatch({selection:{anchor:v.state.doc.line(9).from},scrollIntoView:true});v.focus();});await page.waitForTimeout(120);
  const up=[await read()];
  for(let i=0;i<100;i++){await page.keyboard.press('ArrowUp');await page.waitForTimeout(30);up.push(await read());if(up.at(-1).line===1&&up.at(-1).column===0)break;}
  const down=[await read()];
  for(let i=0;i<100;i++){await page.keyboard.press('ArrowDown');await page.waitForTimeout(30);down.push(await read());if(down.at(-1).line===9)break;}
  const skips=seq=>seq.slice(1).flatMap((p,i)=>p.line===seq[i].line&&Math.abs(p.row-seq[i].row)>1?[{from:seq[i],to:p}]:[]);
  results.push({width,font,headingUp:up.filter(p=>p.line===3),headingDown:down.filter(p=>p.line===3),upSkips:skips(up),downSkips:skips(down),up,down});
 }
 await page.evaluate(results=>window.cursorHeadingVisualResults=results,results);
 return results;
}
