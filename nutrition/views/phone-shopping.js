// Shopping on the phone. The page is built once; after that a change only touches the rows it is about, so that many ticks
// in a row feel instant and nothing jumps. Below 1000 px only.
(function(){'use strict';
const {h,icon,sheet,run,toast}=App;
const {btn,txt,row,panel,input,numIn}=P;
const WAIT=2500,GLIDE=360;
const FILTERS=[['all','All'],['today','Today'],['meals','Meals'],['own','Manual']];
let filter=App.saved('shop-filter')||'all',typed='',low=null,seen='',timer=0,page=null,over=null,y=0,showBought=false;
const mode=()=>App.saved('shop-mode')||{on:false,closed:{}};
const items=()=>Object.values(P.st().shop).sort((a,b)=>a.at-b.at||(a.id<b.id?-1:1));
// icons that are not in the sprite of the page
const svg=d=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');s.setAttribute('class','ico');s.setAttribute('viewBox','0 0 24 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',d);s.append(p);return s};
const SHARE='M12 15V4.5M8 8l4-4 4 4M6 12H5v8h14v-8h-1',FULL='M9 4H4v5M15 4h5v5M9 20H4v-5M15 20h5v-5';
const tool=(d,label,onclick,key)=>h('button',{type:'button',class:'ib','aria-label':label,title:label,onclick,key},svg(d));
const amountOf=i=>i.q?P.qty(i.q,i.u):'';

// everything the rows and counts need, worked out once for a change
function model(){
  const all=items(),every=all.filter(i=>!i.bought),open=Buying.shown(every),today=App.today(),next=KN.addDays(today,1),days=Buying.daysOf(),stock=KN.stock(P.st(),today);
  const when=new Map(open.map(i=>[i.id,Buying.soonest(i,days)]));
  // what is typed by hand may already be at home; amounts from the meal plan have taken that into account
  const home=new Map();for(const i of open.filter(Buying.own)){
    const l=stock.filter(s=>s.state!=='blocked'&&(i.foodId&&s.lot.foodId?s.lot.foodId===i.foodId:KN.normName(s.lot.name)===KN.normName(i.name)));
    if(l.length)home.set(i.id,l.every(s=>s.lot.unit===l[0].lot.unit)?P.lotQty(Math.round(l.reduce((a,s)=>a+s.q,0)*100)/100,l[0].lot)+' at home':'Some at home')}
  const F={all:()=>true,today:i=>when.get(i.id)===today,meals:i=>!Buying.own(i),own:Buying.own};
  return{all,open,hidden:every.length>open.length,got:all.filter(i=>i.bought),ticked:open.filter(i=>i.checked),left:open.filter(i=>!i.checked).length,when,home,today,next,F};
}

// ---- a list that keeps its rows ----
const list=big=>({big,el:h('div',{class:'ps-list'+(big?' big':'')}),rows:new Map(),secs:new Map()});
function place(box,els){els.forEach((e,n)=>{if(box.children[n]!==e)box.insertBefore(e,box.children[n]||null)});while(box.children.length>els.length)box.lastChild.remove()}
function makeRow(i,m){
  const d=m.when.get(i.id),word=d===m.today?'Today':d===m.next?'Tomorrow':'',have=m.home.get(i.id);
  const c=h('input',{type:'checkbox','aria-label':i.name+' is in the basket',key:'t-'+i.id,onchange:()=>{if(!run({t:'shop.check',itemId:i.id,checked:c.checked},{}))c.checked=!c.checked}});
  const el=h('div',{class:'ps-row','data-id':i.id},h('label',{class:'ps-tick'},c),
    h('button',{type:'button',class:'ps-name',key:'s-'+i.id,onclick:()=>detail(i.id)},h('span',{class:'ps-n'},h('b',null,i.name),(have||i.note)&&h('small',null,[i.note,have].filter(Boolean).join(' · '))),
      h('span',{class:'ps-fig'},h('b',null,amountOf(i)),word&&h('small',{class:word==='Today'?'now':null},word))));
  return{el,c};
}
const sigOf=(i,m)=>[i.name,i.q,i.u,i.note,m.when.get(i.id),m.today,m.home.get(i.id)].join('|');
function sync(L,show,m){
  const by=new Map();for(const i of show){const d=P.deptOf(i)||'Other';(by.get(d)||by.set(d,[]).get(d)).push(i)}
  const closed=L.big?mode().closed:null,secs=[],ids=new Set(show.map(i=>i.id));
  for(const [d,l] of [...by].sort((a,b)=>Depts.order(a[0],b[0]))){
    let S=L.secs.get(d);
    if(!S){
      const count=h('small'),rows=h('div',{class:'ps-rows'}),head=[P.deptDisc(d),h('span',null,d),count];
      const title=L.big?h('button',{type:'button',class:'ps-cat','aria-expanded':'true',key:'g-'+d,onclick:()=>{const s=mode();s.closed[d]=title.getAttribute('aria-expanded')==='true';App.save('shop-mode',s);paint()}},head,icon('right')):h('div',{class:'ps-cat'},head);
      L.secs.set(d,S={el:h('section',{class:'panel ps-group'},h('h2',null,title),rows),rows,count,title});
    }
    l.sort((a,b)=>low.has(a.id)-low.has(b.id)||(m.when.get(a.id)||'9').localeCompare(m.when.get(b.id)||'9'));
    place(S.rows,l.map(i=>{
      const sig=sigOf(i,m);let r=L.rows.get(i.id);
      if(!r||r.sig!==sig){const n={...makeRow(i,m),sig};r?.el.replaceWith(n.el);L.rows.set(i.id,r=n)}
      r.c.checked=i.checked;r.el.classList.toggle('done',i.checked);return r.el}));
    const n=l.filter(i=>!i.checked).length;S.count.textContent=n||'';
    if(L.big){const shut=closed[d]??l.every(i=>low.has(i.id));S.title.setAttribute('aria-expanded',String(!shut));S.rows.hidden=shut;S.el.classList.toggle('alldone',!n)}
    secs.push(S.el);
  }
  for(const id of L.rows.keys())if(!ids.has(id))L.rows.delete(id);
  place(L.el,secs);
}

// ---- ticked rows sink to the end of their category, but only once nothing was ticked for a moment ----
function settle(m){
  if(m.open.every(i=>i.checked===low.has(i.id))){clearTimeout(timer);timer=0;return}
  const now=m.ticked.map(i=>i.id).sort().join();
  if(now===seen&&timer)return;
  seen=now;clearTimeout(timer);timer=setTimeout(glide,WAIT);
}
function glide(){
  timer=0;const L=over?.list||page?.list;if(!L?.el.isConnected)return;
  const box=over?.body,top=box?box.scrollTop:scrollY,was=new Map([...L.rows].map(([k,r])=>[k,r.el.getBoundingClientRect().top]));
  low=new Set(items().filter(i=>i.checked&&!i.bought).map(i=>i.id));paint();
  if(box)box.scrollTop=top;else scrollTo(0,top);
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const [k,r] of L.rows){const d=(was.get(k)??r.el.getBoundingClientRect().top)-r.el.getBoundingClientRect().top;if(d)r.el.animate?.([{transform:`translateY(${d}px)`},{transform:'none'}],{duration:GLIDE,easing:'cubic-bezier(.3,0,.15,1)'})}
}

// ---- everything that changes with the data ----
const words=m=>!m.open.length?'Nothing to buy':m.left+' remaining'+(m.ticked.length?` · ${m.ticked.length} in basket`:'');
const NONE={today:'Nothing is needed for today.',meals:'Nothing is missing for your meals.',own:'You have not added anything yourself.'};
function paint(){
  const m=model();low??=new Set(m.ticked.map(i=>i.id));
  if(over){over.count.textContent=words(m);sync(over.list,m.open,m);over.empty.hidden=m.open.length>0;over.foot.hidden=!m.ticked.length;over.finish.textContent=`${m.ticked.length} in basket · Finish shopping`}
  else if(page){
    page.count.textContent=words(m);
    for(const [v] of FILTERS){const b=page.filters[v];b.setAttribute('aria-pressed',String(v===filter));b.lastChild.textContent=m.open.filter(i=>m.F[v](i)&&!i.checked).length||''}
    const show=m.open.filter(m.F[filter]);sync(page.list,show,m);
    page.empty.hidden=show.length>0;page.empty.firstChild.textContent=m.open.length?NONE[filter]||'':m.hidden?Buying.nothing():page.emptyText;
    page.foot.hidden=page.room.hidden=!m.ticked.length;page.bar.firstChild.textContent=`${m.ticked.length} in basket`;
    page.share.disabled=!m.left;
    extras(m);
  }
  settle(m);
}

// ---- after the list: what was bought, what is often bought, receipts ----
function extras(m){
  const w=KN.week(P.st(),KN.monday(App.today())),budget=P.num(P.prof().budget),money=`${P.eur(w.spentCents)}${budget?' of '+P.eur(budget*100):''} spent this week`;
  const sig=JSON.stringify([m.all.map(i=>i.id+i.name+i.q),Object.values(P.st().buys).map(b=>b.id+(b.lotId||'')+(b.reversed?'r':'')),money]);
  if(sig===page.sig)return;page.sig=sig;
  const often=Shopping.standards(m.open);
  const bought=m.got.length>0&&h('details',{class:'panel ps-bought',open:showBought,ontoggle:e=>showBought=e.target.open},h('summary',{key:'bought'},`Bought already (${m.got.length})`),
    Buying.boughtList(Buying.bought()),h('div',{class:'pbody'},btn('Clear bought items',()=>run({t:'shop.clear'},{say:'Cleared'}),'small',{key:'clear'})));
  const clear=m.all.length&&panel({title:'Shopping list'},h('div',{class:'pbody stack'},h('p',{class:'soft'},`${m.all.length} ${P.plural(m.all.length,'item')} on the list`),
    btn('Clear entire list',page.clearList,'red',{key:'clear-all'})));
  page.extras.replaceChildren(...[page.draft,bought,often,clear,panel(null,row({title:'Receipts and spending',sub:money,lead:icon('receipt'),href:'#receipt',key:'receipt'}))].filter(Boolean));
}

// ---- quick add ----
// Adding what is already there raises its amount. A line without an amount takes the first one said.
function add(list2){
  const open=items().filter(i=>!i.bought&&!i.checked),ops=[],fresh=[],already=[];
  for(const x of list2){
    const same=open.filter(i=>KN.normName(i.name)===KN.normName(x.name));
    if(x.q===null&&same.length)already.push(same[0].name);
    else if(x.q!==null&&same.length&&same.every(i=>i.q===null))ops.push({t:'shop.edit',itemId:same[0].id,q:x.q,u:x.u||'pc'});
    else fresh.push({name:x.name,q:x.q,u:x.u,foodId:null,aisle:Shopping.aisleOf(x.name),need:[],src:'me'});
  }
  if(fresh.length)ops.push({t:'shop.add',items:fresh});
  if(!ops.length){if(already.length)toast(`${P.list(already)} ${already.length>1?'are':'is'} already on the list`);return true}
  if(!run(ops,{}))return false;
  const n=list2.length-already.length,x=list2[0],now=n===1&&!already.length&&items().find(i=>!i.bought&&!i.checked&&KN.normName(i.name)===KN.normName(x.name)&&i.q!==null);
  const raised=now&&open.some(i=>i.id===now.id&&i.q!==null);
  toast(n>1?`${n} items added`:raised?`${now.name}: now ${amountOf(now)}`:`${(fresh[0]||x).name} added`,{undo:Store.canUndo()});
  return true;
}
// names to pick from: what was bought before, what is at home, then foods the app knows
let pool=null,poolOf=null;
function known(){
  if(poolOf===P.st())return pool;
  poolOf=P.st();const m=new Map(),put=(name,w)=>{const k=KN.normName(name);if(!k)return;const x=m.get(k);if(x)x.n+=w;else m.set(k,{name,n:w})};
  for(const b of Object.values(poolOf.buys))put(b.name,3);
  for(const l of Object.values(poolOf.lots))if(l.kind==='food')put(l.name,2);
  for(const i of Object.values(poolOf.shop))put(i.name,1);
  return pool=[...m.values()].sort((a,b)=>b.n-a.n);
}
function suggestions(text){
  const x=KN.parseItems(text)[0];if(!x||x.name.length<2)return{x,list:[]};
  const find=KN.matcher(x.name),q=KN.normName(x.name),out=new Map(),put=n=>{const k=KN.normName(n);if(!out.has(k))out.set(k,n)};
  const starts=n=>KN.normName(n).startsWith(q)?0:1;
  known().filter(e=>find.test(e.name)).sort((a,b)=>starts(a.name)-starts(b.name)).slice(0,6).forEach(e=>put(e.name));
  // the short name in the language that was typed: "Salmon" rather than "Salmon, farmed, raw"
  for(const f of KN.searchLocal(P.st(),x.name,8)){
    const names=[f.name.split(',')[0],...String(f.de||'').split(',').map(s=>s.trim()).filter(Boolean)];
    put(names.find(n=>!starts(n))||names.find(n=>find.test(n))||names[0]);
  }
  return{x,list:[...out.values()].slice(0,6)};
}
function quick(){
  const q=input({class:'in',placeholder:'Add an item','aria-label':'Add to the list, for example 2 l milk',enterkeyhint:'done',autocapitalize:'sentences',key:'quick',value:typed});
  const chips=h('div',{class:'ps-sugg',role:'group','aria-label':'Suggestions','data-side':'',hidden:true});
  const SPLIT=/^([\s\S]*(?:[;\n]|(?<!\d),|,(?!\d)))?([\s\S]*)$/;
  const offer=()=>{
    typed=q.value;const [,before='',last='']=q.value.match(SPLIT),{x,list:l}=suggestions(last);
    chips.hidden=!l.length;page.tabs.hidden=!!l.length;chips.scrollLeft=0;
    chips.replaceChildren(...l.map(name=>h('button',{type:'button',onpointerdown:e=>e.preventDefault(),onclick:()=>{
      const was=q.value;q.value=before.replace(/[,;\s]+$/,'');typed=q.value;
      if(add([{name,q:x.q,u:x.u}])){offer();q.focus({preventScroll:true})}else{q.value=was;offer()}}},icon('plus'),h('span',null,x.q?`${P.qty(x.q,x.u)} ${name}`:name))));
  };
  q.addEventListener('input',offer);
  // several lines pasted at once stay several items
  q.addEventListener('paste',e=>{const t=e.clipboardData?.getData('text')||'';if(!/\n/.test(t.trim()))return;e.preventDefault();q.setRangeText(t.trim().split(/\s*\n\s*/).join(', '),q.selectionStart,q.selectionEnd,'end');offer()});
  const send=e=>{e.preventDefault();const l=KN.parseItems(q.value);if(!l.length)return;const was=q.value;q.value='';typed='';if(!add(l))q.value=typed=was;offer();q.focus({preventScroll:true})};
  return{form:h('form',{class:'line ps-add',onsubmit:send},q,h('button',{type:'submit',class:'btn main','aria-label':'Add',onpointerdown:e=>e.preventDefault()},icon('plus'))),chips,offer};
}

// ---- one item: how much, why, what is there ----
function detail(id){
  const i=P.st().shop[id];if(!i)return;
  const days=Buying.daysOf(),x=Buying.sums(i,days),d=P.deptOf(i)||'Other',s=sheet({title:i.name,sub:d});
  const fact=(k,v)=>h('div',null,h('dt',null,k),h('dd',null,v));
  const mine=i.plan&&i.plan.q!=null&&i.q!=null&&i.u===i.plan.u&&i.q>i.plan.q?P.qty(Math.round((i.q-i.plan.q)*100)/100,i.u):x.need!=null&&x.homeText==='nothing'&&i.u===x.u&&i.q>x.need?P.qty(Math.round((i.q-x.need)*100)/100,i.u):null;
  s.body(h('div',{class:'stack'},
    h('dl',{class:'ps-facts'},fact('To buy',amountOf(i)||'As needed'),x.need!=null&&fact('Needed for meals',P.qty(x.need,x.u)),mine&&fact('Added by you',mine),fact('At home',x.homeText==='nothing'?'Nothing':x.homeText),fact('Category',d),i.checked&&fact('Basket','Yes')),
    h('section',null,h('h3',null,x.dishes.length?'For these meals':'Why it is on the list'),x.dishes.length?h('div',{class:'ps-meals'},x.dishes.map(v=>h(v.r?'a':'div',{class:'ps-meal',href:v.r?'#cook/'+encodeURIComponent(v.r.id):null},v.r&&P.dish(v.r,'s'),
      h('span',null,h('b',null,v.n),h('small',null,[v.d&&Buying.word(v.d),v.q!=null&&P.qty(v.q,x.u)].filter(Boolean).join(' · '))),v.r&&icon('right')))):h('p',{class:'soft'},'You added it yourself.'))));
  s.foot(h('div',{class:'btns'},btn('Remove',()=>{if(run({t:'shop.del',itemId:id},{say:i.name+' removed',sheet:s}))s.close()},'red',{key:'rm'}),btn('Edit',()=>{s.close();Shopping.itemSheet(id)},'main',{key:'edit'})));
}

// ---- finish shopping: what was really bought, then all of it into the pantry ----
function finish(){
  const vals=new Map(),ticked=()=>Buying.shown(items()).filter(i=>i.checked),ids=()=>ticked().map(i=>i.id).join();
  let shown='',off=null;
  const s=sheet({title:'Finish shopping',tall:true,onclose:()=>off?.()});
  const unit=u=>({pc:'pcs',pack:'pack',portion:'portions'})[u]||u;
  function show(){
    const l=ticked();shown=ids();if(!l.length)return s.close();
    const rows=l.map(i=>{
      const op=Buying.buyOp(i),v=vals.get(i.id)||vals.set(i.id,{q:KN.fmt(op.q,3),price:''}).get(i.id);
      const q=numIn(null,unit(op.u),{'aria-label':'Amount of '+i.name,key:'q-'+i.id,oninput:()=>v.q=q.input.value}),p=numIn(null,'€',{'aria-label':'Price of '+i.name,placeholder:'0.00',key:'p-'+i.id,oninput:()=>v.price=p.input.value});
      q.input.value=v.q;p.input.value=v.price;
      const listed=i.q&&(op.u!==i.u?'On the list: '+amountOf(i):'');
      return h('div',{class:'ps-buy'},h('button',{type:'button',class:'ps-back',key:'back-'+i.id,'aria-label':`Put ${i.name} back on the list`,onclick:()=>run({t:'shop.check',itemId:i.id,checked:false},{})},h('span',null,icon('check'))),
        h('div',{class:'ps-buyname'},h('b',null,i.name),listed&&h('small',null,listed)),q,p);
    });
    const receipt=ReceiptUI.listBtn(false),label=receipt.querySelector('span')||(receipt.tagName==='A'?receipt.lastChild:null);
    if(label&&!/Reading|Finish/.test(label.textContent))label.textContent='Compare with a receipt';
    receipt.classList.add('wide');
    receipt.addEventListener('change',()=>s.close());if(receipt.tagName==='BUTTON')receipt.addEventListener('click',()=>s.close());
    s.title('Finish shopping',`${l.length} ${P.plural(l.length,'item')} in the basket`);
    s.body(h('div',{class:'stack'},h('p',{class:'note'},'Change an amount if you bought something else. If you bought less, the rest stays on the list. Prices are optional.'),h('div',null,rows),receipt,
      h('a',{class:'txt',href:'#receipt/history'},'Receipt history'),
      h('div',{class:'btns'},txt('Set dates and places one by one',()=>{s.close();Shopping.record(ticked().map(i=>i.id))},{key:'one'}))));
    s.foot(btn(`Move ${l.length} to Pantry`,confirm,'main',{'data-once':true,key:'mv'}));
  }
  function confirm(){
    const ops=[];
    for(const i of ticked()){
      const v=vals.get(i.id),op=Buying.buyOp(i),q=KN.parseNum(v.q),t=v.price.trim().replace('€',''),p=t?KN.parseNum(t):null;
      if(!(q>0))return s.error(`Enter an amount above 0 for ${i.name}.`);
      if(t&&p===null)return s.error(`Enter the price of ${i.name} like 2,49, or leave it empty.`);
      ops.push({...op,q,cents:p===null?null:Math.round(p*100)});
    }
    off?.();off=null;
    if(run(ops,{say:`${ops.length} moved to Pantry`,sheet:s}))s.close();else off=Store.on(watch);
  }
  // the other device may tick, untick or buy while this is open
  const watch=()=>{if(s.open&&ids()!==shown)show()};
  off=Store.on(watch);show();
}

// ---- shopping mode: the list alone, large, screen on; it survives a reload ----
function enterMode(){App.save('shop-mode',{on:true,closed:{}});openMode();paint()}
function openMode(){
  if(over)return;
  const L=list(true),count=h('small'),body=h('div',{class:'fbody'}),done=btn('',finish,'main wide',{key:'m-fin'}),foot=h('div',{class:'ps-mfoot'},done);
  const empty=h('p',{class:'soft ps-none',hidden:true},'Nothing left to buy.');
  const el=h('div',{class:'full ps-mode',role:'region','aria-label':'Shopping mode',onkeydown:e=>{if(e.key==='Escape'&&!App.sheets)leaveMode()}},
    h('div',{class:'fhead'},h('h2',{tabindex:'-1'},'Shopping mode',count),Syncing.mark(),h('button',{type:'button',class:'ib','aria-label':'Leave shopping mode',key:'m-x',onclick:leaveMode},icon('close'))),body,foot);
  body.append(L.el,empty);document.body.append(el);document.body.classList.add('ps-inmode');
  over={el,list:L,count,body,foot,finish:done,empty};Phone.awake(true);
}
function closeMode(){if(!over)return;over.el.remove();over=null;document.body.classList.remove('ps-inmode');Phone.awake(false)}
function leaveMode(){App.save('shop-mode',{on:false,closed:{}});closeMode();paint();document.querySelector('#head [data-k=mode]')?.focus({preventScroll:true})}

window.PhoneShopping={
  render({draft,emptyText,clearList}){
    const hd=Phone.head('Shopping'),count=h('p',{class:'ps-count','aria-live':'polite'}),share=tool(SHARE,'Share the list',()=>P.shareText('Shopping list',KN.shopText(P.st(),P.deptOf,Depts.order)),'share');
    const filters=Object.fromEntries(FILTERS.map(([v,t])=>[v,h('button',{type:'button',key:'f-'+v,onclick:()=>{
      filter=v;App.save('shop-filter',v);paint();
      // the new list begins at its top, under the field that stays
      const top=page.list.el.getBoundingClientRect().top-page.stick.getBoundingClientRect().bottom;if(top<0)scrollBy(0,top-8)}},h('span',null,t),h('small'))]));
    const tabs=h('div',{class:'ps-tabs',role:'group','aria-label':'Show'},Object.values(filters)),f=quick();
    const stick=h('div',{class:'ps-stick'},f.form,h('div',{class:'ps-under'},tabs,f.chips));
    const L=list(false),empty=h('div',{class:'panel ps-empty',hidden:true},h('p',{class:'soft'}));
    const bar=h('button',{type:'button',class:'ps-bar',key:'finish',onclick:finish},h('span'),h('b',null,'Finish shopping')),foot=h('div',{class:'ps-foot',hidden:true},bar);
    const room=h('div',{class:'ps-room',hidden:true}),more=h('div',{class:'stack'});
    page={count,share,filters,tabs,stick,list:L,empty,emptyText,bar,foot,room,extras:more,draft,clearList,sig:null};
    paint();if(typed)f.offer();
    if(mode().on&&!over){openMode();paint()}else if(over)paint();
    return{title:'Shopping',head:hd,actions:[share,tool(FULL,'Shopping mode: large list, screen stays on',enterMode,'mode')],body:[count,Buying.bar(),stick,L.el,empty,more,room,foot]};
  },
  // true when the page on screen could be brought up to date
  update(){if(!page?.list.el.isConnected)return false;paint();return true},
  enter(){if(y)scrollTo(0,y)},
  leave(){
    if(page?.list.el.isConnected)y=scrollY;
    closeMode();page=null;clearTimeout(timer);timer=0;low=null;seen='';
  },
  add,finish,detail
};
})();
