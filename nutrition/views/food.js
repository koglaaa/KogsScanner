// One food: look it up, confirm it, correct it, then eat it, store it, list it or add it to a recipe.
(function(){'use strict';
const {h,icon,sheet,run,toast,closeAll}=App;
const {btn,txt,ib,row,field,input,numIn,choice,amount,label,warn}=P;

// amount q of unit `from` in the unit a stock is counted in, or null
function conv(f,q,from,to){
  if(from===to||KN.anyUnit(from)===KN.anyUnit(to))return q;
  if(from==='pack'&&to==='pc')return f?.pack?(f.pack.u==='pc'?q*f.pack.q:null):q;
  const a=KN.toBase(f,q,from),one=KN.toBase(f,1,to);
  return a&&one&&a.u===one.u&&one.q>0?a.q/one.q:null;
}
function lastUsed(f){
  const e=Object.values(P.st().diary).filter(e=>e.foodId===f.id&&e.q).sort((a,b)=>b.at-a.at)[0];
  if(e)return{q:e.q,u:e.u};
  const has=x=>x&&x.q>0;
  return has(f.serving)?{q:1,u:'portion'}:has(f.piece)?{q:1,u:'pc'}:{q:100,u:f.per};
}
// one portion of what is in stock: a serving, else a piece, else 100 g; never more than there is
function onePortion(f,s){
  const fits=(q,u)=>{const x=conv(f,q,u,s.lot.unit);return x===null?null:x<=s.q+.001?{q,u}:{q:s.q,u:s.lot.unit}},has=x=>x&&x.q>0;
  const known=has(f.serving)&&fits(1,'portion')||has(f.piece)&&fits(1,'pc')||s.lot.unit==='pc'&&{q:Math.min(1,s.q),u:P.lotUnit(s.lot)};
  return known||{q:Math.min(100,s.q),u:s.lot.unit,guess:true};
}
// what logging does to the stock, in one sentence
const stockAfter=(s,x)=>!s?'The pantry stays as it is.':x===null||x>s.q+.001?'':x>=s.q-.001?`Uses up the last of it (${P.LOC[s.lot.loc].toLowerCase()}).`:`Leaves ${P.lotQty(+(s.q-x).toFixed(2),s.lot)} in the ${P.LOC[s.lot.loc].toLowerCase()}.`;
const lotLine=s=>[P.LOC[s.lot.loc],P.lotQty(s.q,s.lot)+' left',s.lot.date.d&&(s.lot.date.kind==='use_by'?'use by ':'best before ')+P.dshort(s.lot.date.d)].filter(Boolean).join(', ');
const stockText=f=>{
  const a=KN.available(P.st(),{foodId:f.id,name:f.name},App.today());
  if(!a.lots.length)return 'None at home';
  const places=[...new Set(a.lots.map(s=>P.LOC[s.lot.loc].toLowerCase()))];
  return `At home: ${P.qty(a.q,a.u)}, ${P.list(places)}`;
};

// ---- scan or type a barcode ----
// ctx: {meal,d} from Today, {recipe(food,q,u)} from a recipe, {pick(food)} when only a food is wanted, after()
async function openCode(code,ctx={}){
  ctx={...ctx,ask:true}; // a scanned pack may be one of the standard items
  const c=KN.checkCode(code);
  if(!c.ok){toast(c.reason);return false}
  const known=P.foodByCode(c.code);
  if(known){openFood(known,ctx);return true}
  if(c.internal){
    openForm({code:c.code,ctx,intro:'This is a shop’s own code, for example for goods weighed in the shop. No database knows it, so enter the food from the label. The number is kept.'});
    return true;
  }
  const s=sheet({title:'Barcode '+c.code,onclose:ctx.onclose,body:h('p',{class:'soft',role:'status'},'Looking it up in Open Food Facts…')});
  const go=async()=>{
    const r=await App.off.lookup(c.code);
    if(!s.open)return;
    if(r.kind==='found')return confirmNew(s,r.food,r.warnings,ctx);
    if(r.kind==='not_found'){fillForm(s,{code:c.code,ctx,title:'New product',intro:'This product is not in Open Food Facts. Enter it from the label. The barcode is kept.'});return}
    const off=r.kind==='offline';
    s.body(h('div',{class:'stack'},warn(r.say?r.say:off?'There is no connection. This product is not saved on this device yet.':r.kind==='invalid'?r.reason:'Open Food Facts is not reachable at the moment. The product may well be in it.'),
      h('p',{class:'soft'},'Try again, or enter the values from the label now.')));
    const again=btn('Search again',async()=>{again.disabled=true;again.textContent='Trying…';await go()},'main');
    s.foot(h('div',{class:'btns'},btn('Type in the values',()=>fillForm(s,{code:c.code,ctx,title:'New product'})),again));
    if(!off&&r.retryAfter){let n=Math.min(60,r.retryAfter);again.disabled=true;
      const tick=()=>{if(!s.open||!again.isConnected)return;if(n<=0){again.disabled=false;again.textContent='Try again';return}again.textContent=`Try again in ${n} s`;n--;setTimeout(tick,1000)};tick()}
  };
  go();return true;
}

function facts(f,warnings=[],titled){
  return h('div',{class:'stack'},
    warnings.map(w=>warn(w)),
    label([{head:titled?null:'per 100 '+f.per,sum:P.asSum(f.n)}]),
    h('p',{class:'note'},'Allergens: '+(f.allergens?f.allergens.join(', '):'not known, see the pack')),
    h('p',{class:'note'},'Source: ',f.src?.p==='off'&&/^https:\/\//.test(f.src.url)?h('a',{href:f.src.url,target:'_blank',rel:'noopener noreferrer'},P.sourceLine(f)):P.sourceLine(f)));
}
const nameSub=f=>[f.brand,f.pack&&P.qty(f.pack.q,f.pack.u)].filter(Boolean).join(', ');

function confirmNew(s,f,warnings,ctx){
  s.tall(false);  s.title(f.name,nameSub(f));
  s.body(h('div',{class:'stack'},h('p',null,'First time here. Compare it with the pack once.'),facts(f,warnings)));
  s.foot(h('div',{class:'btns'},btn('Correct values',()=>fillForm(s,{food:f,ctx,title:'Correct values',warnings})),
    btn('Values are right',()=>{const r=run({t:'food.save',food:f},{sheet:s});if(r)showFood(s,P.food(r.id),ctx)},'main')));
}

// ---- known food: actions first, facts below ----
function openFood(f,ctx={}){
  const s=sheet({title:f.name,tall:true,onclose:ctx.onclose});
  showFood(s,f,ctx);return s;
}
function showFood(s,f,ctx){
  if(ctx.ask){ctx={...ctx,ask:false};const c=standardsLike(f);if(c.length)return askStandard(s,f,c,ctx)}
  if(ctx.pick){s.close();ctx.pick(f,ctx.linked);return}
  s.tall(true);s.title(f.name,P.foodSub(f));
  const forms={eat:()=>eatForm(s,f,ctx),pantry:()=>stockForm(s,f,ctx),list:()=>listForm(s,f,ctx),recipe:()=>recipeForm(s,f,ctx)};
  const box=h('div');
  const show=k=>{const x=forms[k]();box.replaceChildren(x.el);s.foot(x.foot)};
  const tabs=choice({label:'What to do',hide:true,cls:'tabs',value:ctx.recipe?'recipe':ctx.tab||'eat',
    options:[ctx.recipe&&['recipe','To recipe'],['eat','Eat'],['pantry','To pantry'],['list','To shopping']].filter(Boolean),onchange:show});
  s.body(h('div',{class:'stack'},tabs.el,box,
    h('div',{class:'sect'},h('h3',null,'Values per 100 '+f.per),facts(f,[],true)),
    h('div',{class:'btns'},btn('Correct values',()=>openForm({food:f,ctx:{back:true,onclose:()=>{const n=P.food(f.id);if(n&&s.open)showFood(s,n,ctx);else s.close()}}})),
      btn(f.fav?'Remove from favourites':'Add to favourites',e=>{const on=!P.food(f.id)?.fav;if(run({t:'food.fav',foodId:f.id,fav:on})){f={...f,fav:on};e.target.textContent=on?'Remove from favourites':'Add to favourites'}}))));
  show(tabs.value);
}
// ---- is this pack one of the things the receipts already know by another name? ----
const NOT='kogsnutrition-notmine'; // answers "No", so the same question comes only once
const said=()=>{try{return JSON.parse(localStorage.getItem(NOT))||{}}catch{return {}}};
function standardsLike(f){
  if(Object.values(P.st().marks||{}).some(m=>m.foodId===f.id))return [];
  const no=said()[f.id]||[];
  return KN.standardFor(P.st(),f).filter(x=>!no.includes(x.key)).slice(0,3);
}
function askStandard(s,f,list,ctx){
  const one=list.length===1,on=()=>showFood(s,P.food(f.id)||f,ctx);
  const yes=x=>{if(run({t:'mark.link',name:x.name,foodId:f.id},{say:'Linked. The values are now stored for good.',sheet:s})){ctx.linked=true;on()}};
  const no=()=>{try{localStorage.setItem(NOT,JSON.stringify({...said(),[f.id]:[...said()[f.id]||[],...list.map(x=>x.key)]}))}catch{}on()};
  s.tall(false);s.title(f.name,P.foodSub(f));
  const line=x=>x.times===1?`Bought ${P.dnear(x.last)}`:`Bought ${x.times} times, last ${P.dnear(x.last)}`;
  s.body(h('div',{class:'stack'},h('p',{class:'lead'},one?`Is this your “${list[0].name}”?`:'Is this your …?'),
    one?h('p',{class:'soft'},line(list[0])):h('div',{class:'answers'},list.map(x=>h('button',{type:'button',class:'ans',onclick:()=>yes(x)},h('span',null,x.name,h('small',null,line(x)))))),
    h('p',{class:'note'},'The name is from your receipts. Once linked, every receipt brings the values along.')));
  s.foot(h('div',{class:'btns'},btn('No, another product',no),one&&btn('Yes, link it',()=>yes(list[0]),'main')));
}
const finish=ctx=>{closeAll();ctx.after?.()};

function eatForm(s,f,ctx){
  const today=App.today(),d=ctx.d||App.day(),from=ctx.lotId&&KN.stock(P.st(),today).find(x=>x.lot.id===ctx.lotId),last=from?onePortion(f,from):lastUsed(f);
  const after=h('p',{class:'note','aria-live':'polite'}),tell=()=>{const g=a?.get(),lot=lots.find(x=>x.lot.id===sel.value);after.textContent=lot?g?stockAfter(lot,conv(f,g.q,g.u,lot.lot.unit)):'':stockAfter(null)};
  let a=null;
  const lots=KN.available(P.st(),{foodId:f.id,name:f.name},today).lots.filter(x=>x.lot.kind==='food');
  const sel=h('select',{class:'in',onchange:()=>{auto=false;tell()}},lots.map(x=>h('option',{value:x.lot.id},lotLine(x))),h('option',{value:''},'Not from the pantry'));
  let auto=!ctx.lotId;if(ctx.lotId)sel.value=ctx.lotId;
  const units=P.unitsFor(f);
  for(const x of lots)if(x.lot.unit==='pc'&&!units.some(u=>u[0]===P.lotUnit(x.lot)))units.push([P.lotUnit(x.lot),P.isPack(x.lot)?'pack':'piece']);
  const main=btn('Log as eaten',()=>{
    const g=a.get();if(!g){s.error('Enter an amount above 0.');a.input.focus();return}
    const lot=lots.find(x=>x.lot.id===sel.value);
    if(lot){
      const need=conv(f,g.q,g.u,lot.lot.unit);
      if(need===null){s.error(`This stock is counted in ${lot.lot.unit==='pc'?'pieces':lot.lot.unit}. Use that unit, or choose “Not from the pantry”.`);return}
      if(need>lot.q+.001){s.error(`Only ${P.lotQty(lot.q,lot.lot)} left there. Lower the amount or choose “Not from the pantry”.`);return}
    }
    if(run({t:'diary.add',d,meal:meal.value,foodId:f.id,q:g.q,u:g.u,...(lot&&{lotId:lot.lot.id})},{say:`Added to ${P.MEAL[meal.value].toLowerCase()}`,sheet:s}))finish(ctx);
  },'main');
  a=amount({food:f,units,q:last.q,u:last.u,onchange:g=>{
    if(auto){const fit=g&&lots.find(x=>{const n=conv(f,g.q,g.u,x.lot.unit);return n!==null&&n<=x.q+.001});sel.value=fit?fit.lot.id:''}
    tell();
  }});
  tell();
  const meal=choice({label:'Meal'+(d===today?'':', '+P.dweek(d)),options:Object.entries(P.MEAL),value:ctx.meal||P.mealNow()});
  return{el:h('div',{class:'stack'},a.el,last.guess&&h('p',{class:'note'},'No portion size is saved for this food. You can enter one serving under “Correct values”.'),meal.el,lots.length?h('div',null,field('Take it from',sel),after):h('p',{class:'note'},'None at home, so only the diary changes.')),foot:main};
}
function stockForm(s,f,ctx){
  const last=Object.values(P.st().lots).filter(l=>l.foodId===f.id).sort((a,b)=>b.at-a.at)[0];
  const a=amount({food:f,units:P.unitsFor(f,{stock:true}),q:1,u:f.kind==='generic'&&!f.pack?f.per:'pack',result:(q,u)=>{
    if(q===null)return 'Enter an amount.';
    const b=KN.toBase(f,q,u);return b&&u!==b.u?`${P.qty(q,u)} = ${P.qty(b.q,b.u)}`:b?P.qty(q,u):`${P.qty(q,u)}, counted without a weight`}});
  if(f.kind==='generic'&&!f.pack)a.set(500,f.per);
  const loc=P.place(last?.loc||Depts.place(Depts.of(f.aisle,f.name,f.de))),date=P.dateForm(null);
  return{el:h('div',{class:'stack'},h('p',{class:'soft'},stockText(f)),a.el,loc.el,date.el),
    foot:btn('Put in the pantry',()=>{
      const g=a.get();if(!g)return s.error('Enter an amount above 0.');
      if(!date.ok())return s.error('Choose the date, or “No date”.');
      if(run({t:'lot.add',foodId:f.id,q:g.q,u:g.u,loc:loc.value,date:date.get(),bought:App.today()},{say:'Added to pantry',sheet:s}))finish(ctx);
    },'main')};
}
function listForm(s,f,ctx){
  const a=amount({food:f,units:P.unitsFor(f,{stock:true}),q:1,u:'pack',result:q=>q===null?'Enter an amount.':stockText(f)});
  const aisle=P.aislePick(Depts.of(f.aisle,f.name,f.de));
  return{el:h('div',{class:'stack'},a.el,field('Department',aisle)),
    foot:btn('Put on the shopping list',()=>{
      const g=a.get();if(!g)return s.error('Enter an amount above 0.');
      if(run({t:'shop.add',items:[{name:f.name,foodId:f.id,q:g.q,u:g.u,aisle:aisle.value,need:[],src:'me'}]},{say:'Added to the shopping list',sheet:s}))finish(ctx);
    },'main')};
}
function recipeForm(s,f,ctx){
  const a=amount({food:f,q:100,u:f.per});
  return{el:a.el,foot:btn('Add to the recipe',()=>{const g=a.get();if(!g)return s.error('Enter an amount above 0.');closeAll();ctx.recipe(f,g.q,g.u)},'main')};
}

// ---- enter or correct a food ----
function openForm(o){
  const s=sheet({title:'',tall:true,onclose:o.ctx?.onclose});
  fillForm(s,{title:o.food?'Correct values':'New food',...o});return s;
}
function fillForm(s,{food:f,code,ctx={},title,intro,preset='',warnings=[]}){
  const old=f||{},c=code||old.code||null;s.tall(true);
  s.title(title,c?'Barcode '+c:'');
  const name=input({value:old.name||preset,autocapitalize:'sentences'}),brand=input({value:old.brand||''});
  const pack=input({value:old.pack?`${KN.fmt(old.pack.q)} ${old.pack.u}`:'',placeholder:'500 g'});
  const per=choice({label:'Values on the label are per',options:[['g','100 g'],['ml','100 ml']],value:old.per||'g',onchange:v=>[serv,piece].forEach(x=>x.querySelector('i').textContent=v)});
  const n={};for(const k of KN.NKEYS)n[k]=numIn(old.n?.[k],P.NUT[k][1]);
  const serv=numIn(old.serving?.q,old.per||'g'),piece=numIn(old.piece?.q,old.per||'g');
  const aisle=P.aislePick(Depts.of(old.aisle,old.name,old.de));
  const bad=(i,t)=>{i.setAttribute('aria-invalid','true');s.error(t);i.focus();return null};
  const save=()=>{
    s.box.querySelectorAll('[aria-invalid]').forEach(i=>i.removeAttribute('aria-invalid'));s.error('');
    if(!name.value.trim())return bad(name,'Enter a name.');
    const packed=pack.value.trim()?KN.parseQty(pack.value):null;
    if(pack.value.trim()&&!packed)return bad(pack,'Write the pack size like “500 g”, “1 l” or “6 x 0,5 l”.');
    const vals={};
    for(const k of KN.NKEYS){
      const i=n[k].input,v=i.value.trim()===''?null:KN.parseNum(i.value);
      if(i.value.trim()!==''&&v===null)return bad(i,`${P.NUT[k][0]}: enter a number, or leave it empty.`);
      if(v>(k==='kcal'?950:100))return bad(i,`${P.NUT[k][0]}: that is more than is possible per 100 ${per.value}.`);
      vals[k]=v;
    }
    const size=x=>{const t=x.input.value.trim();if(!t)return null;const v=KN.parseNum(t);return v>0?{q:v,u:per.value}:undefined};
    const sv=size(serv),pc=size(piece);
    if(sv===undefined)return bad(serv.input,'Enter a number, or leave it empty.');
    if(pc===undefined)return bad(piece.input,'Enter a number, or leave it empty.');
    const food={...old,kind:f?old.kind:'own',name:name.value.trim(),brand:brand.value.trim(),code:c,per:per.value,n:vals,pack:packed,serving:sv,piece:pc,aisle:aisle.value,edited:!!f&&old.kind!=='own'};
    const r=run({t:'food.save',food},{sheet:s,say:f&&P.food(f.id)?'Saved':null});
    if(!r)return;
    if(ctx.back)return s.close();
    showFood(s,P.food(r.id),ctx);
  };
  s.body(h('form',{class:'stack',novalidate:true,onsubmit:e=>{e.preventDefault();save()}},
    intro&&h('p',null,intro),warnings.map(w=>warn(w)),
    field('Name',name),h('div',{class:'two'},field('Brand',brand,'optional'),field('Pack size',pack,'optional')),
    per.el,
    h('p',{class:'note'},'Leave a value empty if the label does not show it.'),
    h('div',{class:'two'},KN.NKEYS.map(k=>field(P.NUT[k][0],n[k]))),
    h('div',{class:'two'},field('One serving',serv,'optional'),field('One piece',piece,'optional')),
    field('Department in the shop',aisle),
    f&&P.st().foods[f.id]&&h('div',null,btn('Delete this food',()=>{if(run({t:'food.del',foodId:f.id},{say:f.name+' deleted',sheet:s}))closeAll()},'red')),
    h('button',{type:'submit',hidden:true})));
  s.foot(btn('Save food',save,'main'));
}

// ---- pick a food by name: saved ones and basic foods at once, the online search only on request ----
function finder({ctx,start,pick,own,placeholder='Name of a food'}){
  const q=input({type:'search',placeholder,enterkeyhint:'search','aria-label':'Search for a food',autocapitalize:'off'});
  const out=h('div');
  // a basic food has a German name too; it is shown, so that one sees why it was found
  const foodRow=(f,find)=>row({title:P.mark(f.name,find),sub:[f.de&&[P.mark(f.de,find),', '],P.mark(P.foodSub(f),find)],fig:f.n.kcal!==null&&P.track()!=='none'?P.fig(P.nval('kcal',f.n.kcal),'kcal/100 '+f.per):null,onclick:()=>pick(f)});
  const show=()=>{
    const t=q.value.trim();
    if(!t){out.replaceChildren(...[start()].flat(9).filter(Boolean));return}
    const digits=/^[\d\s-]{8,}$/.test(t);
    const list=digits?[]:KN.searchLocal(P.st(),t,12);
    const find=digits?null:KN.matcher(t),mine=digits?[]:own?.(t,find)||[];
    out.replaceChildren(digits||mine.length||list.length?'':h('p',{class:'soft'},`Nothing saved matches “${t}”.`),h('div',{class:'rows'},mine,list.map(f=>foodRow(f,find)),
      row({title:digits?'Look up barcode '+t.replace(/\D/g,''):`Search Open Food Facts for “${t}”`,sub:digits?null:'Sends only this word',lead:icon('search'),onclick:()=>submit()}),
      !digits&&row({title:`Enter “${t}” yourself`,sub:'From the label or a rough estimate',lead:icon('plus'),onclick:()=>openForm({food:null,ctx,intro:null,preset:t})})));
  };
  async function submit(){
    const t=q.value.trim();if(!t)return;
    if(/^[\d\s-]{8,}$/.test(t)){openCode(t.replace(/\D/g,''),ctx);return}
    out.replaceChildren(h('p',{class:'soft',role:'status'},'Searching Open Food Facts…'));
    const r=await App.off.search(t);
    if(q.value.trim()!==t||!out.isConnected)return;
    const msg=r.kind==='found'?null:r.kind==='not_found'?`Nothing found for “${t}”.`:r.say?r.say+' Saved foods and basic foods are found here.':r.kind==='offline'?'There is no connection. Saved foods and basic foods can still be found.':r.kind==='invalid'?r.reason:'Open Food Facts is not reachable at the moment. Try again in a minute.';
    const online=(r.foods||[]).map(f=>P.foodByCode(f.code)||f);
    out.replaceChildren(msg?h('p',{class:'soft'},msg):'',h('div',{class:'rows'},online.map(f=>row({title:f.name,sub:P.foodSub(f),fig:f.n.kcal!==null&&P.track()!=='none'?P.fig(P.nval('kcal',f.n.kcal),'kcal/100 '+f.per):null,
      onclick:()=>P.st().foods[f.id]?pick(f):openNew(f,ctx,pick)})),
      row({title:'Enter it yourself',lead:icon('plus'),onclick:()=>openForm({ctx,preset:t})})));
  }
  q.addEventListener('input',show);
  const el=h('form',{class:'line',onsubmit:e=>{e.preventDefault();q.blur();submit()}},q,h('button',{type:'submit',class:'btn','aria-label':'Search'},icon('search')));
  show();
  return{form:el,out,input:q,show};
}
function openNew(f,ctx,pick){ // a search hit that is not saved yet
  const s=sheet({title:f.name,tall:true});confirmNew(s,f,[],ctx);
}
const recent=(n=8)=>{
  const seen=new Map(),s=P.st();
  for(const e of Object.values(s.diary))if(e.foodId)seen.set(e.foodId,Math.max(seen.get(e.foodId)||0,e.at));
  for(const f of Object.values(s.foods))if(!seen.has(f.id)&&f.kind!=='generic')seen.set(f.id,f.at);
  return [...seen].sort((a,b)=>b[1]-a[1]).map(x=>s.foods[x[0]]).filter(Boolean).slice(0,n);
};
// pickFood: a sheet that ends with one food
// with the camera on top when a pack is at hand
function pickFood(title,pick,{scan,sub,text}={}){
  let cam=null;const s=sheet({title,sub,tall:true,onclose:()=>cam?.destroy()});
  const ctx={pick:(f,linked)=>{closeTo(s);pick(f,linked)}};
  const f=finder({ctx,pick:ctx.pick,start:()=>{const l=recent(12);return l.length?h('div',{class:'rows'},l.map(x=>row({title:x.name,sub:P.foodSub(x),onclick:()=>ctx.pick(x)}))):h('p',{class:'soft'},'Type a name, or at least 8 digits of a barcode.')}});
  if(!scan){
    s.body(h('div',{class:'stack'},f.form,f.out));f.input.focus();if(text){f.input.value=text;f.show()}
    s.foot(btn([icon('scan'),'Scan the barcode'],()=>{s.close();pickFood(title,pick,{scan:true,sub})}));return;
  }
  const box=h('section',{class:'stage','aria-label':'Camera'}),msg=h('p',{role:'alert',class:'warn err',hidden:true});
  s.body(h('div',{class:'stack'},box,msg,f.form,f.out));
  cam=Scanner.mount(box,{busy:()=>App.topSheet()!==s,onCode:code=>openCode(code,ctx),
    onMessage:t=>{msg.hidden=!t;msg.replaceChildren(...(t?[icon('alert'),h('div',null,t)]:[]))}});
  cam.start(true);
}
const closeTo=s=>{while(App.sheets&&s.open){App.topSheet().close()}};

window.Food={conv,openCode,openFood,openForm,openNew,finder,pickFood,recent,lotLine,stockText,lastUsed,stockAfter};
})();
