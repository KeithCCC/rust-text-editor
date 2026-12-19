async (page) => page.evaluate(() => {
 const v=window.exactView;
 return {widgets:Array.from(v.contentDOM.querySelectorAll('.koharu-table-wrap')).map(el=>{const s=getComputedStyle(el);return{height:el.getBoundingClientRect().height,marginTop:s.marginTop,marginBottom:s.marginBottom}}),
 lines:Array.from({length:11},(_,i)=>151+i).map(n=>{const l=v.state.doc.line(n),c=v.coordsAtPos(l.from,1),b=v.lineBlockAt(l.from),p=c?v.posAtCoords({x:c.left+1,y:(c.top+c.bottom)/2}):null;return{line:n,text:l.text.slice(0,30),coords:c,layoutTop:b.top+v.documentTop,layoutBottom:b.bottom+v.documentTop,predictedLine:p===null?null:v.state.doc.lineAt(p).number};})};
})
