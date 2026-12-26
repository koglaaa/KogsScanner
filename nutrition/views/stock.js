// Pantry in a wide window: one list for every filter, and beside it the chosen product or what needs attention.
(function(){'use strict';
const {h,icon,run}=App;
const {btn,txt,ib,input}=P;
const LOW=.25; // of what was put in
let filter='all',loc='',dept='',query='',sel=null;
const RANK={blocked:0,check:1,soon:2};
const STATE={blocked:['Expired','bad'],check:['Expired','warn'],soon:['Use soon','warn']};
const added=()=>{const m=new Map();for(const x of Object.values(P.st().moves))if(x.q>0)m.set(x.lotId,(m.get(x.lotId)||0)+x.q);return m};
function data(){
  const put=added();
  return KN.stock(P.st(),App.today()).map(s=>({...s,batch:s.lot.kind==='batch',low:s.lot.kind!=='batch'&&!['blocked'].includes(s.state)&&(put.get(s.lot.id)||0)>0&&s.q/put.get(s.lot.id)<=LOW,dep:s.lot.kind==='batch'?'Cooked':P.deptOf(s.lot)||'Other'}));
}
const TILES=[
  ['all','In stock',()=>true,'pantry'],
  ['soon','Expiring soon',s=>s.state==='soon','clock'],
  ['old','Expired',s=>['blocked','check'].includes(s.state),'alert'],
  ['low','Running low',s=>s.low,'minus']];
const urgent=(a,b)=>(RANK[a.state]??9)-(RANK[b.state]??9)||String(a.lot.date.d||'9').localeCompare(String(b.lot.date.d||'9'))||a.lot.name.localeCompare(b.lot.name);
// one tap up or down: a piece, or a handy part of a weight
const step=s=>['g','ml'].includes(s.lot.unit)?s.q>=1000?100:s.q>100?50:10:1;
const change=(s,by)=>{const q=Math.max(0,Math.round((s.q+by*step(s))*1000)/1000);run({t:'lot.set',lotId:s.lot.id,q,why:'correct'},{say:q?`${s.lot.name}: ${P.lotQty(q,s.lot)}`:`${s.lot.name} is used up`})};
const face=s=>s.batch&&P.st().recipes[s.lot.recipeId]?P.dish(P.st().recipes[s.lot.recipeId],'s'):s.batch?P.disc('lunch','m'):P.deptDisc(P.deptOf(s.lot));
function rowOf(s,find){
  const [word,cls]=STATE[s.state]||(s.batch?['Cooked','plain']:s.low?['Running low','warn']:['','']);
  return h('div',{class:'srow'+(sel===s.lot.id?' on':''),role:'row'},
    h('button',{type:'button',class:'sname',key:'s-'+s.lot.id,'aria-pressed':String(sel===s.lot.id),onclick:()=>pick(s.lot.id)},face(s),h('span',null,h('b',null,P.mark(s.lot.name,find)),find&&!find.test(s.lot.name)&&h('small',null,[s.food?.brand,s.food?.de].filter(Boolean).map((t,i)=>[i?', ':'',P.mark(t,find)])))),
    h('span',{class:'sq'},ib('minus',`Less ${s.lot.name}`,()=>change(s,-1),{key:'m-'+s.lot.id}),h('b',null,P.lotQty(s.q,s.lot)),ib('plus',`More ${s.lot.name}`,()=>change(s,1),{key:'p-'+s.lot.id})),
    h('span',{class:'sd'},['blocked','check'].includes(s.state)?h('span',{class:'dt '+(s.state==='check'?'check':'bad')},P.dshort(s.lot.date.d)):P.eaten(s.lot)||s.lot.date.d?P.until(s):null),h('span',{class:'sl'},P.LOC[s.lot.loc]),h('span',{class:'ss'},word&&h('em',{class:cls},word)));
}
let listEl=null,ctx=null;
const redrawCtx=()=>{ctx.replaceChildren(...context());const p=ctx.querySelector('[data-pane]');if(p)p.scrollTop=0};
function pick(id){sel=sel===id?null:id;for(const b of listEl.querySelectorAll('.sname')){const on=b.dataset.k==='s-'+sel;b.setAttribute('aria-pressed',String(on));b.parentElement.classList.toggle('on',on)}redrawCtx()}
const add=text=>Food.pickFood('Put in the pantry',f=>Food.openFood(f,{tab:'pantry'}),{text:typeof text==='string'?text:''});

function rows(){
  const all=data(),find=query?KN.matcher(query):null,of=TILES.find(t=>t[0]===filter)[2];
  const hit=all.filter(s=>(!find||find.test(s.lot.name,s.food?.brand,s.food?.de))),show=hit.filter(s=>of(s)&&(!loc||s.lot.loc===loc)&&(!dept||s.dep===dept)).sort(urgent);
  if(show.length)return show.map(s=>rowOf(s,find));
  const reset=()=>{filter='all';loc='';dept='';App.redraw()};
  const [text,...acts]=find?hit.length?[`“${query}” is not in this part of the pantry.`,btn(`Show ${hit.length} in the whole pantry`,reset,'main')]
      :[`“${query}” is not in your pantry.`,btn('Add it to the pantry',()=>add(query),'main'),btn('Put it on the shopping list',()=>run({t:'shop.add',items:[{name:query,foodId:null,q:null,u:null,aisle:'',need:[],src:'me'}]},{say:query+' is on the shopping list'}))]
    :[{soon:'Nothing expires in the next days.',old:'Nothing has expired.',low:'Nothing is running low.'}[loc||dept?'':filter]||'Nothing here with these filters.',btn('Show everything',reset)];
  return[h('div',{class:'nothing'},h('p',null,text),h('div',{class:'btns'},acts))];
}

// ---- beside the list ----
const uses=s=>s.batch||!P.eaten(s.lot)||s.state==='blocked'?[]:KN.suggest(P.st(),App.today(),{}).filter(x=>x.recipe.ing.some(i=>i.foodId&&i.foodId===s.lot.foodId||KN.normName(i.n)===KN.normName(s.lot.name))).map(x=>({...x,n:x.missing.filter(m=>['none','part'].includes(m.status)).length})).sort((a,b)=>a.n-b.n);
const dishRow=x=>h('a',{class:'dlink',href:'#cook/'+encodeURIComponent(x.recipe.id)},P.dish(x.recipe,'s'),h('span',null,h('b',null,x.recipe.name),h('small',null,x.recipe.total?x.recipe.total+' min · ':'',x.n?h('em',{class:'miss'},`${x.n} missing`):h('em',{class:'yes'},'All at home'))));
function context(){
  const all=data(),s=sel&&all.find(x=>x.lot.id===sel);if(!s)sel=null;
  return s?chosen(s):overview(all);
}
function chosen(s){
  const l=s.lot,f=s.food,eat=P.eaten(l),list=uses(s).slice(0,5),fact=(k,v,fn,word='Change')=>h('div',{class:'fact'},h('dt',null,k),h('dd',null,v),fn&&txt(word,fn,{'aria-label':`${word}: ${k}`}));
  const [word,cls]=STATE[s.state]||[];
  return[h('div',{class:'phead'},h('h2',null,'Selected'),ib('close','Close',()=>pick(l.id))),
    h('div',{class:'cbody','data-pane':'stock '+l.id},h('div',{class:'chead'},face(s),h('div',null,h('h3',null,l.name),h('p',{class:'soft'},(f&&P.foodSub(f))||s.dep))),
      word&&h('p',{class:'cnotice '+cls},s.state==='blocked'?'The use-by date has passed. Do not eat it. If the date is wrong, change it.':s.state==='check'?'The best-before date has passed. Look, smell and taste before you use it.':'Best used in the next days.'),
      h('dl',{class:'facts'},fact('Left',P.lotQty(s.q,l),()=>Pantry.part(s,'count')),(eat||l.date.d)&&fact(l.date.kind==='use_by'?'Use by':'Best before',l.date.d?P.dshort(l.date.d):'No date',()=>Pantry.dates(s)),fact('Place',P.LOC[l.loc],()=>Pantry.part(s,'move'),'Move'),
        s.batch?l.cooked&&fact('Cooked',P.dweek(l.cooked)):fact('Opened',l.opened?P.dshort(l.opened):'No',()=>run({t:'lot.edit',lotId:l.id,opened:l.opened?null:App.today()},{say:l.opened?'Marked as not opened':'Marked as opened today'}),l.opened?'Undo':'Open')),
      h('div',{class:'btns two'},eat&&s.state!=='blocked'&&btn('Log as eaten',()=>f&&!s.batch?Food.openFood(f,{lotId:l.id}):Diary.batchSheet(s),s.state==='check'?'':'main'),btn('Take out',()=>Pantry.part(s,'use')),btn('Throw away',()=>Pantry.part(s,'waste')),btn('All details',()=>Pantry.open(l.id))),
      !s.batch&&eat&&s.state!=='blocked'&&h('section',null,h('h3',null,'Cook with it'),list.length?h('div',{class:'dlinks'},list.map(dishRow)):h('p',{class:'soft'},'No recipe of yours uses it yet.')))];
}
function overview(all){
  const need=all.filter(s=>s.state in RANK).sort(urgent),low=all.filter(s=>s.low&&!(s.state in RANK)),soon=new Set(need.filter(s=>s.state!=='blocked'&&!s.batch).map(s=>s.lot.id));
  const seen=new Map();for(const s of need.filter(x=>soon.has(x.lot.id)))for(const x of uses(s).slice(0,3)){const y=seen.get(x.recipe.id);if(y)y.with.push(s.lot.name);else seen.set(x.recipe.id,{...x,with:[s.lot.name]})}
  const ideas=[...seen.values()].sort((a,b)=>b.with.length-a.with.length||a.n-b.n).slice(0,4);
  const open=Object.values(P.st().shop).filter(i=>!i.bought),on=s=>open.some(i=>i.foodId&&i.foodId===s.lot.foodId||KN.normName(i.name)===KN.normName(s.lot.name)),buy=low.filter(s=>!on(s));
  return[h('div',{class:'phead'},h('h2',null,'Worth a look')),h('div',{class:'cbody','data-pane':'stock'},
    h('section',null,h('h3',null,'Needs attention'),need.length?h('div',{class:'alist'},need.slice(0,5).map(s=>h('button',{type:'button',class:'arow',onclick:()=>pick(s.lot.id)},h('b',null,s.lot.name),h('span',null,P.until(s)))),need.length>5&&h('p',{class:'soft'},`and ${need.length-5} more`)):h('p',{class:'soft'},'Everything is well within its date.')),
    ideas.length>0&&h('section',null,h('h3',null,'Use it up'),h('div',{class:'dlinks'},ideas.map(x=>h('a',{class:'dlink',href:'#cook/'+encodeURIComponent(x.recipe.id)},P.dish(x.recipe,'s'),h('span',null,h('b',null,x.recipe.name),h('small',null,'uses '+P.list(x.with.slice(0,2)))))))),
    low.length>0&&h('section',null,h('h3',null,'Running low'),h('p',{class:'soft'},P.list(low.slice(0,6).map(s=>s.lot.name))+(low.length>6?` and ${low.length-6} more`:'')+'.'),
      buy.length?btn(`Add ${buy.length} to Shopping`,()=>run({t:'shop.add',items:buy.map(s=>({name:s.lot.name,foodId:s.lot.foodId||null,q:null,u:null,aisle:P.deptOf(s.lot),need:[],src:'me'}))},{say:`${buy.length} on the shopping list`}),'small'):h('p',{class:'soft'},'All of them are on your shopping list.')))];
}

window.Stock={
  show:v=>{filter=v;loc='';dept=''},data,urgent,
  render(){
    const all=data(),deps=[...new Set(all.map(s=>s.dep))].sort((a,b)=>a==='Cooked'?-1:b==='Cooked'?1:Depts.order(a,b));if(!deps.includes(dept))dept='';if(sel&&!all.some(s=>s.lot.id===sel))sel=null;
    listEl=h('div',{class:'pane slist','data-pane':'pantry',role:'rowgroup'});const draw=()=>{listEl.replaceChildren(...rows());App.paneTop('pantry')};
    const press=(box,b)=>{for(const x of box.children)x.setAttribute('aria-pressed',String(x===b))};
    const tiles=h('div',{class:'tiles',role:'group','aria-label':'Show'},TILES.map(([v,l,of,ic])=>{const n=all.filter(of).length;return h('button',{type:'button',class:'tile t-'+v+(n?'':' zero'),'aria-pressed':String(filter===v),key:'t-'+v,onclick:e=>{filter=v;press(tiles,e.currentTarget);draw()}},h('b',null,n),h('span',null,l))}));
    const places=h('div',{class:'fchips',role:'group','aria-label':'Place'},[['','Everywhere'],...['fridge','freezer','pantry'].map(l=>[l,P.LOC[l]])].map(([v,l])=>h('button',{type:'button',class:'fchip','aria-pressed':String(loc===v),key:'l-'+v,onclick:e=>{loc=v;press(places,e.currentTarget);draw()}},l)));
    const q=input({type:'search',placeholder:'Search the pantry','aria-label':'Search the pantry',value:query,key:'q',oninput:()=>{query=q.value.trim();draw()}});
    const cat=h('select',{class:'in','aria-label':'Category',key:'cat',onchange:()=>{dept=cat.value;draw()}},h('option',{value:''},'Every category'),deps.map(d=>h('option',{value:d},d)));cat.value=dept;
    listEl.replaceChildren(...rows());ctx=h('aside',{class:'panel ctx'},context());
    return{title:'Pantry',stands:true,head:[h('h1',null,'Pantry')],actions:[btn([icon('plus'),'Add item'],()=>add(),'main small',{key:'add'})],
      body:h('div',{class:'wcols'},h('div',{class:'side'},tiles,h('div',{class:'sbar'},P.search(q),places,cat),h('section',{class:'panel stable',role:'table','aria-label':'Your pantry'},h('div',{class:'srow shd',role:'row'},['Product','Quantity','Date','Place','Status'].map(t=>h('span',{role:'columnheader'},t))),listEl)),ctx)};
  },
  leave(){query='';filter='all';loc='';dept='';sel=null}
};
})();
