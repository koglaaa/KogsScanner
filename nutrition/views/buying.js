// Shopping in a wide window: the list in columns by department, and beside it what happens with the ticked items.
(function(){'use strict';
const {h,icon,run}=App;
const {btn,txt,ib,input}=P;
const HOST=window.HOST;
let filter='all',sel=null;
const daysOf=()=>{ // name of a dish → the days it is planned for and not eaten yet, soonest first
  const m=new Map(),t=App.today();for(const x of HOST?.plan||[]){if(x.d<t||x.ok||x.done)continue;const n=P.st().recipes[x.recipeId]?.name||x.name;(m.get(n)||m.set(n,[]).get(n)).push(x)}
  for(const l of m.values())l.sort((a,b)=>a.d.localeCompare(b.d));return m};
const soonest=(i,days)=>i.need.map(n=>days.get(n)?.[0]?.cook||days.get(n)?.[0]?.d).filter(Boolean).map(d=>d<App.today()?App.today():d).sort()[0]||null;
const word=d=>!d?'':P.dayName(d)||P.D(d,{weekday:'short'});
const own=i=>i.src==='me'&&!i.need.length;
// ---- how an amount comes about: what the dishes need, what is there, what is left to buy ----
function sums(i,days){
  const f=P.food(i.foodId),u=i.u||f?.per,to=(q,v)=>q==null?null:v===u?q:Food.conv(f,q,v,u);
  const same=x=>i.foodId&&x.foodId?x.foodId===i.foodId:KN.normName(x.n)===KN.normName(i.name);
  const dishes=i.need.map(n=>{const r=Object.values(P.st().recipes).find(x=>x.name===n),p=days.get(n)?.[0];if(!r)return{n};
    const q=KN.scale(r,p?.portions||r.serves).ing.filter(same).map(x=>to(x.q,KN.anyUnit(x.u||'pc')||x.u));return{n,r,d:p?.d,q:q.length&&!q.includes(null)?q.reduce((a,b)=>a+b,0):null}});
  const have=KN.available(P.st(),{foodId:i.foodId,name:i.name},App.today()),home=have.q?to(have.q,have.u):0;
  return{u,dishes,need:dishes.length&&dishes.every(x=>x.q!=null)?dishes.reduce((a,x)=>a+x.q,0):null,home,homeText:have.q?P.qty(have.q,have.u):'nothing'};
}
// what goes into the pantry without a question: the amount on the list, the usual place, no date
function buyOp(i){
  const f=P.food(i.foodId),known=i.u&&KN.unit(i.u),units=P.unitsFor(f,{stock:true}).map(x=>x[0]);
  const u=known&&(!f||units.includes(i.u))?i.u:'pack',q=u===i.u?i.q??1:1,last=Object.values(P.st().lots).filter(l=>i.foodId?l.foodId===i.foodId:l.name===i.name).sort((x,y)=>y.at-x.at)[0];
  return{t:'shop.buy',itemId:i.id,name:i.name,foodId:i.foodId||null,q,u,cents:null,store:null,d:App.today(),...(stays(i)&&{stock:{loc:last?.loc||Depts.place(P.deptOf(i)),date:{kind:'unknown',d:null}}})};
}
const stays=i=>P.deptOf(i)!=='Household & care'; // soap is bought, but it is not food
const moveWord=l=>{const n=l.filter(stays).length;return n||!l.length?`Move ${n||''} to Pantry`.replace('  ',' '):`Mark ${l.length} as bought`};
const move=l=>{const n=l.length,f=l.filter(stays).length;return run(l.map(buyOp),{say:f===n?`${n} bought and moved to your pantry`:f?`${n} bought, ${f} of them moved to your pantry`:`${n} bought`})};
let ctx=null,main=null;
function pick(id){sel=sel===id?null:id;for(const b of main.querySelectorAll('.bname')){const on=b.dataset.k==='s-'+sel;b.setAttribute('aria-pressed',String(on));b.parentElement.classList.toggle('on',on)}ctx.replaceChildren(...context());ctx.querySelector('.cbody').scrollTop=0}
function line(i,days){
  const d=soonest(i,days),c=h('input',{type:'checkbox',checked:i.checked,'aria-label':`${i.name} is in the basket`,key:'t-'+i.id,onchange:()=>run({t:'shop.check',itemId:i.id,checked:c.checked},{})});
  return h('div',{class:'brow'+(i.checked?' done':'')+(sel===i.id?' on':'')},h('label',{class:'tick'},c),h('button',{type:'button',class:'bname',key:'s-'+i.id,'aria-pressed':String(sel===i.id),title:i.need.length?'For '+P.list(i.need):null,onclick:()=>pick(i.id)},h('b',null,i.name),h('span',{class:'bq'},i.q?P.qty(i.q,i.u):''),h('span',{class:'bd'+(d===App.today()&&!i.checked?' now':'')},word(d))));
}
function context(){
  const open=Object.values(P.st().shop).filter(i=>!i.bought),ticked=open.filter(i=>i.checked),i=sel&&P.st().shop[sel];
  return i&&!i.bought?one(i):basket(open,ticked);
}
function basket(open,ticked){
  const got=Object.values(P.st().shop).filter(i=>i.bought).sort((a,b)=>b.up-a.up),n=ticked.length;
  return[h('div',{class:'phead'},h('h2',null,'In your basket'),n>0&&txt('Untick all',()=>run(ticked.map(i=>({t:'shop.check',itemId:i.id,checked:false})),{say:'Nothing is ticked any more'}),{key:'un'})),
    h('div',{class:'cbody','data-pane':'basket'},n?h('ul',{class:'blist'},ticked.map(i=>h('li',null,icon('check'),h('b',null,i.name),h('span',null,i.q?P.qty(i.q,i.u):'')))):h('p',{class:'soft'},'Tick what you buy. When you are done, move it all with one click or take a photo of the receipt.'),
      got.length>0&&h('section',null,h('h3',null,'Bought already',h('small',null,got.length),txt('Clear',()=>run({t:'shop.clear'},{say:'Cleared'}),{key:'clear'})),h('ul',{class:'blist old'},got.map(x=>h('li',null,icon('check'),h('b',null,x.name),h('span',null,x.q?P.qty(x.q,x.u):'')))))),
    h('div',{class:'cfoot'},h('p',null,n?'Finish shopping with one click, or compare your ticks with the receipt.':'Finish shopping here when you are done.'),
      n>0&&btn(moveWord(ticked),()=>move(ticked),'main',{'data-once':true,key:'mv'}),ReceiptUI.listBtn(!n),
      n>0&&txt('Add prices and dates by hand',()=>Shopping.record(ticked.map(i=>i.id)),{'data-once':true,key:'rec'}))];
}
function one(i){
  const days=daysOf(),x=sums(i,days),u=x.u,r=(k,v,cls='')=>h('div',{class:'fact '+cls},h('dt',null,k),h('dd',null,v));
  return[h('div',{class:'phead'},h('h2',null,'Selected'),ib('close','Back to the basket',()=>pick(i.id))),
    h('div',{class:'cbody','data-pane':'item '+i.id},h('div',{class:'chead'},P.deptDisc(P.deptOf(i)),h('div',null,h('h3',null,i.name),h('p',{class:'soft'},P.deptOf(i)||'Other'))),
      h('dl',{class:'facts'},x.need!=null&&r('Needed in total',P.qty(x.need,u)),r('At home',x.homeText),r('In the basket',i.checked?i.q?P.qty(i.q,i.u):'Yes':'Not yet'),r('To buy',i.checked?'–':i.q?P.qty(i.q,i.u):'As needed','strong')),
      x.dishes.length?h('section',null,h('h3',null,'For these meals'),h('div',{class:'dlinks'},x.dishes.map(d=>h(d.r?'a':'div',{class:'dlink',href:d.r?'#cook/'+encodeURIComponent(d.r.id):null},d.r&&P.dish(d.r,'s'),h('span',null,h('b',null,d.n),h('small',null,[d.d&&word(d.d),d.q!=null&&P.qty(d.q,u)].filter(Boolean).join(' · '))))))):h('p',{class:'soft'},'You added this yourself.'),
    ),
    h('div',{class:'cfoot row2'},btn('Change',()=>Shopping.itemSheet(i.id)),btn('Remove',()=>run({t:'shop.del',itemId:i.id},{say:i.name+' removed'}),'red'))];
}
window.Buying={
  render({open,add,q,draft,share,often,emptyText}){
    const days=daysOf(),today=App.today(),sun=KN.addDays(KN.monday(today),6);if(sel&&!open.some(i=>i.id===sel))sel=null;
    const F=[['all','All',()=>true],['today','Needed today',i=>soonest(i,days)===today],['week','This week’s meals',i=>{const d=soonest(i,days);return d&&d<=sun}],['own','Added by you',own]],of=()=>F.find(f=>f[0]===filter)[2];
    const left=open.filter(i=>!i.checked).length,box=h('div',{class:'pane bpane','data-pane':'shopping'});main=box;
    const draw=()=>{const show=open.filter(of()),by=new Map();for(const i of show){const d=P.deptOf(i);by.set(d,[...(by.get(d)||[]),i])}
      const groups=[...by].sort((a,b)=>Depts.order(a[0],b[0])).map(([d,l])=>h('section',{class:'bgroup'+(l.length>9?' long':'')},h('h2',null,P.deptDisc(d),d||'Other',h('small',null,l.filter(i=>!i.checked).length||'')),[...l].sort((a,b)=>a.checked-b.checked||(soonest(a,days)||'9').localeCompare(soonest(b,days)||'9')||a.at-b.at).map(i=>line(i,days))));
      box.replaceChildren(...[groups.length?h('div',{class:'bcols'},groups):h('div',{class:'nothing'},h('p',null,filter==='all'?emptyText:{today:'Nothing is needed for today.',week:'Nothing is missing for this week’s meals.',own:'You have not added anything yourself.'}[filter])),filter==='all'&&draft].filter(Boolean))};
    const chips=h('div',{class:'fchips',role:'group','aria-label':'Show'},F.map(([v,l,f])=>h('button',{type:'button',class:'fchip','aria-pressed':String(filter===v),key:'f-'+v,onclick:e=>{filter=v;for(const b of chips.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));draw();App.paneTop('shopping')}},l,h('small',null,open.filter(i=>f(i)&&!i.checked).length))));
    draw();ctx=h('aside',{class:'panel ctx'},context());
    return{title:'Shopping',stands:true,head:[h('h1',null,'Shopping')],actions:share,
      body:h('div',{class:'wcols'},h('div',{class:'side'},h('div',{class:'bbar'},h('p',{class:'bleft','aria-live':'polite'},h('b',null,left),left?' to buy':open.length?' left, all ticked':' to buy'),h('form',{class:'line',onsubmit:add},q,h('button',{type:'submit',class:'btn main'},'Add'))),chips,often,box),ctx)};
  },
  leave(){filter='all';sel=null},buyOp,stays,move,moveWord
};
})();
