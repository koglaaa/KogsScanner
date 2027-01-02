// Shopping in a wide window: the list in columns by department, and beside it what happens with the ticked items.
(function(){'use strict';
const {h,icon,run,sheet}=App;
const {btn,txt,ib,input,numIn,choice}=P;
const HOST=window.HOST;
let filter='all',sel=null;
// What stands at the bottom of its department. A tick strikes the item where it stands, so it can be taken back;
// the rows only move once nothing was ticked for a moment.
const WAIT=2500,GLIDE=420;
let low=null,seen='',timer=0;
const daysOf=()=>{ // name of a dish → the days it is planned for and not eaten yet, soonest first
  const m=new Map(),t=App.today();for(const x of Plan.list()){if(x.d<t||x.ok||x.done)continue;const n=P.st().recipes[x.recipeId]?.name||x.name;(m.get(n)||m.set(n,[]).get(n)).push(x)}
  for(const l of m.values())l.sort((a,b)=>a.d.localeCompare(b.d));return m};
const soonest=(i,days)=>i.first?i.first:i.need.map(n=>days.get(n)?.[0]?.cook||days.get(n)?.[0]?.d).filter(Boolean).map(d=>d<App.today()?App.today():d).sort()[0]||null;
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
// ---- how far ahead to shop (MOR-0314) ----
// A line of the meal plan holds what its week still needs, after the stock. Here that is laid on the cooking days: the stock
// covers the earliest ones, so what is left belongs to the latest. "Shopping" shows what falls inside the period.
const PERIODS=[3,5,7,10,14],PERISHES={'Meat & sausage':2,Fish:1}; // days it keeps; anything else is not known and says nothing
let mode='shop',custom=false,night=0;
const ahead=()=>({days:7,manual:true,shelf:true,prep:true,...App.saved('shop-ahead')});
const again=()=>{PhoneShopping.leave();App.redraw()};
const setAhead=x=>{App.save('shop-ahead',{...ahead(),...x});again()};
const until=set=>KN.addDays(App.today(),set.days-1);
const r3=x=>Math.round(x*1000)/1000;
// the Monday of a line's week: Morrow names a week "2026-W52", Table by its Monday
const weekOf=i=>{const m=i.plan&&/^(\d{4})-(?:W(\d\d)|\d\d-\d\d)/.exec(i.plan.k);
  return !m?null:m[2]?KN.addDays(KN.monday(m[1]+'-01-04'),(m[2]-1)*7):m[0]};
// the cooking days of a line with the amount each one asks for
function cookings(i,set){
  const k=weekOf(i);if(!k)return[];
  const end=KN.addDays(k,6),today=App.today(),batches=new Map();
  const mine=Plan.list().filter(x=>!x.ok&&!x.done&&i.need.includes(P.st().recipes[x.recipeId]?.name||x.name)),within=d=>d>=k&&d<=end;
  // cooked in the week of the line; else eaten in it, cooked ahead of it
  const cooked=mine.filter(x=>within(x.cook||x.d));
  for(const x of cooked.length?cooked:mine.filter(x=>within(x.d))){
    const r=P.st().recipes[x.recipeId],cook=x.cook||x.d;
    const key=x.batch||x.slot,b=batches.get(key)||batches.set(key,{d:null,portions:0,r}).get(key),d=set.prep?cook:x.d;
    if(!b.d||d<b.d)b.d=d;b.portions+=x.portions||0;
  }
  const f=P.food(i.foodId),same=x=>i.foodId&&x.foodId?x.foodId===i.foodId:KN.normName(x.n)===KN.normName(i.name);
  return[...batches.values()].map(b=>{
    const q=b.r?KN.scale(b.r,b.portions||b.r.serves).ing.filter(same).map(x=>{const u=KN.anyUnit(x.u||'pc')||x.u;return x.q==null?null:u===i.u?x.q:Food.conv(f,x.q,u,i.u)}):[];
    return{d:b.d<today?today:b.d,q:q.length&&!q.includes(null)?q.reduce((a,x)=>a+x,0):null};
  }).sort((a,b)=>a.d.localeCompare(b.d));
}
function split(i,set){
  const l=cookings(i,set),k=weekOf(i),today=App.today();
  // no day known: the week of the line stands in; without a week it is needed now
  if(!l.length)return[{d:k?(k<today?today:k):null,q:i.q}];
  if(i.q===null||l.some(x=>x.q===null))return[{d:l[0].d,q:i.q}];
  let rest=i.q;for(let n=l.length-1;n>=0;n--){const t=Math.min(rest,l[n].q);l[n].take=t;rest=r3(rest-t)}
  l[0].take=r3(l[0].take+rest); // more than the dishes ask for, typed by hand
  return l.filter(x=>x.take>0).map(x=>({d:x.d,q:x.take}));
}
const onDay=d=>P.dayName(d)||P.D(d,{weekday:'short',day:'numeric',month:'short'});
// the open lines as the chosen view shows them: `q` is what is shown, `note` says for when
function shown(items){
  const set=ahead(),end=until(set),today=App.today();
  const list=items.flatMap(i=>{
    if(i.bought)return[];
    if(!i.plan)return mode==='all'||set.manual||i.checked?[{...i}]:[];
    const l=split(i,set),inside=l.filter(x=>!x.d||x.d<=end),take=mode==='all'?l:inside;
    if(!take.length&&!i.checked)return[];
    const q=i.q===null||!take.length?i.q:r3(take.reduce((a,x)=>a+x.q,0)),days=PERISHES[P.deptOf(i)],first=take[0]?.d;
    const note=[mode==='all'&&l.filter(x=>x.d).map(x=>onDay(x.d)+(x.q===null?'':' '+P.qty(x.q,i.u))).join(' · '),
      set.shelf&&days&&first&&first>KN.addDays(today,days)&&'Buy from '+onDay(KN.addDays(first,-days))].filter(Boolean).join(' · ');
    return[{...i,q,note:note||null,first:first||null}];
  });
  // one thing needed in several weeks: its lines say what it comes to
  if(mode==='all'){
    const same=x=>KN.normName(x.name)+'|'+x.u,sum=new Map();for(const i of list)if(i.q!==null){const t=sum.get(same(i))||{n:0,q:0};sum.set(same(i),{n:t.n+1,q:r3(t.q+i.q)})}
    for(const i of list){const t=i.q!==null&&sum.get(same(i));if(t?.n>1)i.note=[i.note,P.qty(t.q,i.u)+' in all'].filter(Boolean).join(' · ')}
  }
  return list;
}
const nothing=()=>'Nothing is needed in this period. “All” shows what comes later.';
function bar(){
  const set=ahead(),today=App.today(),f=d=>P.D(d,{day:'numeric',month:'short'}),own=custom||!PERIODS.includes(set.days);
  clearTimeout(night);const midnight=new Date();midnight.setHours(24,0,5,0);
  night=setTimeout(()=>{if(location.hash.startsWith('#shopping')){App.date=null;again()}},midnight-Date.now());
  const tab=(v,l)=>h('button',{type:'button',class:'fchip','aria-pressed':String(mode===v),key:'m-'+v,onclick:()=>{mode=v;again()}},l);
  const pick=h('select',{class:'in','aria-label':'How far ahead',onchange:()=>{if(pick.value==='own'){custom=true;again()}else{custom=false;setAhead({days:+pick.value})}}},
    PERIODS.map(n=>h('option',{value:String(n)},`Next ${n} days`)),h('option',{value:'own'},'Custom'));
  pick.value=own?'own':String(set.days);
  const num=own&&h('input',{class:'in adays',inputmode:'numeric',value:String(set.days),'aria-label':'Number of days',key:'a-own',onchange:()=>{const n=Math.round(+num.value);if(n>0&&n<=366)setAhead({days:n});else num.value=String(set.days)}});
  const box=(k,l)=>{const c=h('input',{type:'checkbox',checked:set[k],key:'a-'+k,onchange:()=>setAhead({[k]:c.checked})});return h('label',null,c,h('span',null,l))};
  return h('div',{class:'ahead'},h('div',{class:'aline'},h('div',{class:'fchips',role:'group','aria-label':'Which needs'},tab('shop','Shopping'),tab('all','All')),pick,num,
    h('span',{class:'adates'},mode==='all'?'Everything on the list':set.days===1?f(today):`${f(today)} – ${f(until(set))}`)),
    h('details',{open:!!App.aheadOpen,ontoggle:e=>App.aheadOpen=e.target.open},h('summary',{key:'a-more'},'Options'),
      h('div',{class:'aopts'},box('manual','Items added by hand'),box('shelf','Buy-later hints for meat and fish'),box('prep','Count on the cooking day'))));
}
// what goes into the pantry without a question: the amount on the list, the usual place, no date
function buyOp(i){
  const f=P.food(i.foodId),known=i.u&&KN.unit(i.u),units=P.unitsFor(f,{stock:true}).map(x=>x[0]);
  const u=known&&(!f||units.includes(i.u))?i.u:'pack',q=u===i.u?i.q??1:1,last=Object.values(P.st().lots).filter(l=>i.foodId?l.foodId===i.foodId:l.name===i.name).sort((x,y)=>y.at-x.at)[0];
  return{t:'shop.buy',itemId:i.id,name:i.name,foodId:i.foodId||null,q,u,cents:null,store:null,d:App.today(),stock:{loc:last?.loc||Depts.place(P.deptOf(i)),date:{kind:'unknown',d:null}}};
}
// "Pantry" is the one name for everything at home, whether it stands in the fridge, the freezer or under the sink
const moveWord=l=>l.length?`Move ${l.length} to Pantry`:'Move to Pantry';
const move=l=>run(l.map(buyOp),{say:`${l.length} moved to Pantry`});
// ---- bought already: what of it is at home ----
// 'in': in the pantry. 'add': bought, never put there. 'check': not sure, so it is only added when asked for.
function bought(){
  const all=Object.values(P.st().buys).filter(b=>!b.reversed);
  return Object.values(P.st().shop).filter(i=>i.bought).sort((a,b)=>b.up-a.up).flatMap(i=>{
    const mine=all.filter(b=>b.itemId===i.id),waiting=mine.filter(b=>!b.lotId);
    if(!waiting.length)return mine.length?[{i,b:null,s:'in',note:'In Pantry'}]:[{i,b:null,s:'check',note:'Check first: no record of the purchase'}];
    return waiting.map(b=>all.some(x=>x.lotId&&x.id!==b.id&&x.d>=b.d&&(b.foodId?x.foodId===b.foodId:KN.normName(x.name)===KN.normName(b.name)))
      ?{i,b,s:'check',note:'Check first: a later purchase of this is in Pantry'}:{i,b,s:'add',note:'Not in Pantry'});
  });
}
const amountOfRow=r=>r.b&&r.i.q!=null?P.qty(r.b.q,r.b.u):r.i.q?P.qty(r.i.q,r.i.u):'';
function addToPantry(list){
  const s=sheet({title:'Add to Pantry',sub:'Only what you tick is added. Spending does not change.',tall:true});
  const rows=list.map(r=>{
    const food=P.food(r.b?r.b.foodId:r.i.foodId),units=P.unitsFor(food,{stock:true}),want=(r.b?r.b.u:r.i.u)||'pack',known=units.some(x=>x[0]===want);
    // an amount the list never had is asked for, not guessed
    const v={r,on:r.s==='add',u:known?want:units[0][0]};
    const q=numIn(known&&r.i.q!=null?(r.b?r.b.q:r.i.q):null,'',{'aria-label':'Amount of '+r.i.name,placeholder:'Qty',key:'aq-'+(r.b?.id||r.i.id)});v.q=q.input;
    const c=choice({label:'Unit of '+r.i.name,hide:true,options:units,value:v.u,onchange:x=>v.u=x});
    const box=h('input',{type:'checkbox',checked:v.on,'aria-label':'Add '+r.i.name,key:'ac-'+(r.b?.id||r.i.id),onchange:()=>{v.on=box.checked;foot()}});
    v.el=h('div',{class:'addrow'},h('label',{class:'tick'},box),h('div',{class:'addname'},h('b',null,r.i.name),h('small',null,r.note)),q,c.el);
    return v;
  });
  function foot(){const n=rows.filter(v=>v.on).length;s.foot(btn(n?`Add ${n} to Pantry`:'Add to Pantry',confirm,'main',{'data-once':true,key:'add-go',disabled:!n}))}
  function confirm(){
    const ops=[];
    for(const v of rows.filter(x=>x.on)){
      const q=KN.parseNum(v.q.value),{i,b}=v.r;
      if(!(q>0))return s.error(`Enter an amount above 0 for ${i.name}.`);
      ops.push({t:'buy.stock',buyId:b?.id||null,itemId:i.id,q,u:v.u,loc:buyOp(i).stock.loc});
    }
    if(run(ops,{say:`${ops.length} added to Pantry`,sheet:s}))s.close();
  }
  s.body(h('div',{class:'stack'},rows.map(v=>v.el)));foot();
}
function boughtList(rows){
  const waiting=rows.filter(r=>r.s!=='in'),n=rows.filter(r=>r.s==='add').length;
  return[h('ul',{class:'blist old'},rows.map(r=>h('li',{class:'b-'+r.s},icon(r.s==='in'?'check':'alert'),h('b',null,r.i.name,h('small',null,r.note)),h('span',null,amountOfRow(r)),
      r.s!=='in'&&txt('Add',()=>addToPantry([r]),{'aria-label':`Add ${r.i.name} to Pantry`,key:'add-'+(r.b?.id||r.i.id)})))),
    waiting.length>0&&h('div',{class:'addall'},btn(n?`Add ${n} to Pantry`:'Check and add',()=>addToPantry(waiting),n?'main small':'small',{key:'add-all'}))];
}
function settle(open,draw){
  const now=open.filter(i=>i.checked).map(i=>i.id).sort().join();
  if(open.every(i=>i.checked===low.has(i.id))){clearTimeout(timer);seen=now;return}
  if(now===seen&&timer)return next=()=>glide(open,draw);
  seen=now;clearTimeout(timer);next=()=>glide(open,draw);
  timer=setTimeout(()=>{timer=0;next()},WAIT);
}
let next=null;
const places=()=>new Map([...main.querySelectorAll('.brow')].map(r=>[r.querySelector('.bname').dataset.k,r]));
function glide(open,draw){
  const was=new Map([...places()].map(([k,r])=>[k,r.getBoundingClientRect()])),top=main.scrollTop,k=main.contains(document.activeElement)&&document.activeElement.dataset.k;
  const sunk=new Set(open.filter(i=>i.checked!==low.has(i.id)).map(i=>'s-'+i.id));
  low=new Set(open.filter(i=>i.checked).map(i=>i.id));draw();main.scrollTop=top;
  if(k)main.querySelector(`[data-k="${CSS.escape(k)}"]`)?.focus({preventScroll:true});
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  for(const [id,r] of places()){const a=was.get(id),b=r.getBoundingClientRect(),x=a?a.x-b.x:0,y=a?a.y-b.y:0;if(!x&&!y)continue;
    if(sunk.has(id)){r.classList.add('glide');setTimeout(()=>r.classList.remove('glide'),GLIDE)}
    r.animate([{transform:`translate(${x}px,${y}px)`},{transform:'none'}],{duration:GLIDE,easing:'cubic-bezier(.3,0,.15,1)'})}
}
let ctx=null,main=null;
function pick(id){sel=sel===id?null:id;for(const b of main.querySelectorAll('.bname')){const on=b.dataset.k==='s-'+sel;b.setAttribute('aria-pressed',String(on));b.parentElement.classList.toggle('on',on)}ctx.replaceChildren(...context());ctx.querySelector('.cbody').scrollTop=0}
function line(i,days){
  const d=soonest(i,days),c=h('input',{type:'checkbox',checked:i.checked,'aria-label':`${i.name} is in the basket`,key:'t-'+i.id,onchange:()=>run({t:'shop.check',itemId:i.id,checked:c.checked},{})});
  return h('div',{class:'brow'+(i.checked?' done':'')+(sel===i.id?' on':'')},h('label',{class:'tick'},c),h('button',{type:'button',class:'bname',key:'s-'+i.id,'aria-pressed':String(sel===i.id),title:i.need.length?'For '+P.list(i.need):null,onclick:()=>pick(i.id)},h('b',null,i.name,i.note&&h('small',null,i.note)),h('span',{class:'bq'},i.q?P.qty(i.q,i.u):''),h('span',{class:'bd'+(d===App.today()&&!i.checked?' now':'')},word(d))));
}
function context(){
  const open=shown(Object.values(P.st().shop)),ticked=open.filter(i=>i.checked),i=sel&&open.find(x=>x.id===sel);
  return i?one(i):basket(open,ticked);
}
function basket(open,ticked){
  const got=bought(),n=ticked.length;
  return[h('div',{class:'phead'},h('h2',null,'In your basket'),n>0&&txt('Untick all',()=>run(ticked.map(i=>({t:'shop.check',itemId:i.id,checked:false})),{say:'Nothing is ticked any more'}),{key:'un'})),
    h('div',{class:'cbody','data-pane':'basket'},n?h('ul',{class:'blist'},ticked.map(i=>h('li',null,icon('check'),h('b',null,i.name),h('span',null,i.q?P.qty(i.q,i.u):'')))):h('p',{class:'soft'},'Tick what you buy. When you are done, move it all to Pantry with one click or take a photo of the receipt.'),
      got.length>0&&h('section',null,h('h3',null,'Bought already',h('small',null,got.length),txt('Clear',()=>run({t:'shop.clear'},{say:'Cleared'}),{key:'clear'})),boughtList(got))),
    h('div',{class:'cfoot'},h('p',null,n?'Finish shopping with one click, or compare your ticks with the receipt.':'Finish shopping here when you are done.'),
      n>0&&btn(moveWord(ticked),()=>move(ticked),'main',{'data-once':true,key:'mv'}),ReceiptUI.listBtn(!n),h('a',{class:'txt',href:'#receipt/history'},'Receipts'),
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
  render({open:every,add,q,draft,share,often,emptyText,clearList}){
    const open=shown(every);if(every.length&&!open.length)emptyText=nothing();
    const days=daysOf(),today=App.today(),sun=KN.addDays(KN.monday(today),6),all=Object.values(P.st().shop);if(sel&&!open.some(i=>i.id===sel))sel=null;
    const F=[['all','All',()=>true],['today','Needed today',i=>soonest(i,days)===today],['week','This week’s meals',i=>{const d=soonest(i,days);return d&&d<=sun}],['own','Added by you',own]],of=()=>F.find(f=>f[0]===filter)[2];
    const left=open.filter(i=>!i.checked).length,box=h('div',{class:'pane bpane','data-pane':'shopping'});main=box;low??=new Set(open.filter(i=>i.checked).map(i=>i.id));
    const draw=()=>{const show=open.filter(of()),by=new Map();for(const i of show){const d=P.deptOf(i);by.set(d,[...(by.get(d)||[]),i])}
      const groups=[...by].sort((a,b)=>Depts.order(a[0],b[0])).map(([d,l])=>h('section',{class:'bgroup'+(l.length>9?' long':'')},h('h2',null,P.deptDisc(d),d||'Other',h('small',null,l.filter(i=>!i.checked).length||'')),[...l].sort((a,b)=>low.has(a.id)-low.has(b.id)||(soonest(a,days)||'9').localeCompare(soonest(b,days)||'9')||a.at-b.at).map(i=>line(i,days))));
      box.replaceChildren(...[groups.length?h('div',{class:'bcols'},groups):h('div',{class:'nothing'},h('p',null,filter==='all'?emptyText:{today:'Nothing is needed for today.',week:'Nothing is missing for this week’s meals.',own:'You have not added anything yourself.'}[filter])),filter==='all'&&draft].filter(Boolean))};
    const chips=h('div',{class:'fchips',role:'group','aria-label':'Show'},F.map(([v,l,f])=>h('button',{type:'button',class:'fchip','aria-pressed':String(filter===v),key:'f-'+v,onclick:e=>{filter=v;for(const b of chips.children)b.setAttribute('aria-pressed',String(b===e.currentTarget));draw();App.paneTop('shopping')}},l,h('small',null,open.filter(i=>f(i)&&!i.checked).length))));
    draw();settle(open,draw);ctx=h('aside',{class:'panel ctx'},context());
    return{title:'Shopping',stands:true,head:[h('h1',null,'Shopping')],actions:[...share,all.length&&txt(`Clear entire list (${all.length})`,clearList,{key:'clear-all'})].filter(Boolean),
      body:h('div',{class:'wcols'},h('div',{class:'side'},h('div',{class:'bbar'},h('p',{class:'bleft','aria-live':'polite'},h('b',null,left),left?' to buy':open.length?' left, all ticked':' to buy'),h('form',{class:'line',onsubmit:add},q,h('button',{type:'submit',class:'btn main'},'Add'))),bar(),chips,often,box),ctx)};
  },
  leave(){mode='shop';filter='all';sel=null;low=null;seen='';clearTimeout(timer);timer=0},buyOp,move,moveWord,bought,boughtList,shown,bar,nothing,daysOf,soonest,word,own,sums
};
})();
