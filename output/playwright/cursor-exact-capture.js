async (page) => {
 await page.getByRole('group',{name:'View mode',exact:true}).getByRole('button',{name:'編集',exact:true}).click();
 await page.evaluate(async()=>{window.exactView=(await import('/node_modules/.vite/deps/@codemirror_view.js')).EditorView.findFromDOM(document.querySelector('.cm-editor'));const v=window.exactView;v.dispatch({selection:{anchor:v.state.doc.line(161).from},scrollIntoView:true});v.focus();});
 for(let i=0;i<3;i++){await page.evaluate(()=>{const v=window.exactView,c=v.coordsAtPos(v.state.selection.main.head),r=v.scrollDOM.getBoundingClientRect();v.scrollDOM.scrollTop+=c.top-(r.top+r.bottom)/2;});await page.waitForTimeout(100);}
 const coord=await page.evaluate(()=>{const c=window.exactView.coordsAtPos(window.exactView.state.selection.main.head);return{x:c.left+1,y:(c.top+c.bottom)/2};});
 await page.mouse.click(coord.x,coord.y);
 const read=()=>page.evaluate(()=>{const v=window.exactView,s=v.state.selection.main,l=v.state.doc.lineAt(s.head);return{line:l.number,column:s.head-l.from};});
 const before=await read();await page.screenshot({path:'output/playwright/cursor-exact-before.png'});
 await page.keyboard.press('ArrowUp');await page.waitForTimeout(100);
 const after=await read();await page.screenshot({path:'output/playwright/cursor-exact-after.png'});
 return{before,after,document:await page.evaluate(()=>window.exactView.state.doc.toString())};
}
