// Shared pieces: words, figures, rows, form controls. Every screen is built from these.
(function(){'use strict';
const {h,icon,today}=App;

const MEAL={breakfast:'Breakfast',lunch:'Lunch',dinner:'Dinner',snack:'Snack'};
const LOC={pantry:'Cupboard',fridge:'Fridge',freezer:'Freezer'};
const NUT={kcal:['Energy','kcal',0],fat:['Fat','g',1],sat:['of which saturates','g',1],carb:['Carbohydrate','g',1],sugar:['of which sugars','g',1],fibre:['Fibre','g',1],protein:['Protein','g',1],salt:['Salt','g',2]};
const MACROS=['kcal','protein','carb','fat'];
const SHORT={kcal:'kcal',protein:'Protein',carb:'Carbs',fat:'Fat'};

const st=()=>Store.state, prof=()=>Store.state.profile;
const num=x=>typeof x==='number'?x:null; // an answer can also be 'skip'
const track=()=>['none','macros','all'].includes(prof().track)?prof().track:'macros';

let generic=null;
const food=id=>!id?null:st().foods[id]||(generic||=new Map(KN.genericFoods().map(f=>[f.id,f]))).get(id)||null;
const foodByCode=code=>Object.values(st().foods).find(f=>f.code&&KN.sameCode(f.code,code))||null;

// ---- figures ----
const thin='\u202f';
const n0=(v,d)=>{const s=KN.fmt(v,d),[a,b]=s.split('.');return a.replace(/\B(?=(\d{3})+$)/g,thin)+(b?'.'+b:'')};
const nval=(k,v)=>k==='salt'&&v>0&&v<.01?'<0.01':n0(v,v>=100?0:NUT[k][2]);
const plural=(n,one,many)=>n===1?one:many||(/[^aeou]y$/.test(one)?one.slice(0,-1)+'ies':one+'s');
const UNIT={pc:['piece','pieces'],pack:['pack','packs'],portion:['portion','portions'],
  cup:['cup','cups'],clove:['clove','cloves'],can:['can','cans'],pinch:['pinch','pinches'],bunch:['bunch','bunches'],slice:['slice','slices']};
function qty(q,u,serving){ // "150 g", "1.2 kg", "2 pieces"
  if(q==null)return '';
  if(u==='g'&&q>=1000)return n0(q/1000,2)+' kg';
  if(u==='ml'&&q>=1000)return n0(q/1000,2)+' l';
  if(u==='portion'&&serving)return n0(q,2)+' '+plural(q,'serving');
  return n0(q,q<10?2:1)+' '+(UNIT[u]?UNIT[u][q===1?0:1]:u);
}
// Stock without a weight counts in pieces inside; what one of them is, a pack or a piece, was said, scanned or guessed.
// older stock carries no flag: several eggs counted there are eggs, not six cartons
const isPack=l=>l.unit==='pc'&&(l.pack??(Depts.unit(l.name)==='pack'&&!/^(eggs?|eier)$/i.test(l.name.trim())));
const guessed=l=>l.kind==='food'&&l.unit==='pc'&&(l.unitFrom?l.unitFrom==='guess':l.pack===undefined);
const lotUnit=l=>isPack(l)?'pack':l.unit;
const lotQty=(q,l,u=l.unit)=>qty(q,u===l.unit?lotUnit(l):u);
const eur=c=>'€'+thin+(c/100).toFixed(2).replace(/\B(?=(\d{3})+\.)/g,thin);
const fig=(v,u,atLeast)=>h('span',{class:'fig'},atLeast&&h('span',{class:'al'},'at least'),v,u&&h('small',null,' '+u));
const qfig=(q,u,serving)=>{const [a,...b]=qty(q,u,serving).split(' ');return a?fig(a,b.join(' ')):null};
// {v,known,total}: a sum that may contain unknown values
const partial=s=>s.v!==null&&s.known<s.total;
const sfig=(k,s)=>s.v===null?null:fig(nval(k,s.v),NUT[k][1],partial(s));
const asSum=n=>Object.fromEntries(KN.NKEYS.map(k=>[k,{v:n?.[k]??null,known:n?.[k]==null?0:1,total:1}]));
function gaps(sum,word='item'){ // "1 of 3 items without a value for salt"
  const keys=track()==='all'?KN.NKEYS:MACROS,by=new Map();
  for(const k of keys){const m=sum[k].total-sum[k].known;if(m>0)by.set(m,[...(by.get(m)||[]),k==='carb'?'carbs':NUT[k][0].replace('of which ','').toLowerCase()])}
  if(!by.size)return '';
  const [m,list]=[...by].sort((a,b)=>b[0]-a[0])[0],t=sum[keys[0]].total;
  return `${m} of ${t} ${plural(t,word)} without a value for ${list.length>4?list.length+' nutrients':P.list(list)}`;
}

// ---- dates ----
const D=(d,o)=>{const [y,m,x]=d.split('-').map(Number);return new Intl.DateTimeFormat('en-GB',o).format(new Date(y,m-1,x))};
const dshort=d=>D(d,d.slice(0,4)===today().slice(0,4)?{day:'numeric',month:'short'}:{day:'numeric',month:'short',year:'numeric'});
const dweek=d=>D(d,{weekday:'short',day:'numeric',month:'short'});
const dayName=d=>{const t=today();return d===t?'Today':d===KN.addDays(t,-1)?'Yesterday':d===KN.addDays(t,1)?'Tomorrow':null};
const dnear=d=>{const n=dayName(d);return n?n.toLowerCase():'on '+dweek(d)};
function status(s){ // date state in words and a symbol
  const {date}=s.lot,kind=date.kind==='use_by'?'Use by':'Best before';
  if(!date.d)return h('span',{class:'st'},'No date');
  if(s.state==='blocked')return h('span',{class:'st check'},icon('stop'),'Use by '+dshort(date.d)+' has passed');
  if(s.state==='check')return h('span',{class:'st check'},icon('alert'),'Best before '+dshort(date.d)+', please check');
  if(s.state==='soon'){const n=dayName(date.d);return h('span',{class:'st check'},icon('clock'),kind+' '+(n?n.toLowerCase():dweek(date.d)))}
  return h('span',{class:'st'},kind+' '+dshort(date.d));
}
// the same in one or two words, for a column
function until(s){
  const {date}=s.lot;if(!date.d)return h('span',{class:'soft'},'No date');
  const n=dayName(date.d),near=KN.addDays(today(),7),t=n&&n!=='Yesterday'?n:date.d>today()&&date.d<near?D(date.d,{weekday:'long'}):dshort(date.d);
  return s.state==='blocked'?h('span',{class:'dt bad'},'Expired '+dshort(date.d)):s.state==='check'?h('span',{class:'dt check'},'Best before '+dshort(date.d)):h('span',{class:'dt'+(s.state==='soon'?' check':'')},t);
}
const mealNow=()=>{const t=new Date().getHours()+new Date().getMinutes()/60;return t<10.5?'breakfast':t>=11&&t<14.5?'lunch':t>=17.5&&t<22?'dinner':'snack'};

// ---- panel and row ----
// a round pastel mark: a department (d-…) or a meal (m-…)
const disc=(key,kind='d')=>h('span',{class:'disc t-'+key},icon(kind+'-'+key));
const deptOf=(i,...names)=>{const f=food(i.foodId);return Depts.of(i.aisle||f?.aisle||'',i.name||i.n||'',f?.name,f?.de,...names)};
const deptDisc=d=>disc(Depts.key(d));
// the text with what the search found in it marked; find comes from KN.matcher
const mark=(text,find)=>{const out=[];let at=0;for(const [a,b] of find?.ranges(text)||[]){out.push(text.slice(at,a),h('mark',null,text.slice(a,b)));at=b}return at?[...out,text.slice(at)]:text};
// the photo of a recipe, or its drawing while it has none
const dish=(r,cls='',alt='')=>h('img',{class:'dish '+cls,src:Pictures.get(r.id)||Dishes.url(r),alt,decoding:'async',draggable:'false'});
const search=el=>h('div',{class:'searchbar'},icon('search'),el);
function panel(head,...rows){
  const kids=rows.flat(9).filter(Boolean);
  return h('section',{class:'panel'},head&&h('div',{class:'phead'},head.lead,h('h2',null,head.title),head.fig,head.action),
    kids.some(k=>k.classList?.contains('row'))&&kids.every(k=>k.classList?.contains('row'))?h('div',{class:'rows'},kids):kids);
}
function row({title,sub,fig,lead,onclick,href,after,done,key,label}){
  const inner=[lead,h('span',{class:'rt'},h('b',null,title),sub&&h('small',null,sub)),fig];
  return h('div',{class:'row'+(done?' done':'')},
    href?h('a',{class:'tap',href,key},inner):onclick?h('button',{type:'button',class:'tap',onclick,key,'aria-label':label},inner):h('div',{class:'still'},inner),after);
}
const btn=(text,onclick,cls='',p={})=>h('button',{type:'button',class:'btn '+cls,onclick,...p},text);
const txt=(text,onclick,p={})=>h('button',{type:'button',class:'txt',onclick,...p},p.icon&&icon(p.icon),text);
const ib=(name,label,onclick,p={})=>h('button',{type:'button',class:'ib','aria-label':label,onclick,...p},icon(name));
const empty=(text,...acts)=>h('div',{class:'pbody stack'},h('p',{class:'soft'},text),acts.length>0&&h('div',{class:'btns'},acts));
const warn=(text,cls='')=>h('div',{class:'warn '+cls},icon('alert'),h('div',null,text));

// ---- form controls ----
function field(label,input,extra){return h('label',{class:'field'},h('span',null,label,extra&&h('em',null,' '+extra)),input)}
const input=(p={})=>h('input',{class:'in',type:'text',autocomplete:'off',...p});
const numIn=(v,unit,p={})=>{const i=input({inputmode:'decimal',value:v==null?'':KN.fmt(v,3),...p});return Object.assign(h('div',{class:'unitin'+(unit.length>4?' long':'')},i,h('i',null,unit)),{input:i})};
let serial=0;
function choice({label,options,value,onchange,cls='',hide,multi}){
  const name='c'+(++serial);
  const box=h('div',{class:'choice '+cls},options.map(([v,t])=>{
    const i=h('input',{type:multi?'checkbox':'radio',name,checked:multi?value.includes(v):v===value,onchange:()=>{
      if(multi)api.value=options.map(o=>o[0]).filter((_,j)=>box.querySelectorAll('input')[j].checked);else api.value=v;
      onchange?.(api.value)}});
    return h('label',null,i,h('span',null,t))}));
  const api={value,el:h('fieldset',null,h('legend',{class:hide?'vh':null},label),box),
    set(v){api.value=v;box.querySelectorAll('input').forEach((i,j)=>i.checked=options[j][0]===v)}};
  return api;
}
// Units a food allows. base: g or ml
function unitsFor(f,{stock}={}){
  if(!f)return [['pc','piece'],['pack','pack'],['g','g'],['ml','ml']];
  const has=x=>x&&x.q>0,list=[[f.per,f.per]];
  if(has(f.serving)&&!stock)list.push(['portion','serving']);
  if(has(f.piece)||stock)list.push(['pc','piece']);
  if(has(f.pack)||stock)list.push(['pack','pack']);
  return list;
}
function resultLine(f,q,u){
  if(q==null)return 'Enter an amount.';
  const b=KN.toBase(f,q,u),name=qty(q,u,true),size=b&&!['g','ml'].includes(u)?` (${qty(KN.fmt(b.q,1)*1,b.u)})`:'';
  if(!f)return name;
  const n=KN.nutrients(f,q,u);
  if(track()==='none')return name+size;
  const bits=[n.kcal!==null&&nval('kcal',n.kcal)+' kcal',n.protein!==null&&nval('protein',n.protein)+' g protein'].filter(Boolean);
  return `${name}${size}: ${bits.length?bits.join(', '):'no values known'}`;
}
// Value, unit buttons and a line that says what it comes to. The line keeps its height, so nothing jumps.
function amount({food:f,q,u,units,label='Amount',result,onchange}){
  units=units||unitsFor(f);
  if(!units.some(x=>x[0]===u)){u=units[0][0]}
  const line=h('p',{class:'result','aria-live':'polite'});
  let touched=false;
  const start=x=>['g','ml'].includes(x)?(f?.serving?.u===x&&f.serving.q)||100:1;
  const i=input({class:'in',inputmode:'decimal',value:q==null?'':KN.fmt(q,3),oninput:()=>{touched=true;upd()},onfocus:()=>setTimeout(()=>i.select(),0),'aria-label':label});
  const c=choice({label:'Unit',hide:true,options:units,value:u,onchange:v=>{if(!touched)i.value=KN.fmt(v===u&&q!=null?q:start(v),3);upd()}});
  const get=()=>{const v=KN.parseNum(i.value);return v>0?{q:v,u:c.value}:null};
  function upd(){const g=get();i.setAttribute('aria-invalid',i.value.trim()!==''&&!g);
    const r=(result||((q,u)=>resultLine(f,q,u)))(g?.q??null,c.value);line.replaceChildren(...[r].flat());onchange?.(g)}
  const el=h('div',null,h('span',{class:'lab','aria-hidden':'true'},label),h('div',{class:'amount'},i,c.el),line);
  upd();
  return{el,get,input:i,update:upd,set(q2,u2){q=q2;touched=false;if(u2&&units.some(x=>x[0]===u2)){u=u2;c.set(u2)}i.value=KN.fmt(q2,3);upd()}};
}
function dateForm(date){
  const d=input({type:'date',value:date?.d||'','aria-label':'Date'});
  const c=choice({label:'Date on the pack',options:[['unknown','No date'],['best_before','Best before'],['use_by','Use by']],value:date?.kind||'unknown',onchange:v=>{sync();if(v!=='unknown'){d.focus();try{d.showPicker?.()}catch{}}}});
  const sync=()=>{d.disabled=c.value==='unknown'};sync();
  return{el:h('div',{class:'stack'},c.el,d),input:d,
    get(){return c.value==='unknown'||!d.value?{kind:'unknown',d:null}:{kind:c.value,d:d.value}},
    ok:()=>c.value==='unknown'||!!d.value};
}
const place=(value,onchange,label='Where')=>choice({label,options:Object.entries(LOC),value,onchange});
function stepper({value,min=1,max=99,step=1,label,onchange}){
  const o=h('output',{'aria-live':'polite'},KN.fmt(value,2));
  const set=v=>{api.value=Math.min(max,Math.max(min,v));o.textContent=KN.fmt(api.value,2);dn.disabled=api.value<=min;up.disabled=api.value>=max;onchange?.(api.value)};
  const dn=ib('minus','Less: '+label,()=>set(api.value-step)),up=ib('plus','More: '+label,()=>set(api.value+step));
  dn.disabled=value<=min;
  const api={value,set,el:h('div',{class:'stepper',role:'group','aria-label':label},dn,o,up)};
  return api;
}
const aislePick=v=>{const list=[...new Set([...Depts.NAMES,...Object.values(st().shop).map(i=>Depts.of(i.aisle)),v])].filter(Boolean);
  const s=h('select',{class:'in'},h('option',{value:''},'Other'),list.map(a=>h('option',{value:a},a)));s.value=v||'';return s};

// ---- nutrition label ----
// cols: [{head, sum}] where sum[k]={v,known,total}; also used for one food per 100 g
function label(cols,{keys=KN.NKEYS,unknown='No value',targets}={}){
  const many=cols.length>1; // then the unit stands once, in the first column
  const cell=(k,s)=>s.v===null?h('td',{class:'none'},cols.length>1?'–':unknown)
    :h('td',null,partial(s)&&h('span',{class:'al'},'at least'),nval(k,s.v),many?null:h('small',null,' '+NUT[k][1]));
  const tg=targets&&Object.keys(targets).length?targets:null;
  return h('table',{class:'label'},
    (cols.length>1||cols[0].head)&&h('thead',null,h('tr',null,h('th',{scope:'col'},h('span',{class:'vh'},'Nutrient')),cols.map(c=>h('th',{scope:'col'},c.head)),tg&&h('th',{scope:'col'},'Own value'))),
    h('tbody',null,keys.map(k=>h('tr',{class:NUT[k][0].startsWith('of')?'sub':null},h('th',{scope:'row'},NUT[k][0],many&&h('span',{class:'soft'},' '+NUT[k][1])),cols.map(c=>cell(k,c.sum[k])),tg&&h('td',null,tg[k]!=null?[nval(k,tg[k]),h('small',null,' '+NUT[k][1])]:'')))));
}
const strip=(sum,plain)=>h('dl',{class:'strip'},MACROS.map(k=>h('div',null,h('dt',null,SHORT[k]),h('dd',null,!plain&&h('span',{class:'al'},partial(sum[k])?'at least':''),sum[k].v===null?'–':[nval(k,sum[k].v),k!=='kcal'&&h('small',null,' g')]))));

const sourceLine=f=>f.src?.p==='off'?`Open Food Facts, read ${dshort(KN.ymd(f.src.at))}${f.edited?', corrected by you':''}`
  :f.src?.p==='usda'?'USDA SR28, average values for the raw food':`Entered by you ${dshort(KN.ymd(f.src?.at||f.at||Date.now()))}`;
const foodSub=f=>[f.brand,f.pack&&qty(f.pack.q,f.pack.u)].filter(Boolean).join(', ')||(f.kind==='generic'?'Basic food':f.kind==='own'?'Own food':'');
const list=(arr)=>arr.length<2?arr.join(''):arr.slice(0,-1).join(', ')+' and '+arr.at(-1);

async function shareText(title,text){
  if(window.HOST){App.toast(await HOST.ask('copy',text).then(()=>'Copied',()=>'Copying is not possible in this view'));return}
  if(navigator.share){try{await navigator.share({title,text});return}catch(e){if(e.name==='AbortError')return}}
  try{await navigator.clipboard.writeText(text);App.toast('Copied')}catch{App.toast('Sharing is not possible in this browser')}
}
async function saveFile(name,text){ // share sheet on phones, download elsewhere; true when it was handed over
  if(window.HOST)return HOST.ask('save',{name,text}).then(()=>true,e=>{if(e.code!=='declined')App.toast('Saving a file is not possible in this view');return false});
  const file=new File([text],name,{type:'application/json'});
  if(matchMedia('(pointer:coarse)').matches&&navigator.canShare?.({files:[file]})){
    try{await navigator.share({files:[file],title:name});return true}catch(e){if(e.name==='AbortError')return false}
  }
  const url=URL.createObjectURL(file),a=h('a',{href:url,download:name});document.body.append(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);return true;
}

// the meal of Morrow's plan that this recipe was planned for, when it is not logged yet: "<day>.<meal>"
const slotFor=(d,meal,recipeId)=>recipeId&&(window.HOST?.plan||[]).find(x=>x.d===d&&x.meal===meal&&x.recipeId===recipeId&&!Object.values(st().diary).some(e=>e.slot===x.slot))?.slot||null;
// ---- what a dish needs, against the pantry and the shopping list ----
// lack: what is missing, one entry an ingredient: {ing, short: {q,u}|null, on: lines of the list for it, todo: what the list does not have yet
// (0 = all of it is there, null = no amount known), basket: ticked}
function lack(recipe,n){
  const open=Object.values(st().shop).filter(i=>!i.bought),miss=KN.missing(st(),recipe,n,today());
  const list=miss.filter(m=>m.short||m.status==='none').map(m=>{
    const f=food(m.ing.foodId),want=m.short||m.need,on=open.filter(i=>m.ing.foodId&&i.foodId?i.foodId===m.ing.foodId:KN.normName(i.name)===KN.normName(m.ing.n));
    const sum=want?on.map(i=>i.q==null?null:Food.conv(f,i.q,i.u,want.u)):[null];
    const todo=!on.length?want?.q??null:sum.includes(null)?0:Math.max(0,+(want.q-sum.reduce((a,b)=>a+b,0)).toFixed(3));
    return{ing:m.ing,short:want,on,todo,basket:on.length>0&&on.every(i=>i.checked)}});
  return{miss,list,todo:list.filter(m=>m.todo!==0)};
}
const lackItems=(todo,need)=>todo.map(m=>({name:m.ing.n,foodId:m.ing.foodId,q:m.todo,u:m.short?.u||'pc',aisle:deptOf(m.ing),need,src:'recipe'}));
// several dishes as one, so that two of them do not both count on the same pack
function together(list){ // [{r, n}]
  const by=new Map();
  for(const {r,n} of list)for(const i of KN.scale(r,n).ing){const k=(i.foodId||KN.normName(i.n))+'|'+(KN.anyUnit(i.u||'pc')||i.u),x=by.get(k);if(x&&x.q!==null&&i.q!==null)x.q=+(x.q+i.q).toFixed(3);else by.set(x?k+by.size:k,{...i})}
  return{serves:1,name:'',ing:[...by.values()]};
}
// kitchen towels and soap are in the pantry like everything else, but nobody eats them
const eaten=l=>l.kind==='batch'||deptOf(l)!=='Household & care';
window.P={eaten,lack,lackItems,together,slotFor,disc,deptOf,deptDisc,mark,dish,search,MEAL,LOC,NUT,MACROS,SHORT,st,prof,num,track,food,foodByCode,n0,nval,plural,qty,isPack,guessed,lotUnit,lotQty,eur,fig,qfig,sfig,asSum,partial,gaps,D,dshort,dweek,dayName,dnear,status,until,mealNow,
  panel,row,btn,txt,ib,empty,warn,field,input,numIn,choice,unitsFor,resultLine,amount,dateForm,place,stepper,aislePick,label,strip,sourceLine,foodSub,list,shareText,saveFile};
})();
