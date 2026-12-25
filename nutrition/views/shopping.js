// Shopping: one list by department. Ticking only ticks; "Bought" records the purchase and fills the pantry.
(function(){'use strict';
const HOST=window.HOST;
const {h,icon,sheet,run,closeAll,Views}=App;
const {btn,txt,ib,row,panel,field,input,choice,amount}=P;

// "2 l Milch", "Milch 2 l", "3 Zitronen", "Milch"
function parseLine(t){
  t=t.trim().replace(/\s+/g,' ');
  const U='(kg|dag|g|ml|cl|dl|l|stk|stück|pc|pcs|pkg|pack|packs|cups?|tassen?|cloves?|zehen?|cans?|tins?|dosen?|bunch(?:es)?|bund|slices?|scheiben?|pinch(?:es)?|prisen?)\\.?',N='(\\d+(?:[.,]\\d+)?)',unit=u=>KN.anyUnit(/^packs$/i.test(u)?'pack':u||'pc');
  let m=t.match(new RegExp(`^${N}\\s*(?:${U}\\s+|\\s)(?!%|[x×]\\s*\\d|${U.replace('(','(?:')}$)\\s*(.+)$`,'i'));
  if(m)return{name:m[3],q:KN.parseNum(m[1]),u:unit(m[2])};
  m=t.match(new RegExp(`^(.+?)[, ]+${N}\\s*${U}$`,'i'));
  if(m)return{name:m[1],q:KN.parseNum(m[2]),u:unit(m[3])};
  return{name:t,q:null,u:null};
}
const weekMoney=()=>{const w=KN.week(P.st(),KN.monday(App.today())),b=P.num(P.prof().budget);return `${P.eur(w.spentCents)}${b?' of '+P.eur(b*100):''} spent this week`};
// a department chosen before for the same name; otherwise the list guesses from the name
const aisleOf=n=>{const k=n.toLowerCase(),old=Object.values(P.st().shop).find(i=>i.name.toLowerCase()===k&&i.aisle);return old?.aisle||KN.searchLocal(P.st(),n,1).find(f=>f.name.toLowerCase()===k)?.aisle||''};

Views.shopping={
  render(){
    const all=Object.values(P.st().shop).sort((a,b)=>a.at-b.at),open=all.filter(i=>!i.bought),got=all.filter(i=>i.bought),ticked=open.filter(i=>i.checked);
    const q=input({placeholder:'Add, for example “2 l Milch”','aria-label':'Add to the list',enterkeyhint:'done',key:'quick',autocapitalize:'sentences'});
    const add=e=>{e.preventDefault();const x=parseLine(q.value);if(!x.name)return;const typed=q.value;q.value='';if(!run({t:'shop.add',items:[{...x,foodId:null,aisle:aisleOf(x.name),need:[],src:'me'}]},{say:x.name+' added'}))q.value=typed};
    const top=panel(null,h('div',{class:'pbody stack'},h('form',{class:'line',onsubmit:add},q,h('button',{type:'submit',class:'btn main','aria-label':'Add'},icon('plus'))),
      h('div',{class:'metal'},h('p',{class:'soft'},ticked.length?`${ticked.length} of ${open.length} ticked`:`${open.length} on the list`),btn('Mark ticked as bought',()=>record(ticked.map(i=>i.id)),'small',{'data-once':true,disabled:!ticked.length,key:'rec'}))));
    // a meal plan that is not saved yet: to look at, not on the list
    const dr=HOST?.more.draft,draft=dr?.items?.length&&panel({title:`From your draft, ${dr.label}`,action:txt('Open the plan',()=>HOST.send({op:'open',arg:'meals'}),{key:'dr-open'})},
      h('p',{class:'note dnote'},`${dr.items.length} ${P.plural(dr.items.length,'ingredient')}, not on your list yet. They come here when you save the plan.`),dr.items.map(x=>h('div',{class:'row draftrow'},h('div',{class:'still'},h('span',{class:'rt'},h('b',null,x.name),x.need?.length?h('small',null,'For '+P.list(x.need)):null),x.q?P.qfig(x.q,x.u):null))));
    if(App.wide())return standing({all,open,got,ticked,q,add,draft,dr});
    const groups=byDept(open).map(([d,l])=>panel({title:d||'Other',lead:P.deptDisc(d)},l.map(item)));
    const bought=got.length>0&&panel({title:'Bought',action:clearBtn()},got.map(boughtRow));
    return{title:'Shopping',actions:share(open),
      body:h('div',{class:'cols c12'},h('div',{class:'stack'},top,standards(open),panel(null,row({title:'Add a receipt',sub:weekMoney(),lead:icon('receipt'),href:'#receipt',key:'receipt'}))),h('div',{class:'stack'},groups.length?h('div',{class:groups.length+!!bought>1?'cols c2 stack2':'stack'},groups,bought):panel(null,P.empty(emptyText(dr))),!groups.length&&bought,draft))};
  }};
const byDept=list=>{const by=new Map();for(const i of list){const d=P.deptOf(i);by.set(d,[...(by.get(d)||[]),i])}return[...by].sort((a,b)=>Depts.order(a[0],b[0]))};
const share=open=>[open.some(i=>!i.checked)&&txt('Share list',()=>P.shareText('Shopping list',KN.shopText(P.st(),P.deptOf,Depts.order)),{key:'share'})].filter(Boolean);
const clearBtn=()=>txt('Clear these',()=>run({t:'shop.clear'},{say:'Cleared'}),{key:'clear'});
const boughtRow=i=>row({title:i.name,sub:i.q?P.qty(i.q,i.u):null,done:true});
const emptyText=dr=>dr?.items?.length?'Nothing is on your list yet. What your draft needs stands below.':'The list is empty. Type something above, or open a recipe and put what is missing on the list.';
// what a meal still to be cooked today needs, as Meal planning in Morrow has it
function todayNames(){
  const t=App.today();
  return new Set((HOST?.plan||[]).filter(x=>x.d===t&&!x.ok&&!x.done).map(x=>P.st().recipes[x.recipeId]?.name||x.name));
}
// In a wide window the controls stay where they are and only the list scrolls, in columns by department.
function standing({open,got,ticked,q,add,draft,dr}){
  const names=todayNames(),today=open.filter(i=>i.need.some(n=>names.has(n))),rest=open.filter(i=>!today.includes(i));
  const group=(title,lead,list,cls='')=>h('section',{class:'sgroup'+cls+(list.length>8?' long':'')},h('h2',null,lead,h('span',null,title),h('small',null,list.length)),list.map(item));
  const groups=[today.length&&group('For today’s meals',icon('clock'),today,' today'),...byDept(rest).map(([d,l])=>group(d||'Other',P.deptDisc(d),l))].filter(Boolean);
  const counts=[`${open.length} to buy`,ticked.length&&`${ticked.length} ticked`,got.length&&`${got.length} bought`].filter(Boolean).join(', ');
  const bar=h('div',{class:'shopbar'},h('form',{class:'line',onsubmit:add},q,h('button',{type:'submit',class:'btn main','aria-label':'Add'},icon('plus'))),
    h('p',{class:'soft counts','aria-live':'polite'},counts),btn('Mark ticked as bought',()=>record(ticked.map(i=>i.id)),'',{'data-once':true,disabled:!ticked.length,key:'rec'}),
    !HOST&&h('a',{class:'btn',href:'#receipt',key:'receipt'},icon('receipt'),'Add a receipt'));
  const list=h('div',{class:'pane','data-pane':'shopping'},
    groups.length?h('div',{class:'scols'},groups):h('p',{class:'soft sempty'},emptyText(dr)),
    got.length>0&&h('section',{class:'sbought'},h('div',{class:'sbhead'},h('h2',null,'Bought',h('small',null,got.length)),clearBtn()),h('div',{class:'scols'},got.map(boughtRow))),
    draft);
  return{title:'Shopping',stands:true,actions:share(open),body:h('div',{class:'stack side shopw'},bar,standards(open,true),list)};
}
// What the receipts show is bought again and again: one tap puts it on the list, a second one takes it off.
function standards(open,flat){
  const list=KN.standards(P.st()).slice(0,15);if(!list.length)return null;
  const chips=h('div',{class:'chips'},list.map(x=>{
    const name=x.food?.name||x.name,on=open.find(i=>x.foodId&&i.foodId===x.foodId||[name,x.name].some(n=>n.toLowerCase()===i.name.toLowerCase()));
    return h('button',{type:'button',class:'btn small chip','aria-pressed':String(!!on),key:'c-'+x.key,onclick:()=>on?run({t:'shop.del',itemId:on.id},{say:name+' removed'})
      :run({t:'shop.add',items:[{name,foodId:x.foodId||null,q:x.one?.q??1,u:x.one?.u||'pc',aisle:x.aisle||'',need:[],src:'me'}]},{say:name+' added'})},icon(on?'check':'plus'),h('span',null,name))}));
  return flat?h('div',{class:'often'},h('b',null,'You often buy'),chips):panel({title:'You often buy'},chips);
}
function item(i){
  const t=h('input',{type:'checkbox',checked:i.checked,'aria-label':i.name,key:'t-'+i.id,onchange:()=>run({t:'shop.check',itemId:i.id,checked:t.checked},{})});
  return h('div',{class:'row'+(i.checked?' done':'')},h('label',{class:'tick'},t),
    h('button',{type:'button',class:'tap flush',key:'s-'+i.id,'aria-label':'Change '+i.name,onclick:()=>itemSheet(i.id)},h('span',{class:'rt'},h('b',null,i.name),i.need.length?h('small',null,'For '+P.list(i.need)):null),i.q?P.qfig(i.q,i.u):null));
}
const unitList=(f,u)=>{const l=f?P.unitsFor(f,{stock:true}):P.unitsFor(null);return l.some(x=>x[0]===u)||!u?l:[...l,[u,u]]};
function itemSheet(id){
  const i=P.st().shop[id];if(!i)return;
  const s=sheet({title:i.name}),name=input({value:i.name}),aisle=P.aislePick(P.deptOf(i)),f=P.food(i.foodId);
  const a=amount({food:f,units:unitList(f,i.u),q:i.q,u:i.u||'pc',result:q=>q===null?'No amount: buy as needed.':f?Food.stockText(f):''});
  s.body(h('div',{class:'stack'},field('Name',name),a.el,field('Department',aisle),
    i.plan?h('p',{class:'note'},'From your meal plan. If you change the amount here, your change stays when the plan changes.'):null,
    h('div',{class:'btns'},btn('Remove from the list',()=>{if(run({t:'shop.del',itemId:id},{say:i.name+' removed',sheet:s}))s.close()},'red'),btn('Mark as bought',()=>{s.close();record([id])}))));
  s.foot(btn('Save changes',()=>{
    const g=a.get();if(a.input.value.trim()&&!g)return s.error('Enter an amount above 0, or leave it empty.');
    if(run({t:'shop.edit',itemId:id,name:name.value,aisle:aisle.value,...(g||{q:null})},{say:'Saved',sheet:s}))s.close()},'main'));
}

// one sheet per ticked item, one after the other
function record(ids){
  const s=sheet({title:'',tall:true}),STORES=['Spar','Billa','Hofer','Lidl','Penny'];
  let n=0,store=Object.values(P.st().buys).sort((a,b)=>b.at-a.at)[0]?.store||'',d=App.today();
  const next=()=>{n++;if(n<ids.length)show();else s.close()};
  function show(){
    const i=P.st().shop[ids[n]];if(!i)return next();
    let f=P.food(i.foodId);
    s.title(i.name,ids.length>1?`Bought, ${n+1} of ${ids.length}`:'Bought');
    const word=i.u&&!KN.unit(i.u);
    const make=()=>amount({food:f,units:unitList(f,word?null:i.u),q:word?1:i.q??1,u:word?'pack':i.u||(f?'pack':'pc'),result:(q,u)=>q===null?'Enter an amount.':f&&KN.toBase(f,q,u)&&!['g','ml'].includes(u)?`${P.qty(q,u)} = ${P.qty(KN.toBase(f,q,u).q,f.per)}`:P.qty(q,u)});
    let a=make();const abox=h('div',null,a.el);
    const price=P.numIn(null,'€',{'aria-label':'Price in euros'}),day=input({type:'date',value:d});
    const mine=Array.isArray(P.prof().stores)&&P.prof().stores.length?P.prof().stores:STORES;
    const where=choice({label:'Shop',options:[...new Set([...mine,store].filter(Boolean)),''].map(x=>[x,x||'Other']),value:store});
    const last=Object.values(P.st().lots).filter(l=>i.foodId?l.foodId===i.foodId:l.name===i.name).sort((x,y)=>y.at-x.at)[0];
    const inP=h('input',{type:'checkbox',checked:true,onchange:()=>{box.querySelectorAll('input').forEach(x=>x.disabled=!inP.checked)}});
    const loc=P.place(last?.loc||Depts.place(P.deptOf(i))),date=P.dateForm(null),box=h('div',{class:'stack'},loc.el,date.el);
    const link=btn(f?'Values: '+f.name:'Add nutrition values',()=>Food.pickFood(`Which food is “${i.name}”?`,x=>{f=P.food(x.id)||x;const g=a.get();a=make();if(g&&unitList(f).some(y=>y[0]===g.u))a.set(g.q,g.u);abox.replaceChildren(a.el);link.textContent='Values: '+f.name}));
    s.body(h('div',{class:'stack'},word&&i.q&&h('p',{class:'note'},`On your list: ${P.qty(i.q,i.u)}. Say what you bought.`),abox,h('div',{class:'two'},field('Price',price,'optional'),field('Day',day)),where.el,
      h('label',{class:'checkline'},inP,h('b',null,'Put it in the pantry')),box,h('div',{class:'btns'},link)));
    s.foot(h('div',{class:'btns'},ids.length>1&&btn('Skip this item',next),btn(n<ids.length-1?'Save, next item':'Save purchase',()=>{
      const g=a.get();if(!g)return s.error('Enter an amount above 0.');
      const pt=price.input.value.trim(),p=pt?KN.parseNum(pt):null;if(pt&&p===null)return s.error('Enter the price like 2,49, or leave it empty.');
      if(!day.value)return s.error('Choose the day.');
      if(inP.checked&&!date.ok())return s.error('Choose the date, or “No date”.');
      store=where.value;d=day.value;
      if(run({t:'shop.buy',itemId:i.id,name:i.name,foodId:f?.id||null,q:g.q,u:g.u,cents:p===null?null:Math.round(p*100),store:store||null,d,...(inP.checked&&{stock:{loc:loc.value,date:date.get()}})},
        {say:inP.checked?'Bought, added to pantry':'Bought',sheet:s}))next();
    },'main',{'data-once':true})));
  }
  show();
}
window.Shopping={parseLine};
})();
