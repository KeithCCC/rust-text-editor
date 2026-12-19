async (page) => {
  const results=[];
  for(const mode of ['編集','分割']) for(const width of [650,1200]) for(const font of [14,24,28]) for(const lineHeight of [1,1.55,2.4]) {
    await page.setViewportSize({width,height:800});
    await page.getByRole('group',{name:'View mode',exact:true}).getByRole('button',{name:mode,exact:true}).click();
    const doc=['上の本文です。'.repeat(20),'','## '+ 'プロジェクトの立て付けで要検証のポイント'.repeat(4),'',...Array.from({length:5},(_,i)=>`下の本文${i+1} `+'これは長い段落で、画面幅によって複数の表示行に折り返されます。'.repeat(8))].join('\n');
    await page.getByRole('textbox').click();await page.keyboard.press('Control+a');await page.keyboard.insertText(doc);
    await page.evaluate(async ({font,lineHeight})=>{
      const shell=document.querySelector('.app-shell');shell.style.setProperty('--editor-font-size',font+'px');shell.style.setProperty('--editor-line-height',lineHeight);
      window.cursorProbeView=(await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));
    },{font,lineHeight});
    await page.waitForTimeout(100);
    await page.evaluate(()=>{const v=window.cursorProbeView;v.dispatch({selection:{anchor:v.state.doc.line(v.state.doc.lines).from},scrollIntoView:true});v.focus();});
    await page.waitForTimeout(100);
    const read=()=>page.evaluate(()=>{const v=window.cursorProbeView,s=v.state.selection.main,l=v.state.doc.lineAt(s.head);return {line:l.number,column:s.head-l.from,assoc:s.assoc};});
    const up=[await read()];
    for(let i=0;i<180;i++){await page.keyboard.press('ArrowUp');up.push(await read());if(up.at(-1).line===1&&up.at(-1).column===0)break;}
    const down=[await read()];
    for(let i=0;i<180;i++){await page.keyboard.press('ArrowDown');down.push(await read());if(down.at(-1).line===9)break;}
    const jumps=seq=>seq.slice(1).flatMap((p,i)=>Math.abs(p.line-seq[i].line)>1?[{from:seq[i],to:p}]:[]);
    results.push({mode,width,font,lineHeight,up,down,upJumps:jumps(up),downJumps:jumps(down)});
  }
  await page.evaluate(results=>window.cursorHeadingExpandedResults=results,results);
  return results.map(({up,down,...rest})=>({...rest,upSteps:up.length-1,downSteps:down.length-1,firstLine:up.at(-1).line}));
}
