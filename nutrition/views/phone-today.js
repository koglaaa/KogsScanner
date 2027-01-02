// Today on the phone: one screen with the figures of the day, water and the four meals. The week page (phone-week.js)
// uses the same reading of a meal and the same sheets, so a meal behaves the same in both places.
(function(){'use strict';
const {h,icon,sheet,run,go,toast}=App;
const {btn,row,field,input,numIn,choice,stepper}=P;
const enc=encodeURIComponent,MAIN=KN.MEALS;
const word=m=>P.MEAL[m].toLowerCase();

// drawings that are not in the icon list of the page
const svg=(body,cls='ico')=>{const x=document.createElement('span');x.className=cls;x.setAttribute('aria-hidden','true');x.innerHTML=body;return x};
const line=d=>`<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>`;
const calendar=()=>svg(line('M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v11.5a1.5 1.5 0 0 1-1.5 1.5H5a1.5 1.5 0 0 1-1.5-1.5V7A1.5 1.5 0 0 1 5 5.5zM3.5 10h17M8 3.5v4M16 3.5v4'),'pt-svg');
const cutlery=()=>svg(line('M6 3.5v5a2.5 2.5 0 0 0 5 0v-5M8.500 3.500v17M17.500 20.500V3.500c-2.2 1.3-3.5 3.8-3.500 7.500v3h3.500'),'pt-svg');
// a glass, w wide and from t down, in a 32 by 32 field, filled to two thirds (the drawing of the overview)
const glass=(w,t)=>{const l=16-w/2,k=w*.12,y=t+(29-t)*.34,at=v=>k*(v-t)/(29-t);
  return svg(`<svg viewBox="0 0 32 32" width="30" height="30"><path d="M${l+at(y)} ${y}H${32-l-at(y)}L${32-l-k} 29H${l+k}Z" fill="currentColor" opacity=".38"/><path d="M${l} ${t}H${32-l}L${32-l-k} 29H${l+k}Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`,'pt-glass')};

// ---- reading a meal ----
const recipeOf=x=>x?.recipeId&&P.st().recipes[x.recipeId]||null;
const portionsOf=(x,r)=>x.portions||P.num(P.prof().household)||r.serves||1;
const minutes=m=>m?m>=60?`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`:`${m} min`:null;
const isOut=x=>x.kind==='out'||x.kind==='takeaway';
const toCook=x=>x.kind==='cook'&&!x.done&&!x.ok&&!!recipeOf(x);
const needOf=x=>{const r=recipeOf(x);return P.lack(r,portionsOf(x,r))};
const batchesAll=()=>KN.stock(P.st(),App.today()).filter(s=>s.lot.kind==='batch'&&s.state!=='blocked'&&s.q>0);
const photoOf=(d,m)=>window.Photos?.list?.('meal',p=>p.d===d&&p.meal===m)[0]||null;
// {d, m, plan: what is planned and not logged yet, entries: what was eaten, state}
function info(d,m,day){
  const today=App.today(),entries=(day||KN.day(P.st(),d)).meals[m],plan=Diary.planOf(d,m),at=Plan.at(d,m);
  const x=plan[0]||null,skipped=!x&&at?.kind==='none';
  let state='empty',need=null;
  if(x&&d>=today){
    if(x.ok)state='eaten';
    else if(isOut(x))state='out';
    else if(toCook(x)){need=needOf(x);state=need.list.length?'missing':d===today?'ready':'planned'}
    else state=x.kind==='left'||x.done?'left':'planned';
  }else if(entries.length)state='eaten';
  else if(x)state=x.ok?'eaten':isOut(x)?'out':'unlogged';
  else if(skipped)state='skip';
  return{d,m,plan,entries,x,at,need,skipped,state,count:plan.length+entries.length};
}
// the line under the name: meal first, then what matters in this state
function subOf(i){
  const {x,state,entries,m,d}=i,r=recipeOf(x),out=[P.MEAL[m]],sum=KN.sumN(entries.map(e=>e.n)).kcal;
  if(state==='empty')return d<App.today()?'Nothing logged':'Nothing planned';
  if(state==='skip')return i.at?.name==='Food provided'?'Food provided':'Skipped';
  if(state==='eaten'){
    if(entries.length&&sum.v!==null&&P.track()!=='none')out.push((P.partial(sum)?'≥ ':'')+P.nval('kcal',sum.v)+' kcal');
    else out.push(x?.ok&&!entries.length?'Eaten, not logged':'Eaten');
  }else if(state==='out')out.push(x.kind==='takeaway'?'Takeaway':'Eating out',x.t);
  else if(state==='unlogged')out.push('Nothing logged');
  else if(state==='left')out.push(x.t,x.done&&x.kind==='cook'?'Cooked':'Leftovers');
  else out.push(x.t,x.kind==='quick'?'Quick meal':minutes(r?.total));
  if(i.count>1)out.push(`+${i.count-1} more`);
  return out.filter(Boolean).join(' · ');
}
const nameOf=i=>i.state==='empty'||i.state==='skip'?P.MEAL[i.m]:i.plan[0]&&(i.state!=='eaten'||!i.entries.length)?i.plan[0].name:i.entries[0].name;
function picOf(i){
  const shot=photoOf(i.d,i.m),card=shot&&i.state!=='empty'&&i.state!=='skip'&&Photos.card(shot.id);
  if(card)return h('img',{class:'pt-pic',src:card,alt:'',decoding:'async'});
  const e=i.entries[0],r=i.state==='empty'||i.state==='skip'?null:recipeOf(i.x)||e&&recipeOf({recipeId:e.recipeId||P.st().lots[e.lotId]?.recipeId});
  if(r)return P.dish(r,'pt-pic');
  if(i.state==='out')return h('span',{class:'pt-pic pt-disc t-'+i.m},cutlery());
  return h('span',{class:'pt-pic pt-disc t-'+i.m},icon('m-'+i.m));
}
const missWord=n=>n.todo.length?`${n.list.length} missing`:'On your list';
// the row of one meal, for Today and the week. trail: the one thing that can be done from the row itself
function mealRow(i,cls,key){
  const {d,m,x,state}=i,future=d>App.today(),name=nameOf(i),sub=subOf(i);
  let trail=null;
  if(state==='empty')trail=h('button',{type:'button',class:'pt-trail pt-add',key:key+'-add','aria-label':future?`Plan ${word(m)}`:`Add food to ${word(m)}`,onclick:()=>future?pickRecipe(d,m):Diary.addSheet(d,m)},icon('plus'));
  else if(state==='missing')trail=h('button',{type:'button',class:'pt-trail pt-miss',key:key+'-miss','aria-label':`${i.need.list.length} ingredients missing for ${name}${i.need.todo.length?'':', all on your list'}`,onclick:()=>missingSheet(x)},i.need.todo.length?h('span',null,icon('shopping'),missWord(i.need)):h('span',{class:'on',title:'On your list'},icon('shopping'),icon('check')));
  else if(state==='ready')trail=h('a',{class:'pt-trail pt-go',key:key+'-go',href:`#cook/${enc(x.recipeId)}/go`,'aria-label':'Start cooking '+name},h('span',null,'Cook'));
  else if(state==='eaten')trail=h('span',{class:'pt-trail pt-done',role:'img','aria-label':'Eaten'},icon('check'));
  return h('div',{class:`pt-meal s-${state} ${cls||''}`},
    h('button',{type:'button',class:'pt-open',key,onclick:()=>open(i.d,i.m)},picOf(i),h('span',{class:'pt-text'},h('b',null,name),h('small',null,sub))),trail);
}

// not through Plan.set: there a time of day would take the place of the operation's name
const setPlan=(d,meal,{t,...x},say)=>run({t:'plan.set',d,meal,...x,time:t},{say});
// ---- what can be done with a meal ----
const top=(text,run_,cls='main')=>({text,run:run_,cls});
function menu(title,sub,first,items,more){
  let s;
  const all=items.filter(Boolean),rest=(more||[]).filter(Boolean);
  if(rest.length)all.push({icon:'more',text:'More options',key:'pt-more',run:()=>Phone.actions(title,sub,rest)});
  s=Phone.actions(title,sub,all,first&&btn(first.text,()=>{s.close();first.run()},first.cls+' pt-first',{key:'pt-first','data-once':true}));
  return s;
}
function open(d,m){
  const i=info(d,m);
  if(i.count>1)return manySheet(i);
  if(i.x&&(i.state!=='eaten'||!i.entries.length))return planMenu(i);
  if(i.entries.length)return entryMenu(i,i.entries[0]);
  return emptyMenu(i);
}
const whenOf=(d,m)=>`${P.MEAL[m]}, ${P.dayName(d)||P.dweek(d)}`;
const add=(d,m)=>d<=App.today()&&{icon:'plus',text:'Add food',key:'pt-addfood',run:()=>Diary.addSheet(d,m)};
const viewRecipe=id=>P.st().recipes[id]&&{icon:'cook',text:'View recipe',key:'pt-recipe',run:()=>go('#cook/'+enc(id))};
function photo(i,title,recipeId){
  const had=photoOf(i.d,i.m);
  return i.d<=App.today()&&window.PhotoSheet&&{icon:'camera',text:had?'Change meal photo':'Photograph meal',key:'pt-photo',
    run:()=>window.PhotoSheet?.open?.({kind:'meal',ref:recipeId||null,title,d:i.d,meal:i.m,slot:i.x?.slot,has:had?.id||false})};
}
const skip=(d,m)=>({icon:'stop',text:'Skip this meal',key:'pt-skip',run:()=>setPlan(d,m,{kind:'none',t:Plan.at(d,m)?.t},`${P.MEAL[m]} skipped`)});
const eatOut=(d,m,x)=>({icon:'d-drinks',text:x&&isOut(x)?'Change where you eat':'Eating out',key:'pt-out',run:()=>outSheet(d,m)});
const leftovers=(d,m)=>({icon:'pot',text:'Use leftovers',key:'pt-left',run:()=>leftSheet(d,m)});
const remove=(d,m)=>({icon:'close',text:'Remove from the plan',red:true,key:'pt-remove',run:()=>setPlan(d,m,{kind:'empty'},`${P.MEAL[m]} is free again`)});
function logIt(x){
  const lot=!recipeOf(x)&&x.kind==='left'&&batchesAll().find(s=>s.lot.id===x.batch);
  if(lot)return run({t:'diary.add',d:x.d,meal:x.meal,slot:x.slot,lotId:lot.lot.id,q:1,u:'portion'},{say:`Added to ${word(x.meal)}, 1 portion taken from the pantry`});
  return Diary.logPlanned(x);
}
function planMenu(i){
  const {d,m,x}=i,today=App.today(),r=recipeOf(x),past=d<today,cook=toCook(x),need=cook&&!past?needOf(x):null;
  const log=d<=today&&{icon:'check',text:x.ok?Diary.logWord(x):'Log as eaten',key:'pt-log',run:()=>logIt(x)};
  const view=viewRecipe(x.recipeId),start=cook&&!past&&{icon:'pot',text:'Start cooking',key:'pt-start',run:()=>go(`#cook/${enc(x.recipeId)}/go`)};
  const swap=!past&&{icon:'sync',text:'Replace meal',key:'pt-replace',run:()=>pickRecipe(d,m)};
  const move=!past&&!x.ok&&{icon:'right',text:'Move to another day',key:'pt-move',run:()=>moveSheet(d,m)};
  const portions=!past&&r&&!x.ok&&{icon:'copy',text:'Change portions',sub:P.qty(portionsOf(x,r),'portion'),key:'pt-portions',run:()=>portionSheet(x)};
  const miss=need?.list.length&&{icon:'alert',text:'View missing ingredients',key:'pt-viewmiss',run:()=>missingSheet(x)};
  // the one thing most likely wanted now stands on top
  let first=null,short=[];
  if(past){first=log&&top(log.text,log.run);short=[view,add(d,m),photo(i,x.name,x.recipeId)]}
  else if(need?.todo.length){first=top(`Add ${need.todo.length} to Shopping`,()=>addMissing(need,r));short=[miss,view,d===today&&start,swap]}
  else if(cook&&d===today){first=top('Start cooking',start.run);short=[view,log,swap,portions]}
  else if(d===today&&log){first=top(log.text,log.run);short=[view,swap,photo(i,x.name,x.recipeId),move]}
  else if(view){first=top('View recipe',view.run);short=[miss,swap,move,portions]}
  else{first=top('Choose a recipe instead',()=>pickRecipe(d,m));short=[leftovers(d,m),isOut(x)&&eatOut(d,m,x),move]}
  const shown=new Set(short.filter(Boolean).map(a=>a.key));
  if(first)for(const a of [log,view,start,swap])if(a&&a.text===first.text)shown.add(a.key);
  if(first?.text==='Choose a recipe instead')shown.add('pt-replace');
  const rest=[miss,view,start,log,add(d,m),swap,portions,move,!past&&leftovers(d,m),photo(i,x.name,x.recipeId),!past&&eatOut(d,m,x),!past&&skip(d,m),!past&&remove(d,m)]
    .filter(a=>a&&!shown.has(a.key));
  return menu(x.name,[whenOf(d,m),x.t,i.state==='missing'?`${i.need.list.length} ingredients missing`:null].filter(Boolean).join(' · '),first,short,rest);
}
function entryMenu(i,e){
  const {d,m}=i,rid=e.recipeId||P.st().lots[e.lotId]?.recipeId,kcal=e.n.kcal;
  return menu(e.name,[whenOf(d,m),kcal!==null&&P.track()!=='none'?P.nval('kcal',kcal)+' kcal':null].filter(Boolean).join(' · '),
    top('Change amount or delete',()=>Diary.entrySheet(e.id)),[viewRecipe(rid),add(d,m),photo(i,e.name,rid)]);
}
function emptyMenu(i){
  const {d,m,skipped}=i,today=App.today(),past=d<today;
  const plan={icon:'cook',text:'Plan a recipe',key:'pt-plan',run:()=>pickRecipe(d,m)};
  const first=skipped?top('Do not skip',()=>setPlan(d,m,{kind:'empty',t:Plan.at(d,m)?.t},`${P.MEAL[m]} is free again`))
    :d<=today?top('Add food',()=>Diary.addSheet(d,m)):top('Plan a recipe',plan.run);
  const items=skipped?[add(d,m),!past&&plan,photo(i,P.MEAL[m])]
    :[d<=today&&!past&&plan,!past&&leftovers(d,m),!past&&eatOut(d,m),!past&&skip(d,m),past&&photo(i,P.MEAL[m])];
  return menu(whenOf(d,m),skipped?'Skipped':past?'Nothing logged':'Nothing planned',first,items);
}
// several things in one meal: each can be reached from here
function manySheet(i){
  const {d,m,plan,entries}=i,s=sheet({title:P.MEAL[m],sub:P.dayName(d)||P.dweek(d)});
  const then=f=>()=>{s.close();f()};
  s.body(h('div',{class:'rows'},
    plan.map(x=>row({title:x.name,sub:Diary.stateText(x),lead:recipeOf(x)?P.dish(recipeOf(x),'pt-thumb'):P.disc(m,'m'),onclick:then(()=>planMenu({...i,x,plan:[x],state:info(d,m).state})),key:'pt-x-'+x.slot})),
    entries.map(e=>row({title:e.name,sub:e.q?P.qty(e.q,e.u,!!e.foodId):e.note||'Quick entry',lead:P.disc(m,'m'),fig:P.track()==='none'?null:e.n.kcal===null?P.fig('–','kcal'):P.fig(P.nval('kcal',e.n.kcal),'kcal'),onclick:then(()=>entryMenu(i,e)),key:'pt-e-'+e.id}))));
  const shot=photo(i,nameOf(i));
  s.foot(h('div',{class:'btns'},d<=App.today()?btn('Add food',then(()=>Diary.addSheet(d,m)),'main'):btn('Plan a recipe',then(()=>pickRecipe(d,m)),'main'),shot&&btn(shot.text,then(shot.run))));
}

// ---- missing ingredients ----
const addMissing=(need,r)=>run({t:'shop.add',items:P.lackItems(need.todo,[r.name])},{say:`${need.todo.length} on the shopping list`});
function missingList(list){
  return h('div',{class:'rows'},list.map(m=>row({title:m.ing.n,sub:m.basket?'In the basket':m.on.length?m.todo===0?'On your list':'Partly on your list':'Not on your list',fig:m.short?P.qfig(m.short.q,m.short.u):null})));
}
function missingSheet(x){
  const r=recipeOf(x);if(!r)return;
  const need=needOf(x),s=sheet({title:'Missing for '+x.name,sub:whenOf(x.d,x.meal)});
  s.body(need.list.length?missingList(need.list):h('p',{class:'soft'},'Everything is at home.'));
  s.foot(need.todo.length?btn(`Add ${need.todo.length} to Shopping`,()=>{if(addMissing(need,r))s.close()},'main',{'data-once':true,key:'pt-shop'})
    :h('a',{class:'btn main pt-wide',href:'#shopping',key:'pt-shop'},'Open Shopping'));
}

// ---- change the plan ----
// the same meal with something changed: what was cooked for it stays tied to it
const keep=(x,change)=>({kind:x.kind,recipeId:x.recipeId,name:x.name,portions:x.portions,batch:x.batch,cook:x.cook,t:x.t,...change});
function portionSheet(x){
  const r=recipeOf(x),s=sheet({title:'Portions',sub:x.name}),note=h('p',{class:'result','aria-live':'polite'});
  const upd=()=>{const n=P.lack(r,n_.value).list.length;note.textContent=!toCook(x)?'':n?`${n} ${P.plural(n,'ingredient')} missing for ${P.qty(n_.value,'portion')}`:`Everything is at home for ${P.qty(n_.value,'portion')}`};
  const n_=stepper({value:portionsOf(x,r),min:1,label:'portions',onchange:()=>upd()});upd();
  s.body(h('div',{class:'stack'},h('div',{class:'pt-center'},n_.el),note));
  s.foot(btn('Save portions',()=>{if(setPlan(x.d,x.meal,keep(x,{portions:n_.value}),`${P.qty(n_.value,'portion')} planned`))s.close()},'main'));
}
function outSheet(d,m){
  const old=Plan.at(d,m),cal=Plan.day(d)?.cal?.[0]?.name||'',s=sheet({title:'Eating out',sub:whenOf(d,m)});
  const name=input({value:old&&isOut(old)?old.name:'',placeholder:cal||'Where or what (optional)',autocapitalize:'sentences'});
  const save=()=>{if(setPlan(d,m,{kind:'out',name:name.value.trim()||cal||'Eating out',t:old?.t},`${P.MEAL[m]}: eating out`))s.close()};
  s.body(h('form',{onsubmit:e=>{e.preventDefault();save()}},field('Name',name)));
  s.foot(btn('Mark eating out',save,'main'));
}
function leftSheet(d,m){
  const s=sheet({title:'Leftovers',sub:'For '+whenOf(d,m)}),list=batchesAll();
  const pick=b=>{
    const l=b.lot,old=Plan.at(d,m),from=Plan.list().find(x=>x.kind==='cook'&&x.recipeId===l.recipeId&&x.d===l.cooked&&x.batch);
    if(setPlan(d,m,{kind:'left',recipeId:l.recipeId&&P.st().recipes[l.recipeId]?l.recipeId:null,name:l.name,portions:1,batch:from?.batch||l.id,cook:l.cooked,t:old?.t},`Leftovers planned for ${word(m)}`))s.close();
  };
  s.body(list.length?h('div',{class:'rows'},list.map(b=>row({title:b.lot.name,sub:[`${P.qty(b.q,'portion')} left`,P.LOC[b.lot.loc],b.lot.cooked&&'cooked '+P.dnear(b.lot.cooked)].filter(Boolean).join(' · '),
    lead:P.st().recipes[b.lot.recipeId]?P.dish(P.st().recipes[b.lot.recipeId],'pt-thumb'):P.disc(m,'m'),onclick:()=>pick(b),key:'pt-lot-'+b.lot.id})))
    :h('p',{class:'soft'},'No cooked portions in the pantry.'));
}
let query='';
function pickRecipe(d,m){
  const s=sheet({title:'Choose a recipe',sub:whenOf(d,m),tall:true,onclose:()=>{query=''}}),out=h('div');
  const all=KN.suggest(P.st(),App.today(),{}),left=batchesAll().length;
  const use=r=>{const old=Plan.at(d,m),n=old?.portions||P.num(P.prof().household)||1;
    if(setPlan(d,m,{kind:'cook',recipeId:r.id,portions:n,t:old?.t},`${r.name} planned for ${word(m)}`))s.close()};
  const show=()=>{
    const find=KN.matcher(query),list=all.filter(x=>!query.trim()||find.test(x.recipe.name,...x.recipe.ing.map(i=>i.n)));
    out.replaceChildren(list.length?h('div',{class:'rows'},list.map(x=>{
      const r=x.recipe,n=x.missing.filter(y=>y.short||y.status==='none').length;
      return row({title:P.mark(r.name,query.trim()?find:null),lead:P.dish(r,'pt-thumb'),key:'pt-r-'+r.id,onclick:()=>use(r),
        sub:h('span',null,[minutes(r.total),x.soon?'Use soon':null].filter(Boolean).join(' · ')+(r.total||x.soon?' · ':''),n?h('span',{class:'check'},`${n} missing`):'All at home')});
    }))
      :h('p',{class:'soft'},all.length?`No recipe matches “${query.trim()}”.`:'No recipes yet. Add some under Cook.'));
  };
  const q=input({type:'search',value:query,placeholder:'Search recipes and ingredients','aria-label':'Search recipes',key:'pt-q',oninput:()=>{query=q.value;show()}});
  show();
  s.body(h('div',{class:'stack'},q,left>0&&btn([icon('pot'),'Use leftovers'],()=>{s.close();leftSheet(d,m)},'',{key:'pt-pickleft'}),out));
}
function moveSheet(d,m){
  const x=Plan.at(d,m);if(!x)return;
  const today=App.today(),days=Array.from({length:8},(_,n)=>KN.addDays(today,n));
  const s=sheet({title:'Move '+x.name,sub:'From '+whenOf(d,m)});
  let to=d>=today&&d<=days.at(-1)?d:today;
  const there=h('p',{class:'result','aria-live':'polite'}),go_=btn('',()=>{
    if(to===d&&meal.value===m)return s.error('Choose another day or meal.');
    if(Plan.move(`${d}.${m}`,`${to}.${meal.value}`,`Moved to ${whenOf(to,meal.value)}`))s.close()},'main',{'data-once':true,key:'pt-domove'});
  const upd=()=>{
    const o=Plan.at(to,meal.value),taken=o&&o.kind!=='empty'&&!(to===d&&meal.value===m),name=o?.kind==='none'?'the skipped meal':o?.name;
    there.textContent=x.kind==='left'&&x.cook&&to<x.cook?`This is before it is cooked (${P.dweek(x.cook)}).`:taken?`${name} moves to ${whenOf(d,m)}.`:'';
    go_.textContent=taken?'Swap the two meals':'Move meal';s.error('');
    for(const b of chips.children)b.setAttribute('aria-pressed',String(b.dataset.d===to));
  };
  const chips=h('div',{class:'pt-days',role:'group','aria-label':'Day'},days.map(x_=>h('button',{type:'button','data-d':x_,key:'pt-to-'+x_,onclick:()=>{to=x_;upd()}},h('small',null,x_===today?'Today':P.D(x_,{weekday:'short'})),h('b',null,String(+x_.slice(8))))));
  const meal=choice({label:'Meal',options:Object.entries(P.MEAL),value:m,onchange:()=>upd()});
  s.body(h('div',{class:'stack'},chips,meal.el,there));s.foot(go_);upd();
}

// ---- nutrition ----
// what is still to come of the plan, one portion for me; meals without values are counted apart
function planned(d){
  const list=d<App.today()?[]:Diary.planOf(d).filter(x=>!x.ok),known=[];
  for(const x of list){
    const r=recipeOf(x),lot=x.kind==='left'&&batchesAll().find(s=>s.lot.recipeId===x.recipeId&&s.lot.n?.kcal!=null);
    const n=lot?lot.lot.n:r?KN.recipePortion(P.st(),r).partial:null;
    if(n)known.push(Object.fromEntries(KN.NKEYS.map(k=>[k,lot?n[k]??null:n[k]?.v??null])));
  }
  const sum=KN.sumN(known);
  return{sum,dark:list.length-known.filter(n=>n.kcal!==null).length};
}
function bar(k,log,plan,goal){
  const full=goal||Math.max(1,(log||0)+(plan||0)),a=Math.min(100,(log||0)/full*100),b=Math.min(100-a,(plan||0)/full*100);
  return h('span',{class:'pt-bar',role:'img','aria-label':`${P.NUT[k][0]}: ${log===null?'nothing':P.nval(k,log)} eaten, ${plan===null?'nothing':P.nval(k,plan)} planned${goal?', target '+P.nval(k,goal):''}`},
    h('i',{style:`width:${a}%`}),h('i',{class:'plan',style:`width:${b}%`}));
}
function scanFood(d){
  const m=P.mealNow();
  App.scanFor={d,meal:m,mode:'food',label:'Adding to '+word(m),back:'#today'};go('#scan');
}
function nutrition(d,day){
  const today=App.today(),future=d>today,tg=P.prof().targets||{},plan=planned(d).sum,count=notes(d);
  const note=count>0&&h('button',{type:'button',class:'pt-notes',key:'pt-notes',onclick:notesSheet},`${count} ${P.plural(count,'note')}`);
  const scan=!future&&h('button',{type:'button',class:'pt-scan',key:'pt-scan',onclick:()=>scanFood(d)},'Scan food');
  if(P.track()==='none')return h('section',{class:'pt-nut','aria-label':'What was eaten'},h('div',{class:'pt-ntop'},h('p',{class:'pt-kc'},h('b',null,String(day.sum.kcal.total)),h('small',null,P.plural(day.sum.kcal.total,'entry logged','entries logged'))),note,scan));
  const k=day.sum.kcal,main=future?plan.kcal.v:k.v,partial=!future&&P.partial(k);
  const under=[tg.kcal?`of ${P.nval('kcal',tg.kcal)} kcal`:'kcal',future?'planned':'eaten'].join(' ');
  return h('section',{class:'pt-nut','aria-label':'Nutrition'},
    h('button',{type:'button',class:'pt-cover',key:'pt-nut','aria-label':'Nutrition details and targets',onclick:()=>nutritionSheet(d)}),
    h('div',{class:'pt-ntop'},h('p',{class:'pt-kc'},h('b',null,(partial?'≥ ':'')+(main===null?'–':P.nval('kcal',main))),h('small',null,under)),note,scan),
    bar('kcal',k.v,plan.kcal.v,tg.kcal),
    h('dl',null,P.MACROS.slice(1).map(n=>{const s=day.sum[n],v=future?plan[n].v:s.v;
      return h('div',null,h('dt',null,P.SHORT[n]),h('dd',null,h('b',null,(!future&&P.partial(s)?'≥ ':'')+(v===null?'–':P.nval(n,v))),h('small',null,tg[n]?` / ${P.nval(n,tg[n])} g`:' g')),h('dd',{class:'pt-b'},bar(n,s.v,plan[n].v,tg[n])))})));
}
function nutritionSheet(d){
  const day=KN.day(P.st(),d),p=planned(d),today=App.today(),keys=P.track()==='all'?KN.NKEYS:P.MACROS,s=sheet({title:'Nutrition',sub:P.dayName(d)||P.dweek(d)});
  const cols=[d<=today&&{head:'Eaten',sum:day.sum},d>=today&&{head:'Planned',sum:p.sum}].filter(Boolean);
  const gaps=[d<=today&&P.gaps(day.sum),p.dark>0&&`${p.dark} planned ${P.plural(p.dark,'meal')} without values.`,d>=today&&'Planned values are estimates from the recipes and do not count as eaten.'].filter(Boolean);
  s.body(h('div',{class:'stack'},P.label(cols,{keys,targets:P.prof().targets,unknown:'–'}),gaps.map(t=>h('p',{class:'note'},t))));
  s.foot(btn(Object.keys(P.prof().targets||{}).length?'Change targets':'Set targets',()=>{s.close();go('#more/values')}));
}

// ---- hints: a small count, the text in a sheet ----
const soonItems=()=>{const use=P.prof().uses,off=P.st().hints.soon?.until;
  return Array.isArray(use)&&!use.includes('pantry')||off&&App.today()<off?[]:KN.stock(P.st(),App.today()).filter(s=>s.state==='soon'||s.state==='check')};
const notes=d=>d===App.today()?Diary.hintBody().length+(soonItems().length?1:0):0;
let notesShow=null;
function notesSheet(){
  const s=sheet({title:'Worth a look',onclose:()=>{notesShow=null}});
  notesShow=()=>{
    const soon=soonItems(),rows=[...Diary.hintBody(),soon.length&&row({title:`Use up soon: ${soon.length} ${P.plural(soon.length,'item')}`,sub:P.list(soon.slice(0,3).map(x=>x.lot.name)),lead:icon('clock'),href:'#pantry',key:'pt-soon',
      after:P.ib('close','Hide “Use up soon” for two days',()=>run({t:'hint.dismiss',key:'soon',until:KN.addDays(App.today(),2)},{say:'Hidden for two days'}))})].filter(Boolean);
    s.body(rows.length?h('div',{class:'rows'},rows):h('p',{class:'soft'},'Nothing to look at.'));
  };
  notesShow();
}

// ---- water ----
const litre=ml=>(ml/1000).toFixed(2);
let waterShow=null;
function water(d){
  const w=Plan.water(d),last=w.list.at(-1),pct=Math.min(100,w.ml/w.target*100);
  const cup=(ml,text,pic,key)=>h('button',{type:'button',class:'pt-cup',key,onclick:()=>Plan.drink(d,ml),'aria-label':`${text}, add ${ml} ml`},pic,h('span',null,h('b',null,text),h('small',null,ml+' ml')));
  return h('section',{class:'pt-card pt-water','aria-label':'Water'},
    h('div',{class:'pt-chead'},h('h2',null,'Water'),h('p',null,h('b',null,litre(w.ml)),` of ${litre(w.target)} L`),
      h('button',{type:'button',class:'txt',key:'pt-undo',disabled:!last,'aria-label':last?`Undo the last ${last.ml} ml`:'Nothing to undo',onclick:()=>Plan.undoWater(d)},'Undo')),
    h('div',{class:'pt-wbar',role:'progressbar','aria-label':'Water','aria-valuemin':'0','aria-valuemax':String(w.target),'aria-valuenow':String(Math.min(w.ml,w.target))},h('i',{style:`width:${pct}%`})),
    h('div',{class:'pt-cups'},cup(w.glasses[0],'Small',glass(15,9),'pt-w-s'),cup(w.glasses[1],'Large',glass(20,3),'pt-w-l'),
      h('button',{type:'button',class:'pt-cup pt-other',key:'pt-w-other',onclick:()=>waterSheet(d)},h('b',null,'Other'))));
}
function waterSheet(d){
  const w0=Plan.water(d),s=sheet({title:'Water',sub:P.dayName(d)||P.dweek(d),onclose:()=>{waterShow=null}});
  const own=numIn(null,'ml'),goal=numIn(w0.target,'ml'),small=numIn(w0.glasses[0],'ml'),large=numIn(w0.glasses[1],'ml'),list=h('div'),num=x=>KN.parseNum(x.input.value);
  const addOwn=()=>{const v=num(own);if(!(v>0&&v<=5000))return s.error('Enter an amount from 1 to 5,000 ml.');s.error('');own.input.value='';Plan.drink(d,v,`${v} ml added`)};
  const save=()=>{const t=num(goal),a=num(small),b=num(large);
    if(!(t>=250&&t<=10000))return s.error('Enter a target from 250 to 10,000 ml.');
    if(!(a>0&&a<=5000&&b>0&&b<=5000))return s.error('Enter glass sizes from 1 to 5,000 ml.');
    if(run({t:'profile.save',profile:{waterTarget:t,glassS:a,glassL:b}},{say:'Water settings saved'}))s.close()};
  waterShow=()=>{const w=Plan.water(d);
    list.replaceChildren(h('p',null,h('b',null,litre(w.ml)+' L'),` of ${litre(w.target)} L`),
      w.list.length?h('div',{class:'rows'},[...w.list].reverse().map(x=>row({title:x.ml+' ml',sub:new Date(x.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),after:P.ib('close',`Remove ${x.ml} ml`,()=>run({t:'water.del',waterId:x.id},{undo:false}))}))):h('p',{class:'soft'},'Nothing yet.'))};
  waterShow();
  s.body(h('div',{class:'stack'},h('div',{class:'line pt-own'},field('Own amount',own),btn('Add',addOwn,'main',{key:'pt-ownadd'})),list,
    h('div',{class:'stack pt-set'},field('Target a day',goal),h('div',{class:'two'},field('Small glass',small),field('Large glass',large)))));
  s.foot(btn('Save target and glasses',save,'',{key:'pt-savew'}));
}
// a day to come has no water: what has to be ready for it stands there, in the same place and size
function prepare(d){
  const list=Diary.planOf(d),cook=list.filter(toCook),min=cook.reduce((a,x)=>a+(recipeOf(x).total||0),0),prep=Plan.prep(),session=prep?.d===d?prep:null;
  const need=Diary.needFor([d]),names=need.cook.map(c=>c.r.name);
  const head=cook.length?`${cook.length} ${P.plural(cook.length,'meal')} to cook${min?', '+minutes(min):''}`:need.blind.length?`${need.blind.length} ${P.plural(need.blind.length,'meal')} to cook`:list.some(x=>x.kind==='left')?'Only leftovers to heat up':'Nothing to cook';
  const sub=session?`Cooking ahead ${session.from} to ${session.to}`:need.list.length?`${need.list.length} ${P.plural(need.list.length,'ingredient')} missing`:need.blind.length?'Ingredients not checked, no recipe for '+P.list(need.blind):cook.length?'Everything is at home':list.length?'No preparation needed':'Nothing is planned yet';
  const act=need.todo.length?btn(`Add ${need.todo.length} to Shopping`,()=>run({t:'shop.add',items:P.lackItems(need.todo,names)},{say:`${need.todo.length} on the shopping list`}),'small',{key:'pt-prepadd','data-once':true})
    :need.list.length?h('a',{class:'btn small',href:'#shopping',key:'pt-prepadd'},'Open Shopping'):h('a',{class:'btn small',href:'#today/week',key:'pt-prepadd'},'Week plan');
  return h('section',{class:'pt-card pt-prep','aria-label':'To prepare'},h('div',{class:'pt-chead'},h('h2',null,'To prepare'),h('p',null,head)),
    h('div',{class:'pt-pline'},h('p',{class:need.list.length?'check':'soft'},sub),act));
}

function header(d){
  const set=Diary.setDay,pick=h('input',{type:'date',value:d,'aria-label':'Choose a day',key:'day',onclick:e=>{try{e.target.showPicker?.()}catch{}},onchange:e=>{if(e.target.value)set(e.target.value)}});
  const date=h('div',{class:'datesw pt-date'},P.ib('left','Day before',()=>set(KN.addDays(d,-1)),{key:'prev'}),
    h('div',{class:'datebtn'},h('h1',null,d===App.today()?'Today, '+P.D(d,{day:'numeric',month:'short'}):P.dweek(d)),pick),
    P.ib('right','Day after',()=>set(KN.addDays(d,1)),{key:'next'}));
  return [date,Syncing.mark(),h('a',{class:'ib pt-weekbtn',href:'#today/week',key:'week','aria-label':'Week plan',onclick:()=>window.PhoneWeek?.fresh()},calendar())];
}
function render(){
  const d=App.day(),day=KN.day(P.st(),d),future=d>App.today();
  waterShow?.();notesShow?.();
  return{title:'Today',fit:true,head:header(d),body:h('div',{class:'pt','data-pane':'today'},nutrition(d,day),future?prepare(d):water(d),
    h('div',{class:'pt-meals'},MAIN.map(m=>mealRow(info(d,m,day),'','m-'+m))))};
}
window.PhoneToday={render,info,mealRow,open,pickRecipe,missingList,svg,minutes,portionsOf,recipeOf,toCook,calendar};
})();
