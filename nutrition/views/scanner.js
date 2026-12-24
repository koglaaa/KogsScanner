// Scan: camera on top, then one field for a number or a name, then what was used last.
(function(){'use strict';
const {h,icon,Views,go}=App;
let cam=null,els=null,ctx=null;

function build(){
  const box=h('section',{class:'stage','aria-label':'Camera'}),msg=h('p',{role:'alert',class:'warn err',hidden:true});
  ctx=App.scanFor?{...App.scanFor}:{};App.scanFor=null;
  const back=ctx.back;
  Object.assign(ctx,{after:()=>{if(els){els.find.input.value='';els.find.show()}if(back)go(back)}});
  if(ctx.recipe){const add=ctx.recipe;ctx.recipe=(...a)=>{go(back);add(...a)}}
  cam=Scanner.mount(box,{
    busy:()=>App.sheets>0,
    onCode:code=>Food.openCode(code,ctx),
    onMessage:t=>{msg.hidden=!t;msg.replaceChildren(...(t?[icon('alert'),h('div',null,t)]:[]))}});
  const find=Food.finder({ctx,placeholder:'Barcode number or name',pick:f=>Food.openFood(f,ctx),start:()=>{
    const l=Food.recent(8);
    return l.length?h('div',{class:'rows'},l.map(f=>P.row({title:f.name,sub:P.foodSub(f),onclick:()=>Food.openFood(f,ctx),key:'f-'+f.id})))
      :h('p',{class:'soft'},'Scanned products are listed here, so the next time takes one tap.')}});
  const label=ctx.label&&P.panel(null,P.row({title:ctx.label,after:P.txt('Cancel',()=>go(back))}));
  els={find,root:h('div',{class:'cols c2'},h('div',{class:'stack'},label,box,msg),
    h('section',{class:'panel'},h('div',{class:'phead'},h('h2',null,'Or search by number or name')),h('div',{class:'pbody stack finder'},find.form,find.out)))};
}
Views.scan={
  render(){build();return{title:'Scan',body:els.root}},
  enter(){cam.start(true)},
  update(){if(!els.find.input.value)els.find.show()},
  leave(){cam?.destroy();cam=null}
};
})();
