// The pantry on the phone: four counters that filter, the place, readable rows and one sheet for a product. Below 1000 px only.
(function(){'use strict';
const {h,icon,sheet,run,toast}=App;
const {btn,txt,ib,row,panel,input,choice}=P;
const KINDS=[['all','In stock',()=>true],['soon','Use soon',s=>s.state==='soon'],['old','Expired',s=>s.state==='blocked'||s.state==='check'],['low','Running low',s=>s.low]];
const saved=App.saved('pantry')||{};
let filter=saved.filter||'all',loc=saved.loc||'',query='',page=null,y=0;
const keep=()=>App.save('pantry',{filter,loc});
const data=()=>Stock.data();
const find=id=>data().find(s=>s.lot.id===id);
const match=s=>i=>i.foodId&&s.lot.foodId?i.foodId===s.lot.foodId:KN.normName(i.name)===KN.normName(s.lot.name);
const onList=s=>Object.values(P.st().shop).some(i=>!i.bought&&match(s)(i));
const shopItem=s=>({name:s.lot.name,foodId:s.lot.foodId||null,q:null,u:null,aisle:P.deptOf(s.lot),need:[],src:'me'});
// a line that is already there keeps the amount asked for
function toShopping(list,sh){
  const l=list.filter(s=>!onList(s));if(!l.length){toast('Already on Shopping');return true}
  return !!run({t:'shop.add',items:l.map(shopItem)},{say:l.length>1?`${l.length} added to Shopping`:`${l[0].lot.name} added to Shopping`,sheet:sh});
}
const photoRef=s=>s.lot.foodId||KN.markId(s.lot.name);
function face(s){
  const r=s.batch&&P.st().recipes[s.lot.recipeId];if(r)return P.dish(r,'s');
  const pic=window.Photos?.card('product:'+photoRef(s));if(pic)return h('img',{class:'dish s',src:pic,alt:''});
  return s.batch?P.disc('lunch','m'):P.deptDisc(P.deptOf(s.lot));
}
// the date in words; colour only when it asks for something
function when(s){
  const {date}=s.lot;
  if(!date.d)return s.batch&&s.lot.cooked?['Cooked '+(P.dayName(s.lot.cooked)?.toLowerCase()||P.dweek(s.lot.cooked))]:null;
  const kind=date.kind==='use_by'?'Use by':'Best before',day=P.dayName(date.d)?.toLowerCase()||(date.d>App.today()&&date.d<KN.addDays(App.today(),7)?P.D(date.d,{weekday:'long'}):date.d>App.today()&&date.d<KN.addDays(App.today(),300)?P.D(date.d,{day:'numeric',month:'short'}):P.dshort(date.d));
  if(s.state==='blocked')return[`Use by ${P.dshort(date.d)} has passed`,'pp-bad'];
  if(s.state==='check')return[`Best before ${P.dshort(date.d)}, check it`,'pp-warn'];
  return[`${kind} ${day}`,s.state==='soon'?'pp-warn':''];
}

// ---- what should go soon, and a recipe for it ----
function ideas(all){
  const soon=all.filter(s=>(s.state==='soon'||s.state==='check')&&!s.batch&&P.eaten(s.lot)).sort(Stock.urgent);if(!soon.length)return[];
  const sug=KN.suggest(P.st(),App.today(),{}),seen=new Set();
  return soon.map(s=>({s,recipes:recipesFor(s,sug)})).filter(x=>x.recipes.length).map(x=>{
    const r=x.recipes.find(v=>!seen.has(v.recipe.id))||x.recipes[0];seen.add(r.recipe.id);return{...x,best:r}});
}
const recipesFor=(s,sug=KN.suggest(P.st(),App.today(),{}))=>sug.filter(x=>x.recipe.ing.some(i=>i.foodId&&s.lot.foodId?i.foodId===s.lot.foodId:KN.normName(i.n)===KN.normName(s.lot.name)))
  .map(x=>({...x,n:x.missing.filter(m=>['none','part'].includes(m.status)).length})).sort((a,b)=>a.n-b.n);
const recipeLine=(x,key)=>h('div',{class:'pp-recipe'},h('a',{href:'#cook/'+encodeURIComponent(x.recipe.id),key:'o-'+key},P.dish(x.recipe,'s'),h('span',null,h('b',null,x.recipe.name),
  h('small',null,x.recipe.total?x.recipe.total+' min · ':'',x.n?h('em',{class:'pp-warn'},`${x.n} missing`):'All ingredients at home'))),ib('plus',`Add ${x.recipe.name} to a meal`,()=>assign(x.recipe),{key:'a-'+key}));
function assign(r){
  const t=App.today(),spots=[[t,'lunch'],[t,'dinner'],[KN.addDays(t,1),'lunch'],[KN.addDays(t,1),'dinner']];
  Phone.actions('Add to a meal',r.name,spots.map(([d,m])=>{const now=Plan.at(d,m),name=now&&!['none','empty'].includes(now.kind)&&now.name,label=`${P.dayName(d)} ${m}`;
    return{icon:'plus',text:label,sub:name?'Replaces '+name:'Nothing planned yet',key:'at-'+d+m,run:()=>Plan.set(d,m,{kind:'cook',recipeId:r.id,portions:r.serves||1},`${r.name} planned for ${label.toLowerCase()}`)}}));
}
function useUp(list){
  return h('section',{class:'panel pp-use'},h('h2',null,'Use it up'),list.slice(0,3).map(({s,best})=>h('div',{class:'pp-idea'},
    h('p',null,h('b',null,`${s.lot.name} · ${P.lotQty(s.q,s.lot)}`),h('small',{class:when(s)?.[1]||null},when(s)?.[0]||'')),recipeLine(best,s.lot.id))),
    h('p',{class:'note'},'A date alone does not say if food is still good. Check it first.'));
}

// ---- the list ----
function rowOf(s,finder){
  const w=when(s),side=filter==='low'?(onList(s)?h('span',{class:'pp-on'},'On Shopping'):btn('Add',()=>toShopping([s]),'small',{key:'add-'+s.lot.id,'aria-label':`Add ${s.lot.name} to Shopping`})):null;
  return h('div',{class:'pp-row'},h('button',{type:'button',class:'pp-open',key:'l-'+s.lot.id,onclick:()=>open(s.lot.id)},h('span',{class:'pp-face'},face(s)),
    h('span',{class:'pp-n'},h('b',null,P.mark(s.lot.name,finder)),h('small',null,P.LOC[s.lot.loc],w&&[' · ',h('em',{class:w[1]||null},w[0])])),
    h('span',{class:'pp-fig'},h('b',null,P.lotQty(s.q,s.lot)),s.low&&filter!=='low'&&h('small',{class:'pp-warn'},'Running low'))),side);
}
const card=(title,lead,rows)=>h('section',{class:'panel pp-group'},title&&h('h2',null,lead,h('span',null,title)),rows);
function draw(){
  const all=data(),finder=query?KN.matcher(query):null,here=all.filter(s=>(!loc||s.lot.loc===loc)&&(!finder||finder.test(s.lot.name,s.food?.brand,s.food?.de)));
  for(const [v,,f] of KINDS){const b=page.tiles[v],n=here.filter(f).length;b.setAttribute('aria-pressed',String(filter===v));b.firstChild.textContent=n;b.classList.toggle('zero',!n)}
  const show=here.filter(KINDS.find(k=>k[0]===filter)[2]).sort(Stock.urgent),out=[];
  if(!show.length){
    const text=query?`Nothing here matches “${query}”.`:{soon:'Nothing needs to be used soon.',old:'Nothing has expired.',low:'Nothing is running low.'}[filter]||'Nothing in this place.';
    out.push(h('div',{class:'panel pp-none'},h('p',{class:'soft'},text),
      (filter!=='all'||loc)&&btn('Show everything',()=>{filter='all';loc='';keep();page.place.set('');draw()}),
      query&&btn('Add it to the pantry',()=>Pantry.add(query),'main')));
  }else if(filter==='all'){
    const by=new Map();for(const s of show)(by.get(s.dep)||by.set(s.dep,[]).get(s.dep)).push(s);
    for(const [d,l] of [...by].sort((a,b)=>a[0]==='Cooked'?-1:b[0]==='Cooked'?1:Depts.order(a[0],b[0])))out.push(card(d,d==='Cooked'?P.disc('lunch','m'):P.deptDisc(d),l.map(s=>rowOf(s,finder))));
  }else out.push(card(null,null,show.map(s=>rowOf(s,finder))));
  const tips=!query&&(filter==='all'||filter==='soon')?ideas(here):[];
  if(tips.length&&filter==='soon')out.unshift(useUp(tips));
  if(tips.length&&filter==='all')out.unshift(h('button',{type:'button',class:'panel pp-hint',key:'useup',onclick:()=>pick('soon')},P.disc('dinner','m'),
    h('span',null,h('b',null,'Use up '+tips[0].s.lot.name),h('small',null,[tips[0].best.recipe.name,tips[0].best.recipe.total&&tips[0].best.recipe.total+' min',tips[0].best.n?tips[0].best.n+' missing':'all at home'].filter(Boolean).join(' · '))),icon('right')));
  const buy=filter==='low'?show.filter(s=>!onList(s)):[];
  if(buy.length>1)out.unshift(btn(`Add ${buy.length} to Shopping`,()=>review(show),'main wide',{key:'review'}));
  page.list.replaceChildren(...out);
}
// several at once: untick what is not wanted
function review(list){
  const open=list.filter(s=>!onList(s)),off=new Set(),s=sheet({title:'Running low',sub:'Add to Shopping',tall:open.length>6});
  const go=btn('',()=>{if(toShopping(open.filter(x=>!off.has(x.lot.id)),s))s.close()},'main',{key:'add'});
  const count=()=>{const n=open.length-off.size;go.textContent=`Add ${n} to Shopping`;go.disabled=!n};
  s.body(h('div',null,open.map(x=>h('label',{class:'pp-check'},h('input',{type:'checkbox',checked:true,onchange:e=>{e.target.checked?off.delete(x.lot.id):off.add(x.lot.id);count()}}),h('span',null,h('b',null,x.lot.name),h('small',null,P.lotQty(x.q,x.lot)+' left'))))));
  count();s.foot(go);
}
function pick(v){filter=v;keep();draw();const top=page.list.getBoundingClientRect().top;if(top<0)scrollBy(0,top-8)}

// ---- one product ----
function open(id){
  if(!find(id))return;
  const sh=sheet({title:find(id).lot.name,sub:'',tall:true});
  let more=false,off=null;
  function show(){
    const s=find(id);if(!s){off?.();return sh.close()}
    const l=s.lot,f=s.food,w=when(s),eat=P.eaten(l),recipes=!s.batch&&eat&&s.state!=='blocked'?recipesFor(s).slice(0,5):[],listed=onList(s),has=!!window.Photos?.row('product:'+photoRef(s));
    sh.title(l.name,(f&&P.foodSub(f))||s.dep);
    const fact=(k,v,fn,key,cls)=>h('button',{type:'button',key,onclick:fn},h('small',null,k),h('b',{class:cls||null},v),icon('right'));
    const act=(ic,text,fn,key,red)=>h('button',{type:'button',class:'act'+(red?' red':''),key,onclick:fn},icon(ic),h('span',null,h('b',null,text)));
    sh.body(h('div',{class:'stack'},
      s.state==='blocked'&&P.warn('The use-by date has passed. It cannot be eaten or cooked from here. If the date is wrong, change it.'),
      h('div',{class:'pp-facts'},fact('Amount',P.lotQty(s.q,l),()=>Pantry.part(s,'count'),'amount'),fact('Place',P.LOC[l.loc],()=>Pantry.part(s,'move'),'place'),
        fact(l.date.kind==='use_by'?'Use by':l.date.d?'Best before':'Date',l.date.d?P.dshort(l.date.d):'Add a date',()=>Pantry.dates(s),'date',w?.[1])),
      h('div',{class:'btns'},btn('Use some',()=>Pantry.part(s,'use'),'',{key:'some'}),btn('Use all',()=>{off?.();if(run({t:'lot.set',lotId:l.id,q:0,why:'correct'},{say:`Used all of ${l.name}`,sheet:sh}))sh.close()},'',{key:'all','data-once':true})),
      h('div',{class:'acts'},
        eat&&s.state!=='blocked'&&act('today','Log as eaten',()=>f&&!s.batch?Food.openFood(f,{lotId:l.id}):Diary.batchSheet(s),'eat'),
        !s.batch&&act('shopping',listed?'Already on Shopping':'Add to Shopping',()=>{if(!listed)toShopping([s],sh);show()},'shop'),
        recipes.length>0&&act('cook',`Find recipes (${recipes.length})`,()=>{more=!more;show()},'find'),
        more&&recipes.length>0&&h('div',{class:'pp-found'},recipes.map((x,n)=>recipeLine(x,'f'+n))),
        window.PhotoSheet&&act('camera',has?'Change photo':'Photograph it',()=>PhotoSheet.open({kind:'product',ref:photoRef(s),title:l.name,has,ondone:()=>show()}),'photo'),
        act('more','Opened, unit and more',()=>{off?.();sh.close();Pantry.details(l.id)},'details'),
        act('close','Throw away',()=>Pantry.part(s,'waste'),'waste',true))));
  }
  off=Store.on(()=>{if(!sh.open)return off();show()});
  show();
}

function empty(){
  return panel(null,h('div',{class:'pbody stack'},h('p',{class:'soft'},'Nothing in the pantry yet.'),
    h('a',{class:'btn main wide',href:'#receipt'},icon('receipt'),'Add a receipt'),h('a',{class:'btn wide',href:'#scan',onclick:()=>{App.scanFor={goal:'pantry',label:'Adding to your pantry',back:'#pantry'}}},icon('scan'),'Scan a barcode'),btn('Search by name',()=>Pantry.add(),'wide',{key:'name'})));
}

window.PhonePantry={
  render(arg){
    if(arg==='dates'){filter='soon';loc='';App.swap('#pantry')}
    const head=Phone.head('Pantry',ib('receipt','Add a receipt',()=>App.go('#receipt'),{key:'receipt'}),ib('plus','Put something in the pantry',()=>Pantry.add(),{key:'add'}));
    const out={title:'Pantry',head:head.slice(0,2),actions:head.slice(2)};
    if(!data().length){page=null;return{...out,body:empty()}}
    const list=h('div',{class:'stack pp-list'});
    const tiles=Object.fromEntries(KINDS.map(([v,t])=>[v,h('button',{type:'button',class:'pp-tile t-'+v,key:'k-'+v,onclick:()=>pick(v)},h('b'),h('span',null,t))]));
    const place=choice({label:'Place',hide:true,cls:'tabs onpanel pp-places',value:loc,options:[['','All'],['fridge','Fridge'],['freezer','Freezer'],['pantry','Cupboard']],onchange:v=>{loc=v;keep();draw()}});
    const q=input({type:'search',placeholder:'Search the pantry','aria-label':'Search the pantry',value:query,key:'q',oninput:()=>{query=q.value.trim();draw()}});
    page={tiles,list,place};draw();
    return{...out,body:h('div',{class:'stack'},P.search(q),h('div',{class:'pp-tiles',role:'group','aria-label':'Show'},Object.values(tiles)),place.el,list)};
  },
  enter(){if(y)scrollTo(0,y)},
  leave(){if(page?.list.isConnected)y=scrollY},
  here:()=>!!page?.list.isConnected,
  open
};
// photos come from this device's store a moment after the page
window.Photos?.on(()=>{if(PhonePantry.here()&&!App.sheets)App.redraw()});
})();
