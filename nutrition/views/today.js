// Today: what was eaten, meal by meal, and what needs a look.
(function(){'use strict';
const {h,icon,sheet,run,closeAll,go,Views}=App;
const {btn,txt,ib,row,panel,field,input,numIn,choice,amount,label}=P;

const kcalFig=sum=>P.track()==='none'?null:sum.kcal.total&&sum.kcal.v===null?P.fig('–','kcal'):P.sfig('kcal',sum.kcal);
const setDay=d=>{App.date=d===App.today()?null:d;App.redraw()};

function head(d){
  const near=P.dayName(d);
  const pick=h('input',{type:'date',value:d,'aria-label':'Choose a day',key:'day',onclick:e=>{try{e.target.showPicker?.()}catch{}},onchange:e=>{if(e.target.value)setDay(e.target.value)}});
  return [h('div',{class:'datesw'},ib('left','Day before',()=>setDay(KN.addDays(d,-1)),{key:'prev'}),
    h('div',{class:'datebtn'},h('h1',null,near?near+', ':'',near?P.D(d,{day:'numeric',month:'short'}):P.dweek(d)),pick),
    ib('right','Day after',()=>setDay(KN.addDays(d,1)),{key:'next'}))];
}
function dayTable(d,day){
  const keys=P.track()==='all'?KN.NKEYS:P.MACROS;
  const used=KN.MEALS.filter(m=>day.meals[m].length);
  const cols=[...(used.length>1?used.map(m=>({head:P.MEAL[m],sum:KN.sumN(day.meals[m].map(e=>e.n))})):[]),{head:'Day',sum:day.sum}];
  return label(cols,{keys,targets:P.prof().targets,unknown:'–'});
}
function sumPanel(d,day){
  if(P.track()==='none')return null;
  // nothing logged is one line in a wide window, not an empty table
  if(App.wide()&&!day.logged)return panel(null,h('p',{class:'nonut'},h('b',null,'Nutrition values'),h('span',{class:'soft'},'Nothing logged')));
  const wide=h('div',{class:'onlywide'},panel({title:'Nutrition values'},h('div',{class:'pbody'},day.logged?[dayTable(d,day),h('p',{class:'note'},P.gaps(day.sum))]:h('p',{class:'soft'},'Nothing logged'))));
  const tg=P.prof().targets||{},own=P.MACROS.filter(k=>tg[k]!=null).map(k=>`${P.nval(k,tg[k])} ${k==='kcal'?'kcal':'g '+P.SHORT[k].toLowerCase()}`);
  const phone=h('section',{class:'hero onlyphone','aria-label':'Values of the day'},
    h('div',{class:'top'},h('p',{class:'kc'},h('span',null,P.partial(day.sum.kcal)?'Eaten, at least':'Eaten'),h('b',null,day.sum.kcal.v===null?'–':P.nval('kcal',day.sum.kcal.v)),' kcal'),
      day.logged?txt('All values',()=>sheet({title:'Values, '+P.dweek(d),body:[dayTable(d,day),h('p',{class:'note'},P.gaps(day.sum))]}),{key:'details'}):h('a',{class:'txt',href:'#scan'},'Scan food')),
    h('dl',null,P.MACROS.slice(1).map(k=>{const s=day.sum[k];return h('div',null,h('dt',null,P.SHORT[k]),h('dd',null,P.partial(s)&&[h('span',{class:'vh'},'at least '),h('span',{'aria-hidden':'true'},'≥\u202f')],s.v===null?'–':P.nval(k,s.v),h('small',null,' g')))})),
    h('p',{class:'foot'},!day.logged?'Nothing logged':P.gaps(day.sum)||(own.length?'Your own values: '+own.join(', '):`${day.sum.kcal.total} ${P.plural(day.sum.kcal.total,'entry','entries')}`)));
  return [phone,wide];
}
const GO={review:'#pantry/dates',portions:'#pantry',backup:'#more/backup',sync:'#more/sync',pantry:'#pantry',recipes:'#cook'};
const LEAD={blocked:'stop',soon:'alert',portions:'pot',backup:'copy',copy:'copy',pantry:'pantry',rhythm:'cook'};
const COPY='copy:alone'; // key under which the hint about a copy without sync is put aside
const LATE='sync:late';
const USE={blocked:'pantry',soon:'pantry',pantry:'pantry',portions:'cook',rhythm:'cook'};
// what should be eaten next, with its date; the same rule and the same "hide" as the hint of the core
const MOST=4;
function soon(d){
  const use=P.prof().uses,off=P.st().hints.soon?.until,all=KN.stock(P.st(),App.today()).filter(s=>s.state==='soon'||s.state==='check');
  if(d!==App.today()||!all.length||Array.isArray(use)&&!use.includes('pantry')||off&&App.today()<off)return null;
  return panel({title:'Use up soon',action:[all.length>MOST&&h('a',{class:'txt',href:'#pantry/dates',key:'soon-all'},`Show all ${all.length}`),ib('close','Hide “Use up soon” for two days',()=>run({t:'hint.dismiss',key:'soon',until:KN.addDays(App.today(),2)},{say:'Hidden for two days'}),{key:'soon-x'})]},
    all.slice(0,MOST).map(s=>row({title:s.lot.name,sub:P.status(s),lead:s.lot.kind==='batch'?P.disc('lunch','m'):P.deptDisc(P.deptOf(s.lot)),fig:P.qfig(s.q,P.lotUnit(s.lot)),onclick:()=>Pantry.open(s.lot.id),key:'soon-'+s.lot.id})));
}
// ---- what is planned in Morrow ----
// Four different things: planned, cooked, eaten (ticked in Meal planning) and logged (in the diary, with its values).
// "Log as eaten" or "Add nutrition" makes an entry that carries the slot of the plan; the plan shows that meal as eaten
// as long as the entry is there (see lmvAte in Morrow), so deleting it undoes both.
const recipeOf=x=>P.st().recipes[x.recipeId]||null;
// logged from this plan, or already by another way (cooked and eaten at once): then it must not be counted again
function isLogged(x){
  const st=P.st(),id=x.recipeId;
  return Object.values(st.diary).some(e=>e.slot===x.slot||!e.slot&&id&&e.d===x.d&&e.meal===x.meal&&(e.recipeId===id||st.lots[e.lotId]?.recipeId===id));
}
const planOf=(d,m)=>(window.HOST?.plan||[]).filter(x=>x.d===d&&(!m||x.meal===m)&&!isLogged(x));
const recipeHref=x=>recipeOf(x)?'#cook/'+encodeURIComponent(x.recipeId):null;
const KIND={quick:'Quick meal',out:'Eating out',takeaway:'Takeaway'};
const how=x=>x.kind==='cook'?(x.done?'Cooked':'To cook'):x.kind==='left'?(x.done?'Heat up':'From cooked portions'):KIND[x.kind]||'';
const stateText=x=>x.ok?'Eaten, nutrition not logged':x.kind==='cook'&&x.done?'Cooked, not eaten yet':['Planned',how(x).toLowerCase()].filter(Boolean).join(', ');
const cookedLot=r=>r&&KN.stock(P.st(),App.today()).find(s=>s.lot.kind==='batch'&&s.lot.recipeId===r.id&&s.state!=='blocked'&&s.q>=1);
function logPlanned(x){
  const r=recipeOf(x);
  // without a recipe there is nothing to take values from: one click logs the meal, "Add nutrition" then asks for them
  if(!r&&!x.ok)return run({t:'diary.add',d:x.d,meal:x.meal,slot:x.slot,name:x.name,n:{}},{say:`Added to ${P.MEAL[x.meal].toLowerCase()}`});
  if(!r)return quickSheet(x.d,x.meal,{name:x.name,slot:x.slot});
  const lot=cookedLot(r),from=lot?{lotId:lot.lot.id,q:1,u:'portion'}:{recipeId:r.id,q:1,u:'portion'};
  return run({t:'diary.add',d:x.d,meal:x.meal,slot:x.slot,...from},{say:`Added to ${P.MEAL[x.meal].toLowerCase()}`+(lot?', 1 portion taken from the pantry':'')});
}
// "Add nutrition" when values will come with it (or are asked for), else the log is only completed
function logWord(x){
  if(!x.ok)return 'Log as eaten';
  const r=recipeOf(x),lot=cookedLot(r);
  return !r||P.track()!=='none'&&(lot?lot.lot.n?.kcal:KN.recipePortion(P.st(),r).partial.kcal.v)!=null?'Add nutrition':'Complete log';
}
const logBtn=x=>{const t=logWord(x);return btn(t,()=>logPlanned(x),'small',{'data-once':true,key:'log-'+x.slot,'aria-label':t+': '+x.name})};
const planMain=(x,text)=>recipeHref(x)?h('a',{class:'tap',href:recipeHref(x),key:'p-'+x.slot},text):h('div',{class:'still'},text);
const planText=(x,next)=>h('span',{class:'rt'},h('b',null,x.name),h('small',null,[next&&'Up next',x.when,stateText(x)].filter(Boolean).join(' · ')));
const plannedRow=(x,next)=>h('div',{class:'row plan'+(next?' next':'')},planMain(x,planText(x,next)),x.d<=App.today()&&h('span',{class:'logb'},logBtn(x)));
// the hour from which a meal is no longer the next one, and the one it is eaten at when the plan says no time
const OVER={breakfast:10.5,lunch:14.5,snack:17.5,dinner:22},AT={breakfast:8,lunch:12.5,snack:16,dinner:19};
const atOf=x=>{const [a,b]=String(x.when||'').split(':').map(Number);return x.when&&a>=0?a+(b||0)/60:AT[x.meal]};
// the first planned meal that is still to come, else the first of tomorrow
function nextMeal(d){
  if(!window.HOST||d!==App.today())return null;
  const t=new Date().getHours()+new Date().getMinutes()/60,rest=l=>l.filter(x=>!x.ok&&OVER[x.meal]).sort((a,b)=>atOf(a)-atOf(b));
  return rest(planOf(d)).filter(x=>t<(x.when?atOf(x)+1:OVER[x.meal])).concat(rest(planOf(KN.addDays(d,1))))[0]||null;
}
const planBtn=(t,p,cls='main')=>btn(t,()=>HOST.send({op:'open',arg:'meals'}),cls,p);
const noPlan=()=>({text:HOST.more.draft?`Your draft for ${HOST.more.draft.label} is not saved yet.`:'Plan your meals, and the next one stands here.',btn:HOST.more.draft?'Open the draft':'Plan my meals'});
function nextPanel(d){
  if(!window.HOST||d!==App.today())return null;
  const x=nextMeal(d);
  if(!x){const n=noPlan();return panel(null,h('div',{class:'nextm'},h('div',null,h('small',null,'Next meal'),h('h2',null,'Nothing planned'),h('p',{class:'soft'},n.text)),planBtn(n.btn,{key:'next-plan'})))}
  const r=recipeOf(x),min=x.kind==='cook'&&!x.done&&r?.total?`${r.total} min`:null;
  return panel(null,h('div',{class:'nextm'},h('div',null,h('small',null,`Next: ${P.MEAL[x.meal].toLowerCase()} ${x.d===d?'today':'tomorrow'}`),h('h2',null,x.name),h('p',{class:'soft'},[how(x),min].filter(Boolean).join(', ')||'Planned')),
    r?h('a',{class:'btn main',href:recipeHref(x),key:'next-open'},'Open recipe'):planBtn('Open the plan',{key:'next-plan'})));
}
const entryRow=(e,note)=>row({title:e.name,sub:[e.q?P.qty(e.q,e.u,!!e.foodId):e.note||'Quick entry',note].filter(Boolean).join(', '),fig:P.track()==='none'?null:e.n.kcal===null?P.fig('–','kcal'):P.fig(P.nval('kcal',e.n.kcal),'kcal'),onclick:()=>entrySheet(e.id),key:'e-'+e.id});
// in a wide window the meals of a day are one list in the order of the day, the next one marked in it
function mealList(d,day){
  const next=nextMeal(d),at=m=>Math.min(AT[m],...planOf(d,m).map(atOf));
  const blocks=[...KN.MEALS].sort((a,b)=>at(a)-at(b)).map(m=>{
    const list=day.meals[m],planned=planOf(d,m),empty=!planned.length&&!list.length;
    return h('section',{class:'mblock'+(empty?' empty':''),'aria-label':P.MEAL[m]},P.disc(m,'m'),
      h('div',{class:'mbody'},h('div',{class:'mhead'},h('h2',null,P.MEAL[m]),empty?h('span',{class:'soft'},'Nothing yet'):list.length?kcalFig(KN.sumN(list.map(e=>e.n))):null),
        planned.map(x=>plannedRow(x,next?.slot===x.slot)),list.map(e=>entryRow(e,'logged'))),
      ib('plus',`Add to ${P.MEAL[m].toLowerCase()}`,()=>addSheet(d,m),{key:'add-'+m}));
  });
  // a next meal that is not among today's: tomorrow's, or none at all
  let foot=null;
  if(window.HOST&&d===App.today()&&next?.d!==d){
    const n=noPlan();
    foot=h('div',{class:'mfoot'},next?h('p',null,h('small',null,`Next: ${P.MEAL[next.meal].toLowerCase()} tomorrow`),h('b',null,next.name)):h('p',null,h('small',null,'Nothing more planned'),h('b',null,n.text)),
      next&&recipeHref(next)?h('a',{class:'btn',href:recipeHref(next),key:'next-open'},'Open recipe'):planBtn(next?'Open the plan':n.btn,{key:'next-plan'},''));
  }
  return panel(null,blocks,foot);
}
const planLink=(title,sub,lead,key)=>row({title,sub,lead,onclick:()=>HOST.send({op:'open',arg:'meals'}),key});
function weekPanel(d){
  if(d!==App.today())return null;
  const {week,prep,draft}=window.HOST?.more||{},buy=Object.values(P.st().shop).filter(i=>!i.bought&&!i.checked).length;
  return panel({title:'This week'},
    week&&planLink(week.planned?`${week.planned} ${P.plural(week.planned,'meal')} planned until Sunday`:'No meals planned until Sunday',week.open?`${week.open} still open`:null,icon('clock'),'w-plan'),
    prep&&planLink(`Prepare ${P.dayName(prep.d)||P.dweek(prep.d)}, ${prep.from} to ${prep.to}`,P.list(prep.what),icon('pot'),'w-prep'),
    row({title:buy?`${buy} ${P.plural(buy,'item')} to buy`:'Nothing on your shopping list',sub:draft?.items.length?`${draft.items.length} more in your draft for ${draft.label}`:null,lead:icon('shopping'),href:'#shopping',key:'w-shop'}));
}
// ---- water: Morrow keeps it, this page shows it and asks for changes; the answer comes back with the next plan ----
const litre=ml=>(ml/1000).toFixed(2);
const drink=arg=>HOST.ask('water',arg).catch(()=>App.toast('That did not work. Nothing was changed.'));
function waterPanel(d){
  const w=window.HOST?.more.water;
  if(!w||d!==App.today())return null;
  return panel({title:'Water',fig:h('span',null,h('b',null,litre(w.ml)),` / ${litre(w.target)} L`),action:txt('Edit',waterSheet,{key:'water-edit','aria-label':'Correct the amounts or change the target'})},
    h('div',{class:'water'},h('div',{class:'bar',role:'progressbar','aria-label':'Water today','aria-valuemin':'0','aria-valuemax':String(w.target),'aria-valuenow':String(Math.min(w.ml,w.target))},h('i',{style:`width:${Math.min(100,w.ml/w.target*100)}%`})),
      h('div',{class:'btns'},btn('+250 ml',()=>drink({ml:250}),'small',{key:'water-250'}),btn('+500 ml',()=>drink({ml:500}),'small',{key:'water-500'}),btn('Other amount',waterSheet,'small',{key:'water-own'}))));
}
let waterShow=null;
function waterSheet(){
  const s=sheet({title:'Water today',onclose:()=>{waterShow=null}}),own=P.numIn(null,'ml'),goal=P.numIn(HOST.more.water.target,'ml'),top=h('div',{class:'stack'}),num=x=>KN.parseNum(x.input.value);
  const add=()=>{const v=num(own);if(!(v>0&&v<=5000))return s.error('Enter an amount from 1 to 5,000 ml.');s.error('');own.input.value='';drink({ml:v})};
  const save=()=>{const v=num(goal);if(!(v>=250&&v<=10000))return s.error('Enter a target from 250 to 10,000 ml.');s.error('');drink({target:v}).then(()=>s.close())};
  waterShow=()=>{const w=HOST.more.water;if(!w)return;
    top.replaceChildren(h('p',null,h('b',null,litre(w.ml)+' L'),` of ${litre(w.target)} L`),w.list.length?h('div',{class:'rows'},[...w.list].reverse().map(x=>row({title:x.ml+' ml',sub:new Date(x.at).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'}),after:ib('close',`Remove ${x.ml} ml`,()=>drink({drop:x.id}))}))):h('p',{class:'soft'},'Nothing yet today.'))};
  waterShow();
  s.body(h('div',{class:'stack'},top,h('div',{class:'two'},field('Add another amount',own),field('Target a day',goal)),h('div',{class:'btns'},btn('Add this amount',add,'main'),btn('Save the target',save))));
}
function hints(){
  const use=P.prof().uses,list=KN.hints(P.st(),App.today()).filter(x=>x.kind!=='soon').filter(x=>!(x.kind==='backup'&&Syncing.on())).filter(x=>!Array.isArray(use)||!USE[x.kind]||use.includes(USE[x.kind]));
  const off=P.st().hints[COPY];
  if(Syncing.alone()&&!(off?.until&&off.until>App.today()))list.unshift({kind:'copy',key:COPY,text:Syncing.ALONE,sub:Syncing.ALONE_WHY,action:'sync'});
  if(Syncing.late()&&!(P.st().hints[LATE]?.until>App.today()))list.unshift({kind:'copy',key:LATE,text:Syncing.lateText(),sub:Syncing.line(),action:'sync'});
  const receipt=window.ReceiptUI?.waiting()&&row({title:'A receipt is waiting for your check',lead:icon('receipt'),href:'#receipt',key:'receipt-wait'});
  if(!list.length&&!receipt)return null;
  return panel({title:'Needs attention'},receipt,list.map(x=>{
    const lead=icon(LEAD[x.kind]||'alert');if(['blocked','soon'].includes(x.kind))lead.classList.add('check');
    return row({title:x.text,sub:x.sub,lead,href:GO[x.action]||'#pantry',after:ib('close','Hide: '+x.text,()=>run({t:'hint.dismiss',key:x.key,until:KN.addDays(App.today(),['blocked','soon'].includes(x.kind)||x.key===LATE?2:7)},{say:'Hidden for a few days'}))})}));
}
Views.today={
  render(){
    waterShow?.();
    const d=App.day(),day=KN.day(P.st(),d);
    if(App.wide())return{title:'Today',head:head(d),body:h('div',{class:'cols c21 overview'},h('div',{class:'stack'},mealList(d,day),weekPanel(d),sumPanel(d,day)),h('div',{class:'stack'},waterPanel(d),hints(),soon(d)))};
    const meals=KN.MEALS.map(m=>{
      const list=day.meals[m],sum=KN.sumN(list.map(e=>e.n));
      return panel({title:P.MEAL[m],lead:P.disc(m,'m'),fig:list.length?kcalFig(sum):null,action:ib('plus',`Add to ${P.MEAL[m].toLowerCase()}`,()=>addSheet(d,m),{key:'add-'+m})},
        planOf(d,m).map(x=>plannedRow(x)),list.map(e=>entryRow(e)));
    });
    return{title:'Today',head:head(d),body:h('div',{class:'cols c21'},h('div',{class:'stack mealcol'},nextPanel(d),meals),h('div',{class:'stack sumcol'},waterPanel(d),weekPanel(d),sumPanel(d,day),soon(d),hints()))};
  }};

// ---- add something to a meal ----
let addTab='recent'; // stays while the app is open
function addSheet(d,m){
  const name=P.MEAL[m].toLowerCase(),s=sheet({title:'Add to '+name,sub:d===App.today()?null:P.dweek(d),tall:true});
  const ctx={d,meal:m},all=KN.stock(P.st(),App.today()),home=all.filter(x=>x.state!=='blocked'),blocked=all.length-home.length;
  const batches=home.filter(x=>x.lot.kind==='batch'),foods=home.filter(x=>x.lot.kind!=='batch');
  const recipes=Object.values(P.st().recipes).sort((a,b)=>b.fav-a.fav||a.name.localeCompare(b.name));
  const foodRow=f=>{const u=Food.lastUsed(f),n=KN.nutrients(f,u.q,u.u);return row({title:f.name,sub:[f.brand,P.qty(u.q,u.u,true)].filter(Boolean).join(', '),fig:P.track()!=='none'&&n.kcal!==null?P.fig(P.nval('kcal',n.kcal),'kcal'):null,onclick:()=>Food.openFood(f,ctx)})};
  const lotRow=(x,find)=>row({title:P.mark(x.lot.name,find),sub:x.lot.kind==='batch'?`Cooked, ${P.qty(x.q,'portion')} left, ${P.LOC[x.lot.loc].toLowerCase()}`:Food.lotLine(x),
    lead:x.lot.kind==='batch'?P.disc('lunch','m'):P.deptDisc(P.deptOf(x.lot)),onclick:()=>x.food&&x.lot.kind==='food'?Food.openFood(x.food,{...ctx,lotId:x.lot.id}):batchSheet(x,ctx)});
  const recipeRow=(r,find)=>{const left=batches.filter(x=>x.lot.recipeId===r.id).reduce((a,x)=>a+x.q,0),k=KN.recipePortion(P.st(),r).partial.kcal;
    return row({title:P.mark(r.name,find),sub:left?`Recipe, ${P.qty(left,'portion')} cooked`:'Recipe, 1 portion',lead:Views.cook.disc(r),fig:P.track()!=='none'?P.sfig('kcal',k):null,onclick:()=>recipeSheet(r,ctx)})};
  const group=(t,rows)=>rows.length?h('div',{class:'sect'},h('h3',null,t),h('div',{class:'rows'},rows)):null;
  const tabs={
    recent:()=>{const fav=Object.values(P.st().foods).filter(x=>x.fav).sort((a,b)=>a.name.localeCompare(b.name)),rec=Food.recent(12).filter(x=>!x.fav);
      return [group('Cooked portions',batches.map(x=>lotRow(x))),group('Favourites',fav.map(foodRow)),group('Recent',rec.map(foodRow)),
        !fav.length&&!rec.length&&!batches.length&&h('p',{class:'soft'},'Type a name above. 106 basic foods such as Apfel or Reis are built in, and what you use shows up here next time.')]},
    recipes:()=>recipes.length?h('div',{class:'rows'},recipes.map(r=>recipeRow(r))):h('p',{class:'soft'},'No recipes yet. Add some under Cook.'),
    pantry:()=>[home.length?h('div',{class:'rows'},[...batches,...foods].map(x=>lotRow(x))):h('p',{class:'soft'},'Nothing in the pantry.'),
      blocked>0&&h('p',{class:'note'},`${blocked} ${P.plural(blocked,'item')} past the use-by date ${blocked===1?'is':'are'} not listed.`)]};
  let whole='';// the word for which all matches were asked for, not only the first five of each kind
  const own=(t,find)=>{const lots=[...batches,...foods].filter(x=>find.test(x.lot.name,x.food?.brand,x.food?.de)),rec=recipes.filter(r=>find.test(r.name)),n=whole===t?1e9:5,more=Math.max(0,lots.length-n)+Math.max(0,rec.length-n);
    return [...lots.slice(0,n).map(x=>lotRow(x,find)),...rec.slice(0,n).map(r=>recipeRow(r,find)),...more?[row({title:`Show ${more} more from the pantry and recipes`,lead:icon('plus'),onclick:()=>{whole=t;f.show()}})]:[]]};
  const f=Food.finder({ctx,own,placeholder:'Food, recipe or pantry item',pick:x=>Food.openFood(x,ctx),start:()=>{
    const box=h('div',{class:'stack'}),show=k=>{addTab=k;box.replaceChildren(...[tabs[k]()].flat(9).filter(Boolean))};show(addTab);
    return h('div',{class:'stack'},
      h('div',{class:'btns three'},h('button',{type:'button',class:'btn',onclick:()=>{App.scanFor={d,meal:m,label:'Adding to '+name,back:'#today'};go('#scan')}},'Scan barcode'),
        btn('Type in calories',()=>quickSheet(d,m)),btn('Copy a past meal',()=>copySheet(d,m))),
      choice({label:'Choose from',hide:true,cls:'tabs',options:[['recent','Recent'],['recipes','Recipes'],['pantry','Pantry']],value:addTab,onchange:show}).el,box)}});
  s.body(h('div',{class:'stack'},f.form,f.out));
}
// "384 kcal, 21 g protein" for q portions; a sum with unknown parts says "at least"
function valText(n,partial,q){
  const part=(k,u)=>n?.[k]!=null?P.nval(k,n[k]*q)+u:partial?.[k]?.v!=null?'at least '+P.nval(k,partial[k].v*q)+u:null;
  return [part('kcal',' kcal'),part('protein',' g protein')].filter(Boolean).join(', ')||'no values known';
}
const mealPick=(d,meal)=>choice({label:'Meal'+(d===App.today()?'':', '+P.dweek(d)),options:Object.entries(P.MEAL),value:meal});
const logged=(meal,s,after)=>x=>{if(run(x,{say:`Added to ${P.MEAL[meal].toLowerCase()}`,sheet:s})){closeAll();after?.()}};

// a cooked batch, or stock without a linked food
function batchSheet(x,{d=App.today(),meal=P.mealNow(),after}={}){
  const l=x.lot,U=P.lotUnit(l),s=sheet({title:l.name,sub:P.qty(x.q,U)+' left, '+P.LOC[l.loc].toLowerCase()}),left=h('p',{class:'note','aria-live':'polite'});
  const a=amount({food:null,units:[[U,U==='pc'?'piece':U]],q:Math.min(['g','ml'].includes(U)?100:1,x.q),u:U,onchange:g=>{left.textContent=g?Food.stockAfter(x,g.q):''},result:q=>{
    if(q===null)return 'Enter an amount.';
    if(q>x.q+.001)return `Only ${P.qty(x.q,U)} left.`;
    return P.track()==='none'?P.qty(q,U):`${P.qty(q,U)}: ${valText(l.n,l.partial,q)}`}});
  const mc=mealPick(d,meal);
  s.body(h('div',{class:'stack'},h('div',null,a.el,left),U==='pack'&&h('p',{class:'note'},'The size of this pack is not known, so 1 is the whole pack. Enter 0.5 for half of it, or give the size in the pantry under “Counted in”.'),mc.el));
  s.foot(btn('Log as eaten',()=>{const g=a.get();if(!g)return s.error('Enter an amount above 0.');
    logged(mc.value,s,after)({t:'diary.add',d,meal:mc.value,lotId:l.id,q:g.q,u:U})},'main',{'data-once':true}));
}
// one portion of a recipe: from cooked portions when there are some, else in the diary only
function recipeSheet(r,{d=App.today(),meal=P.mealNow(),after}={}){
  const val=KN.recipePortion(P.st(),r),lots=KN.stock(P.st(),App.today()).filter(x=>x.lot.kind==='batch'&&x.lot.recipeId===r.id&&x.state!=='blocked');
  const s=sheet({title:r.name,sub:'Recipe'}),left=h('p',{class:'note','aria-live':'polite'});
  let auto=true;
  const sel=h('select',{class:'in',onchange:()=>{auto=false;a.update()}},lots.map(x=>h('option',{value:x.lot.id},`Cooked ${P.dnear(x.lot.cooked)}: ${Food.lotLine(x)}`)),h('option',{value:''},'Not from the pantry'));
  const lot=()=>lots.find(x=>x.lot.id===sel.value)||null;
  const bare=r.ing.filter(i=>i.q===null).map(i=>i.n);
  const a=amount({food:null,units:[['portion','portion']],q:1,u:'portion',result:q=>{
    if(auto)sel.value=lots.find(x=>x.q>=(q||0)-.001)?.lot.id||'';
    const x=lot();left.textContent=x?q?Food.stockAfter(x,q):'':lots.length?'The pantry stays as it is.':'No cooked portions at home, so only the diary changes. The ingredients stay in the pantry.';
    if(q===null)return 'Enter an amount.';
    if(x&&q>x.q+.001)return `Only ${P.qty(x.q,'portion')} left there.`;
    return P.track()==='none'?P.qty(q,'portion'):`${P.qty(q,'portion')}: ${x?valText(x.lot.n,x.lot.partial,q):valText(val.n,val.partial,q)}`}});
  const mc=mealPick(d,meal);
  s.body(h('div',{class:'stack'},a.el,mc.el,h('div',null,lots.length?field('Take it from',sel):null,left),
    !lots.length&&P.track()!=='none'&&bare.length>0&&h('p',{class:'note'},`Not counted, because the recipe gives no amount: ${P.list(bare)}.`)));
  s.foot(h('div',{class:'btns'},d===App.today()&&btn('I just cooked it',()=>{s.close();Cooking.justCooked(r,{meal:mc.value,after})}),
    btn('Log as eaten',()=>{const g=a.get(),x=lot();if(!g)return s.error('Enter an amount above 0.');
      if(x&&g.q>x.q+.001)return s.error(`Only ${P.qty(x.q,'portion')} left there. Lower the amount or choose “Not from the pantry”.`);
      logged(mc.value,s,after)({t:'diary.add',d,meal:mc.value,q:g.q,u:'portion',...(x?{lotId:x.lot.id}:{recipeId:r.id})})},'main',{'data-once':true})));
}
function quickSheet(d,m,planned){
  const s=sheet({title:planned?'Add nutrition':'Type in calories',sub:'For '+P.MEAL[m].toLowerCase()});
  const name=input({value:planned?.name||'',placeholder:'What was it?',autocapitalize:'sentences'}),n={};
  for(const k of P.MACROS)n[k]=numIn(null,P.NUT[k][1]);
  const save=()=>{
    if(!name.value.trim()){s.error('Enter a name.');name.focus();return}
    const v={};for(const k of P.MACROS){const t=n[k].input.value.trim(),x=KN.parseNum(t);if(t&&x===null){s.error(`${P.NUT[k][0]}: enter a number, or leave it empty.`);n[k].input.focus();return}v[k]=t?x:null}
    if(run({t:'diary.add',d,meal:m,name:name.value,n:v,...(planned&&{slot:planned.slot})},{say:`Added to ${P.MEAL[m].toLowerCase()}`,sheet:s}))closeAll();
  };
  s.body(h('form',{class:'stack',onsubmit:e=>{e.preventDefault();save()}},field('Name',name),
    h('div',{class:'two'},P.MACROS.map(k=>field(P.NUT[k][0],n[k],'optional'))),h('p',{class:'note'},'Empty means unknown, not 0.'),h('button',{type:'submit',hidden:true})));
  s.foot(btn('Add to '+P.MEAL[m].toLowerCase(),save,'main'));(planned?n.kcal.input:name).focus();
}
function copySheet(d,m){
  const s=sheet({title:'Copy to '+P.MEAL[m].toLowerCase(),tall:true}),out=h('div');
  const show=from=>{
    const list=[];
    for(let i=0;i<=21&&list.length<14;i++){const x=KN.addDays(d,-i);if(i===0&&from===m)continue;const e=KN.day(P.st(),x).meals[from];if(e.length)list.push([x,e])}
    out.replaceChildren(list.length?h('div',{class:'rows'},list.map(([x,e])=>row({title:e.map(y=>y.name).join(', '),sub:P.dayName(x)||P.dweek(x),fig:kcalFig(KN.sumN(e.map(y=>y.n))),onclick:()=>{
      if(run({t:'diary.copy',entryIds:e.map(y=>y.id),d,meal:m},{say:`Copied to ${P.MEAL[m].toLowerCase()}`,sheet:s}))closeAll()}})))
      :h('p',{class:'soft'},`No ${P.MEAL[from].toLowerCase()} in the last three weeks.`));
  };
  const c=choice({label:'Meal to copy',hide:true,cls:'tabs',options:Object.entries(P.MEAL),value:m,onchange:show});
  s.body(h('div',{class:'stack'},c.el,out,h('p',{class:'note'},'Copying does not take anything from the pantry.')));show(m);
}
function entrySheet(id){
  const e=P.st().diary[id];if(!e)return;
  const f=P.food(e.foodId),s=sheet({title:e.name,sub:e.moveIds.length?'Taken from the pantry':'Nothing taken from the pantry'});
  let a=null;
  if(e.q){
    const base=f?P.unitsFor(f):[],units=[...base,[e.u,({pc:'piece',portion:e.foodId?'serving':'portion'})[e.u]||e.u]].filter((u,i,l)=>l.findIndex(v=>v[0]===u[0])===i&&(u[0]===e.u||Food.conv(f,1,u[0],e.u)!==null));
    a=amount({food:f,units,q:e.q,u:e.u,result:(q,u)=>{
      if(q===null)return 'Enter an amount.';if(P.track()==='none')return P.qty(q,u,!!e.foodId);
      const k=Food.conv(f,q,u,e.u)/e.q,b=[e.n.kcal!==null&&P.nval('kcal',e.n.kcal*k)+' kcal',e.n.protein!==null&&P.nval('protein',e.n.protein*k)+' g protein'].filter(Boolean);
      return `${P.qty(q,u,!!e.foodId)}: ${b.length?b.join(', '):'no values known'}`}});
  }
  const mc=choice({label:'Meal',options:Object.entries(P.MEAL),value:e.meal}),d=input({type:'date',value:e.d}),note=input({value:e.note||''});
  s.body(h('div',{class:'stack'},a?.el,mc.el,h('div',{class:'two'},field('Day',d),field('Note',note,'optional')),
    P.track()!=='none'&&label([{head:'this entry',sum:P.asSum(e.n)}],{keys:P.track()==='all'?KN.NKEYS:P.MACROS,unknown:'Not known'})));
  s.foot(h('div',{class:'btns'},btn('Delete entry',()=>{if(run({t:'diary.del',entryId:id},{say:'Deleted'+(e.moveIds.length?', stock put back':''),sheet:s}))s.close()},'red'),
    btn('Save changes',()=>{
      const g=a?.get();if(a&&!g)return s.error('Enter an amount above 0.');
      if(!d.value)return s.error('Choose a day.');
      const op={t:'diary.edit',entryId:id,d:d.value,meal:mc.value,note:note.value,...(g&&(g.q!==e.q||g.u!==e.u)?g:{})};
      if(run(op,{say:'Saved',sheet:s}))s.close()},'main')));
}
window.Diary={batchSheet,recipeSheet};
})();
