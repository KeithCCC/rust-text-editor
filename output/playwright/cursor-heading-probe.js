async (page) => {
  await page.setViewportSize({width:1100,height:800});
  await page.evaluate(async () => {
    window.cursorProbeView = (await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));
  });
  const results=[];
  const record=()=>page.evaluate(()=>{
    const view=window.cursorProbeView, sel=view.state.selection.main, line=view.state.doc.lineAt(sel.head), rect=view.coordsAtPos(sel.head);
    return {line:line.number,column:sel.head-line.from,y:rect?.top,assoc:sel.assoc};
  });
  const cases=[];
  for(const level of [0,1,2,3,4,5,6]) for(const blanks of [false,true]) cases.push({level,blanks,wrapped:false,font:14});
  cases.push({level:2,blanks:true,wrapped:true,font:14},{level:2,blanks:true,wrapped:true,font:24},{level:2,blanks:true,wrapped:false,font:10});
  for(const test of cases){
    const lines=['上の本文1','上の本文2',...(test.blanks?['']:[]),(test.level?'#'.repeat(test.level)+' ':'')+'プロジェクトの立て付けで要検証のポイント',...(test.blanks?['']:[]),...Array.from({length:5},(_,i)=>`下の本文${i+1} `+(test.wrapped?'これは折り返しを含む長い日本語の段落です。'.repeat(12):'短い本文です。'))];
    await page.getByRole('textbox').click();
    await page.keyboard.press('Control+a');
    await page.keyboard.insertText(lines.join('\n'));
    await page.evaluate(({font})=>document.querySelector('.app-shell').style.setProperty('--editor-font-size',font+'px'),test);
    await page.waitForTimeout(150);
    await page.evaluate(()=>{const v=window.cursorProbeView;v.dispatch({selection:{anchor:v.state.doc.line(v.state.doc.lines).from},scrollIntoView:true});v.focus();});
    await page.waitForTimeout(100);
    const up=[await record()];
    for(let n=0;n<lines.length+30;n++){await page.keyboard.press('ArrowUp');up.push(await record());if(up.at(-1).line===1&&up.at(-1).column===0)break;}
    const down=[await record()];
    for(let n=0;n<lines.length+30;n++){await page.keyboard.press('ArrowDown');down.push(await record());if(down.at(-1).line===lines.length)break;}
    const jumps=seq=>seq.slice(1).flatMap((p,i)=>Math.abs(p.line-seq[i].line)>1?[{from:seq[i],to:p}]:[]);
    results.push({test,headingLine:lines.findIndex(l=>l.includes('プロジェクト'))+1,up,down,upJumps:jumps(up),downJumps:jumps(down)});
  }
  await page.evaluate(results=>window.cursorHeadingResults=results,results);
  await page.screenshot({path:'output/playwright/cursor-heading-reproduction.png'});
  return results;
}
