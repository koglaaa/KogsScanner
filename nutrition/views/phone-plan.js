// "Plan my meals" on the phone (#today/plan): choose the meals, let the app suggest, answer questions or choose yourself, look
// it over, save. One draft for all three ways. It stays on this device until it is saved; then the meals go into the plan
// like any other change (Plan, App.run) and from there to Morrow and the other devices.
(function(){'use strict';
const {h,icon,sheet,run,go,toast}=App,{btn,row,ib,input}=P,M=MealPlan;
const KEY='kogsnutrition-mealdraft';
const fresh=week=>({week,step:'pick',sel:[],ask:{...M.ASK},meals:{},seed:1});
let D=null,undo=[],redo=[],q=0,tick={shop:true};
const today=()=>App.today();
const people=()=>P.num(P.prof().household)||1;
const spanOf=mon=>Array.from({length:7},(_,i)=>KN.addDays(mon,i)).filter(d=>d>=today());
const thisWeek=()=>KN.monday(today()),nextWeek=()=>KN.addDays(thisWeek(),7);
const taken=k=>{const x=Plan.at(M.dayOf(k),M.mealOf(k));return x&&x.kind!=='empty'?x:null};
const eaten=k=>KN.day(P.st(),M.dayOf(k)).meals[M.mealOf(k)].length>0;
function load(){
  if(!D){if(!Store.isExample)try{D=JSON.parse(localStorage.getItem(KEY))}catch{}
    if(!D?.sel||![thisWeek(),nextWeek()].includes(D.week))D=fresh(spanOf(thisWeek()).length>2?thisWeek():nextWeek())}
  // meanwhile planned elsewhere, eaten or over: no longer part of the draft
  const sel=D.sel.filter(k=>M.dayOf(k)>=today()&&!taken(k)&&!eaten(k));
  if(sel.length!==D.sel.length)D=M.tidy({...D,sel},info());
  return D;
}
const store=()=>{if(!Store.isExample)try{localStorage.setItem(KEY,JSON.stringify(D))}catch{}};
const hush=()=>document.getElementById('toast').replaceChildren(); // an old message must not cover the bar
// one change of the draft that can be taken back
function put(next,say){undo.push(D);if(undo.length>40)undo.shift();redo=[];D=M.tidy(next,info());hush();store();App.redraw();if(say)toast(say)}
const step=s=>{hush();D={...D,step:s};store();App.redraw();scrollTo(0,0)};
const back=()=>{if(!undo.length)return;redo.push(D);D={...undo.pop(),step:D.step};store();App.redraw()};
const again=()=>{if(!redo.length)return;undo.push(D);D={...redo.pop(),step:D.step};store();App.redraw()};
function info(){
  const st=P.st(),t=today(),from=KN.addDays(t,-8);
  const recent=new Set([...Object.values(st.diary).filter(e=>e.d>=from).map(e=>e.recipeId),...Object.values(st.plan||{}).filter(x=>x.recipeId&&x.d>=from).map(x=>x.recipeId)].filter(Boolean));
  const cal=Object.fromEntries(spanOf(D?.week||thisWeek()).map(d=>[d,Plan.day(d)?.cal||[]]));
  return{today:t,list:KN.suggest(st,t,{}),by:st.recipes,recent,cal};
}
const named=d=>P.dayName(d)||P.dweek(d),whenOf=k=>`${P.MEAL[M.mealOf(k)]}, ${named(M.dayOf(k))}`;
const head=(title,to)=>[h('button',{type:'button',class:'ib pw-back',key:'pl-back','aria-label':'Back',onclick:to},icon('left')),h('h1',null,title)];
const bar=(...n)=>h('div',{class:'pl-bar'},n);

// ---- 1 which meals ----
function pick(){
  const days=spanOf(D.week),all=days.flatMap(d=>KN.MEALS.map(m=>`${d}.${m}`)),free=all.filter(k=>!taken(k)&&!eaten(k)),on=new Set(D.sel);
  const set=(list,want)=>{const s=new Set(D.sel);for(const k of list)want?s.add(k):s.delete(k);put({...D,sel:[...s].sort(M.order)})};
  const flip=list=>{const f=list.filter(k=>free.includes(k));set(f,!f.every(k=>on.has(k)))};
  const outs=k=>Plan.day(M.dayOf(k))?.cover?.[['breakfast','lunch','dinner'].indexOf(M.mealOf(k))]==='out';
  const cell=k=>{const x=taken(k),e=eaten(k);
    if(x||e)return h('span',{class:'pl-cell pl-set',role:'img','aria-label':`${whenOf(k)}: ${x?.kind==='none'?'skipped':x?.name||'eaten'}`},icon(x?.kind==='none'?'close':'check'));
    return h('button',{type:'button',class:'pl-cell',key:'pl-c-'+k,'aria-pressed':String(on.has(k)),'aria-label':whenOf(k)+(outs(k)?', probably eating out':''),onclick:()=>set([k],!on.has(k))},on.has(k)?icon('check'):outs(k)?h('small',null,'Out'):null)};
  const weeks=[thisWeek(),nextWeek()].filter(w=>spanOf(w).length);
  const begin=how=>{const d={...D,how,step:how==='guided'?'ask':'draft'};q=0;
    if(how==='auto')put(M.fill(d,info()));else put(d);scrollTo(0,0)};
  const way=(how,ic,title,sub)=>row({title,sub,lead:icon(ic),after:icon('right'),key:'pl-'+how,onclick:()=>D.sel.length?begin(how):toast('Tap the meals you want to plan first.')});
  const some=Object.keys(D.meals).length;
  return{head:head('Plan my meals',()=>go('#today/week')),body:h('div',{class:'pl'},
    h('div',{class:'pw-switch pl-weeks',role:'group','aria-label':'Week'},weeks.map(w=>h('button',{type:'button',key:'pl-w-'+w,'aria-pressed':String(w===D.week),onclick:()=>{if(w!==D.week)put({...fresh(w),ask:D.ask})}},w===thisWeek()?'This week':'Next week'))),
    h('section',{class:'panel pl-pick','aria-label':'Which meals?'},
      h('div',{class:'pl-row pl-top'},h('span'),KN.MEALS.map(m=>h('button',{type:'button',key:'pl-m-'+m,'aria-label':`${P.MEAL[m]}, all days`,onclick:()=>flip(all.filter(k=>M.mealOf(k)===m))},P.MEAL[m]))),
      days.map(d=>h('div',{class:'pl-row'},h('button',{type:'button',class:'pl-day',key:'pl-d-'+d,'aria-label':named(d)+', all meals',onclick:()=>flip(all.filter(k=>M.dayOf(k)===d))},h('b',null,P.D(d,{weekday:'short'})),h('small',null,P.D(d,{day:'numeric',month:'short'}))),
        KN.MEALS.map(m=>cell(`${d}.${m}`)))),
      h('div',{class:'pl-hint'},h('p',{class:'soft','aria-live':'polite'},D.sel.length?`${D.sel.length} ${P.plural(D.sel.length,'meal')} chosen`:'Tap meals, days or a whole column.'),
        h('button',{type:'button',class:'txt',key:'pl-none',disabled:!D.sel.length,onclick:()=>put({...D,sel:[]})},'Clear'))),
    h('section',{class:'panel pl-ways'},
      some&&D.sel.length?way('go','right','Continue this plan',`${some} of ${D.sel.length} meals have something`):null,
      way('auto','star','Plan for me','A suggestion for every chosen meal'),
      way('guided','more','Plan with me','Four short questions first'),
      way('self','search','I’ll plan myself','Choose every dish yourself')))};
}
// ---- 2 questions ----
const QUESTIONS=[
  {k:'time',t:'How much time for cooking?',o:[['quick','Quick meals','25 minutes at most'],['any','A mix','Quick on evenings with an appointment'],['time','I like to cook','Longer dishes are welcome']]},
  {k:'ahead',t:'Cook once, eat twice?',o:[['no','No, always fresh',''],['lunch','For the next lunch','Dinner makes a second portion'],['much','As often as possible','Fewer evenings at the stove']]},
  {k:'vary',t:'Breakfast and snacks',o:[['same','The same every day','Least shopping'],['some','Two or three in turn',''],['much','Something different every day','']]},
  {k:'use',t:'What should be used up?',multi:true}];
function ask(){
  const x=QUESTIONS[q],end=q===QUESTIONS.length-1,set=v=>{D={...D,ask:{...D.ask,[x.k]:v}};store();App.redraw()};
  const next=()=>{hush();if(!end){q++;App.redraw();scrollTo(0,0);return}put({...M.fill(D,info()),step:'draft'});scrollTo(0,0)};
  const opt=(on,t,sub,f,key)=>h('button',{type:'button',class:'pl-opt',key,'aria-pressed':String(on),onclick:f},h('span',null,h('b',null,t),sub&&h('small',null,sub)),icon('check'));
  let list;
  if(x.multi){
    const names=[...new Map(KN.stock(P.st(),today()).filter(s=>s.q>0&&s.lot.kind!=='batch'&&s.state!=='blocked').sort((a,b)=>(b.state==='soon')-(a.state==='soon')||String(a.lot.date?.d||'9').localeCompare(String(b.lot.date?.d||'9'))).map(s=>[s.lot.name,s])).values()].slice(0,10),use=D.ask.use;
    list=names.length?names.map((s,i)=>opt(use.includes(s.lot.name),s.lot.name,s.lot.date?.d?P.until?.(s)||P.D(s.lot.date.d,{day:'numeric',month:'short'}):'',()=>set(use.includes(s.lot.name)?use.filter(n=>n!==s.lot.name):[...use,s.lot.name]),'pl-u-'+i)):h('p',{class:'soft'},'Nothing in the pantry yet. You can go on.');
  }else list=x.o.map(([v,t,sub])=>opt(D.ask[x.k]===v,t,sub,()=>set(v),`pl-o-${v}`));
  return{head:head('Plan with me',()=>q?(q--,App.redraw()):step('pick')),body:h('div',{class:'pl'},
    h('p',{class:'soft pl-of'},`Question ${q+1} of ${QUESTIONS.length}`),h('h2',{class:'pl-q'},x.t),h('div',{class:'pl-opts',role:'group','aria-label':x.t},list),
    bar(btn(end?'Make the plan':'Next',next,'main',{key:'pl-next'})))};
}
// ---- 3 the draft ----
const lead=(k,m)=>m?.recipeId&&P.st().recipes[m.recipeId]?P.dish(P.st().recipes[m.recipeId],'pt-pic'):h('span',{class:'pt-pic pt-disc t-'+M.mealOf(k)},icon('m-'+M.mealOf(k)));
function subOf(k,m){
  const r=P.st().recipes[m.recipeId],meal=P.MEAL[M.mealOf(k)];
  if(m.kind==='out')return meal+' · Eating out';if(m.kind==='none')return meal+' · Nothing to do';if(m.kind==='quick')return meal+' · No cooking';
  if(m.kind==='left')return `${meal} · Leftovers${m.from?' from '+named(M.dayOf(m.from)):''}`;
  const n=M.portions(D,k,people());return [meal,PhoneToday.minutes(r?.total),n>people()&&P.qty(n,'portion')].filter(Boolean).join(' · ');
}
const change=(k,m,say)=>put({...D,meals:m?{...D.meals,[k]:m}:Object.fromEntries(Object.entries(D.meals).filter(([x])=>x!==k))},say);
function draft(){
  const days=[...new Set(D.sel.map(M.dayOf))].sort(),done=D.sel.filter(k=>D.meals[k]).length,open=D.sel.length-done,inf=info();
  const line=k=>{const m=D.meals[k];
    return h('div',{class:'pt-meal pw-meal pl-meal'+(m?'':' s-empty')},
      h('button',{type:'button',class:'pt-open',key:'pl-s-'+k,onclick:()=>m?menu(k):choose(k)},lead(k,m),h('span',{class:'pt-text'},h('b',null,m?m.name:P.MEAL[M.mealOf(k)]),h('small',null,m?subOf(k,m):'Still open'),m?.why&&m.kind==='cook'&&h('small',{class:'pl-why'},m.why))),
      m?h('button',{type:'button',class:'pt-trail pl-keep',key:'pl-k-'+k,'aria-pressed':String(!!m.keep),'aria-label':(m.keep?'Kept: ':'Keep ')+m.name,onclick:()=>change(k,{...m,keep:!m.keep})},h('span',null,m.keep?'Kept':'Keep'))
        :h('button',{type:'button',class:'pt-trail pt-add',key:'pl-a-'+k,'aria-label':'Choose for '+whenOf(k),onclick:()=>choose(k)},icon('plus')))};
  const other=()=>{const meals=Object.fromEntries(Object.entries(D.meals).filter(([,m])=>m.keep||!['cook','left'].includes(m.kind)||m.batch));put(M.fill({...D,meals,seed:D.seed+1},inf),'New suggestions. What you kept stayed.')};
  return{head:head('Your plan',()=>step('pick')),body:h('div',{class:'pl'},
    h('div',{class:'pl-tools'},open>0&&btn(`Suggest the ${open} open`,()=>put(M.fill(D,inf)),'small',{key:'pl-fill'}),done>0&&btn('Suggest again',other,'small',{key:'pl-again'})),
    days.map(d=>h('section',{class:'pw-day','aria-label':P.dweek(d)},h('div',{class:'pw-head'},h('h2',null,P.dayName(d)?P.dayName(d)+', '+P.D(d,{day:'numeric',month:'short'}):P.D(d,{weekday:'long',day:'numeric',month:'short'})),(inf.cal[d]||[]).slice(0,3).map(c=>h('span',{class:'pw-cal'},[c.t,c.name].filter(Boolean).join(' ')))),
      D.sel.filter(k=>M.dayOf(k)===d).map(line))),
    bar(h('button',{type:'button',class:'ib',key:'pl-undo','aria-label':'Undo',disabled:!undo.length,onclick:back},PhoneToday.svg(ARROW)),h('button',{type:'button',class:'ib pl-redo',key:'pl-redo','aria-label':'Redo',disabled:!redo.length,onclick:again},PhoneToday.svg(ARROW)),
      h('p',{'aria-live':'polite'},h('b',null,`${done} of ${D.sel.length}`),' planned'),btn('Review',()=>step('review'),'main',{key:'pl-review',disabled:!done})))};
}
const ARROW='<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11H9"/></svg>';
function menu(k){
  const m=D.meals[k],inf=info();
  Phone.actions(m.name,whenOf(k),[
    m.kind==='cook'&&{icon:'sync',text:'Another suggestion',key:'pl-other',run:()=>{const n=M.best({...D,seed:D.seed+1},inf,k,{not:[m.recipeId,...(m.not||[])]});
      if(n)put({...D,seed:D.seed+1,meals:{...D.meals,[k]:{...n,not:[...(m.not||[]),m.recipeId]}}});else toast('No other recipe fits this meal.')}},
    {icon:'search',text:'Choose something else',key:'pl-choose',run:()=>choose(k)},
    D.sel.length>1&&{icon:'right',text:'Swap with another meal',key:'pl-move',run:()=>swapSheet(k)},
    m.recipeId&&{icon:'cook',text:'View recipe',key:'pl-view',run:()=>go('#cook/'+encodeURIComponent(m.recipeId))},
    {icon:'close',text:'Leave this meal open',red:true,key:'pl-clear',run:()=>change(k,null)}]);
}
function swapSheet(k){
  const s=sheet({title:'Swap '+D.meals[k].name,sub:whenOf(k),tall:D.sel.length>7});
  s.body(h('div',{class:'rows'},D.sel.filter(x=>x!==k).map(x=>row({title:whenOf(x),sub:D.meals[x]?.name||'Still open',lead:lead(x,D.meals[x]),key:'pl-to-'+x,onclick:()=>{
    const meals={...D.meals},a=meals[k],b=meals[x],turn=y=>y===k?x:y===x?k:y;delete meals[k];meals[x]=a;if(b)meals[k]=b;
    for(const [y,m] of Object.entries(meals))if(m.from)meals[y]={...m,from:turn(m.from)};
    s.close();const n=Object.keys(meals).length;put({...D,meals});toast(Object.keys(D.meals).length<n?'Swapped. Leftovers that came too early are open again.':'Swapped')}}))));
}
// the browser for one meal: recipes with filters, leftovers, food without cooking, eating out
const FILTERS=[['fit','Fits'],['all','All'],['quick','Up to 25 min'],['home','All at home'],['fav','Favourites']];
function choose(k){
  const meal=M.mealOf(k),inf=info(),s=sheet({title:'Choose a meal',sub:whenOf(k),tall:true}),out=h('div'),chipBox=h('div');let f='fit',text='';
  const take=(m,say)=>{s.close();change(k,m,say)};
  const src=meal==='breakfast'||meal==='snack'?[]:M.sources(D,inf,k),lots=KN.stock(P.st(),today()).filter(x=>x.lot.kind==='batch'&&x.state!=='blocked'&&x.q>0);
  const recipeRow=(x,find)=>{const r=x.recipe,n=x.missing.filter(y=>y.short||y.status==='none').length;
    return row({title:P.mark(r.name,find),lead:P.dish(r,'pt-thumb'),key:'pl-r-'+r.id,sub:[PhoneToday.minutes(r.total),n?`${n} missing`:'All at home',x.soon?'Use soon':null].filter(Boolean).join(' · '),onclick:()=>take({kind:'cook',recipeId:r.id,name:r.name,why:'',keep:true})})};
  const show=()=>{
    chipBox.replaceChildren(Phone.chips('Filter',FILTERS,f,v=>{f=v;show()},'pl-f'));
    const find=text.trim()?KN.matcher(text):null,test={fit:x=>M.fits(x.recipe,meal),all:()=>true,quick:x=>x.recipe.total&&x.recipe.total<=25,home:x=>x.all,fav:x=>x.recipe.fav}[f];
    const list=inf.list.filter(x=>(find||test(x))&&(!find||find.test(x.recipe.name,...x.recipe.ing.map(i=>i.n)))),foods=(meal==='snack'||meal==='breakfast'||find)?M.FOODS.filter(x=>!find||find.test(x.name)):[];
    const extra=find||f!=='fit'?[]:[...src.slice(0,4).map(([x,m])=>row({title:m.name,sub:'Leftovers from '+named(M.dayOf(x)),lead:lead(x,m),key:'pl-l-'+x,onclick:()=>take({...M.left(x,m),keep:true})})),
      ...lots.slice(0,4).map(b=>{const c=Plan.list().find(x=>x.kind==='cook'&&x.recipeId===b.lot.recipeId&&x.d===b.lot.cooked&&x.batch);
        return row({title:b.lot.name,sub:`${P.qty(b.q,'portion')} in the pantry`,lead:P.disc(meal,'m'),key:'pl-b-'+b.lot.id,onclick:()=>take({kind:'left',name:b.lot.name,recipeId:P.st().recipes[b.lot.recipeId]?b.lot.recipeId:null,batch:c?.batch||b.lot.id,cook:b.lot.cooked,keep:true,why:''})})}),
      row({title:'Eating out',lead:icon('d-drinks'),key:'pl-out',onclick:()=>take({kind:'out',name:'Eating out',keep:true})}),
      row({title:'Food is provided',sub:'At work, with friends, on the way',lead:icon('check'),key:'pl-given',onclick:()=>take({kind:'none',name:'Food provided',keep:true})})];
    out.replaceChildren(...[extra.length&&h('div',{class:'rows'},extra),foods.length&&h('div',{class:'rows pl-foods'},foods.map(x=>row({title:x.name,sub:'No cooking',lead:P.disc(meal,'m'),key:'pl-q-'+x.name,onclick:()=>take({kind:'quick',name:x.name,keep:true})}))),
      list.length?h('div',{class:'rows'},list.map(x=>recipeRow(x,find))):!foods.length&&h('p',{class:'soft'},find?`Nothing matches “${text.trim()}”.`:'No recipe here. Try another filter.'),
      find&&meal&&row({title:`Just note “${text.trim()}”`,sub:'Without a recipe',lead:icon('plus'),key:'pl-own',onclick:()=>take({kind:'quick',name:text.trim(),keep:true})})].filter(Boolean));
  };
  const field=input({type:'search',placeholder:'Search recipes, food or ingredients','aria-label':'Search',key:'pl-search',oninput:()=>{text=field.value;show()}});
  show();s.body(h('div',{class:'stack'},field,chipBox,out));
}
// ---- 4 look it over and save ----
function review(){
  const list=Object.entries(D.meals).sort((a,b)=>M.order(a[0],b[0])),n=kind=>list.filter(([,m])=>m.kind===kind).length,cook=list.filter(([,m])=>m.kind==='cook'),open=D.sel.length-list.length,inf=info();
  const min=cook.reduce((a,[,m])=>a+(P.st().recipes[m.recipeId]?.total||0),0),need=P.lack(P.together(M.needs(D,inf,people())),1),todo=need.todo.length;
  const names=[...new Set(list.filter(([,m])=>['cook','quick'].includes(m.kind)).map(([,m])=>m.name))];
  const fact=(ic,t,sub)=>row({title:t,sub,lead:icon(ic)});
  const box=(k,on,lock,t,sub)=>h('label',{class:'pl-box'},h('input',{type:'checkbox',checked:on,disabled:lock,key:'pl-t-'+k,onchange:e=>{tick[k]=e.target.checked;App.redraw()}}),h('span',null,h('b',null,t),h('small',null,sub)));
  const shop=tick.shop&&todo>0;
  const save=()=>{
    const id=App.uid(),plan=M.ops(D,people(),id),keep=D;
    if(!run([...plan,...(shop?[{t:'shop.add',items:P.lackItems(need.todo,names)}]:[])],{undo:false}))return;
    D=fresh(D.week);D.ask=keep.ask;undo=[];redo=[];store();PhoneWeek.fresh();go('#today/week');
    // Morrow may have taken the meals over in the meantime, so taking back also says that they are free again
    toast(`${plan.length} ${P.plural(plan.length,'meal')} planned${shop?`, ${todo} on the shopping list`:''}`,{undo(){
      if(!Store.undo())return toast('Something changed since, so this can no longer be undone');
      run(plan.map(o=>({t:'plan.set',d:o.d,meal:o.meal,kind:'empty'})),{undo:false});D={...keep,step:'draft'};store();toast('Undone. Your draft is still there.')}});
  };
  return{head:head('Review',()=>step('draft')),body:h('div',{class:'pl'},
    h('section',{class:'panel'},h('div',{class:'rows'},
      fact('pot',`${cook.length} ${P.plural(cook.length,'meal')} to cook`,min?PhoneToday.minutes(min)+' in all':null),
      n('left')>0&&fact('copy',`${n('left')} ${P.plural(n('left'),'time')} leftovers`,null),
      n('quick')+n('out')+n('none')>0&&fact('check',`${n('quick')+n('out')+n('none')} without cooking`,null),
      open>0&&row({title:`${open} still open`,sub:'You can save and plan them later',lead:icon('alert'),after:icon('right'),key:'pl-open',onclick:()=>step('draft')}),
      row({title:need.list.length?`${need.list.length} ${P.plural(need.list.length,'ingredient')} missing`:'Everything is at home',sub:need.list.length&&!todo?'All on your list':null,lead:icon('shopping'),after:need.list.length?icon('right'):null,key:'pl-need',
        onclick:need.list.length?()=>{const s=sheet({title:'Missing ingredients',sub:'For this plan',tall:need.list.length>6});s.body(PhoneToday.missingList(need.list))}:null}))),
    h('section',{class:'panel pl-do'},h('h2',null,'What should Morrow do?'),
      box('plan',true,true,'Save the meals',`${list.length} ${P.plural(list.length,'meal')} in your week plan`),
      todo>0&&box('shop',tick.shop,false,'Add what is missing to Shopping',`${todo} ${P.plural(todo,'ingredient')}, only what is not at home`),
      h('p',{class:'soft'},'Cooking times for your calendar are added in Morrow on the computer.')),
    bar(btn(shop?'Save plan and shopping':'Save plan',save,'main',{key:'pl-save','data-once':true})))};
}
window.PhonePlan={
  render(){load();if(D.step!=='pick'&&!D.sel.length)D.step='pick';const r=({pick,ask,draft,review}[D.step]||pick)();return{title:'Plan my meals',plain:true,...r}},
  // meals of a draft that is not saved yet, for the week page
  open:()=>{load();return Object.keys(D.meals).length}};
})();
