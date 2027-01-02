// Overview in a wide window: what comes next, the meals of the day, the week, and beside them nutrition, water, shopping and what should
// be used. Nothing on it moves when something is ticked; only "Use soon" scrolls when it is long. The phone has its own page (today.js).
(function(){'use strict';
const {h,icon,sheet,run}=App;
const {btn,txt,ib,row,panel}=P;
const MAIN=['breakfast','lunch','dinner'],ORDER=['breakfast','lunch','snack','dinner'],TIME={breakfast:8,lunch:12.5,snack:16,dinner:19},OVER={breakfast:10.5,lunch:14.5,snack:17.5,dinner:22};
const hour=t=>{const [a,b]=String(t||'').split(':').map(Number);return a+(b||0)/60};
const minutes=r=>r?.total?r.total>=60?`${Math.floor(r.total/60)} h${r.total%60?` ${r.total%60} min`:''}`:`${r.total} min`:null;
const recipeOfEntry=e=>P.st().recipes[e.recipeId||P.st().lots[e.lotId]?.recipeId]||null;
const svg=text=>{const x=document.createElement('span');x.className='glass';x.setAttribute('aria-hidden','true');x.innerHTML=text;return x};
// a glass, w and h in a 32 by 32 field, filled to two thirds
const glass=(w,t)=>{const l=16-w/2,k=w*.12,y=t+(29-t)*.34,at=v=>k*(v-t)/(29-t);
  return svg(`<svg viewBox="0 0 32 32" width="32" height="32"><path d="M${l+at(y)} ${y}H${32-l-at(y)}L${32-l-k} 29H${l+k}Z" fill="currentColor" opacity=".38"/><path d="M${l} ${t}H${32-l}L${32-l-k} 29H${l+k}Z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"/></svg>`)};

// ---- the meal the page is about ----
function lead(d){
  const today=App.today(),now=new Date().getHours()+new Date().getMinutes()/60;
  const next=(day,late)=>Diary.planOf(day).filter(x=>!x.ok&&(!late||now<(x.t?hour(x.t)+1:OVER[x.meal]))).sort((a,b)=>(a.meal==='snack')-(b.meal==='snack')||(a.t?hour(a.t):TIME[a.meal])-(b.t?hour(b.t):TIME[b.meal]))[0];
  if(d===today)return next(d,true)||next(KN.addDays(d,1));
  return d>today?next(d):null;
}
function face(r,meal){return r?P.dish(r,'fpic'):h('span',{class:'fpic none t-'+meal},icon('m-'+meal))}
function feature(d){
  const x=lead(d),today=App.today();
  if(!x){
    if(d<today){
      const e=KN.MEALS.flatMap(m=>KN.day(P.st(),d).meals[m]).filter(recipeOfEntry).at(-1),r=e&&recipeOfEntry(e);
      if(!r)return h('section',{class:'panel feat blank'},h('div',{class:'ftext'},h('small',null,P.dweek(d)),h('h2',null,'Nothing from a recipe was logged'),h('p',{class:'soft'},'Meals you forgot can still be added below.')));
      return h('section',{class:'panel feat'},face(r,e.meal),h('div',{class:'ftext'},h('small',null,'Eaten, '+P.MEAL[e.meal].toLowerCase()),h('h2',null,e.name),h('p',{class:'ffacts'},[minutes(r),e.n.kcal!=null&&P.nval('kcal',e.n.kcal)+' kcal',e.n.protein!=null&&P.nval('protein',e.n.protein)+' g protein'].filter(Boolean).join(' · ')),
        h('div',{class:'btns fbtns'},h('a',{class:'btn',href:'#cook/'+encodeURIComponent(r.id),key:'f-open'},'Open recipe'))));
    }
    const n=window.HOST?Diary.noPlan():{text:'Add what you ate below.'};
    return h('section',{class:'panel feat blank'},h('div',{class:'ftext'},h('small',null,d===today?'Next meal':P.dweek(d)),h('h2',null,'Nothing planned yet'),h('p',{class:'soft'},n.text),window.HOST&&h('div',{class:'btns fbtns'},Diary.planBtn(n.btn,{key:'f-plan'}))));
  }
  const r=Diary.recipeOf(x),val=r&&KN.recipePortion(P.st(),r).partial,cook=x.kind==='cook'&&!x.done&&r,n=x.portions||r?.serves;
  const need=cook?P.lack(r,n):null,away=need?.list.length||0,link='#cook/'+encodeURIComponent(x.recipeId||'');
  const when=[x.d===d?null:'Tomorrow',P.MEAL[x.meal],x.t].filter(Boolean).join(' · ');
  const facts=[cook&&minutes(r),n&&cook&&P.qty(n,'portion'),val?.kcal.v!=null&&P.nval('kcal',val.kcal.v)+' kcal',val?.protein.v!=null&&P.nval('protein',val.protein.v)+' g protein'].filter(Boolean).join(' · ')||Diary.how(x)||'Planned';
  const have=!cook?r&&h('p',{class:'favail ok'},icon('check'),x.done?'Cooked and ready to heat up':'From cooked portions'):away
    ?h('p',{class:'favail'},icon('shopping'),h('span',null,h('b',null,`${away} of ${need.miss.length} ingredients missing`),need.todo.length?away>need.todo.length?`, ${away-need.todo.length} on your list`:'':', on your shopping list'))
    :h('p',{class:'favail ok'},icon('check'),`All ${need.miss.length} ingredients are at home`);
  const start=main=>h('a',{class:'btn'+(main?' main':''),href:link+'/go',key:'f-go'},'Start cooking'),open=r&&h('a',{class:'btn',href:link,key:'f-open'},'Recipe');
  const log=d<=today&&x.d===d?Diary.logBtn(x):null;if(log){log.classList.remove('small');log.classList.add('main')}
  const acts=!r?[log,Diary.planBtn('Open the plan',{key:'f-plan'},'')]:!cook?[log||null,open]:away?[need.todo.length?btn(`Add ${need.todo.length} to Shopping`,()=>run({t:'shop.add',items:P.lackItems(need.todo,[r.name])},{say:`${need.todo.length} on the shopping list`}),'main',{key:'f-shop'})
    :h('a',{class:'btn main',href:'#shopping',key:'f-shop'},'Go to Shopping'),start(),open]:[start(true),open];
  return h('section',{class:'panel feat'},face(r,x.meal),h('div',{class:'ftext'},h('small',null,when),h('h2',null,x.name),h('p',{class:'ffacts'},facts),have,h('div',{class:'btns fbtns'},acts)));
}

// ---- the meals of the day, one row each ----
const clock=ms=>new Date(ms).toLocaleTimeString('en-GB',{hour:'2-digit',minute:'2-digit'});
function mealRow(d,m,day,skip){
  const list=day.meals[m],plan=Diary.planOf(d,m).filter(x=>x.slot!==skip?.slot);
  if(!list.length&&!plan.length&&skip?.d===d&&skip.meal===m)return null;
  const items=[...plan,...list],one=items[0],r=plan[0]?Diary.recipeOf(plan[0]):list[0]&&recipeOfEntry(list[0]);
  const pic=r?P.dish(r,'mpic'):h('span',{class:'mpic none t-'+m},icon('m-'+m));
  const sum=KN.sumN(list.map(e=>e.n)),est=plan.map(x=>Diary.recipeOf(x)).filter(Boolean).map(y=>KN.recipePortion(P.st(),y).partial.kcal.v).filter(v=>v!=null),kcal=list.length?sum.kcal.v:est.length?est.reduce((a,b)=>a+b,0):null;
  const time=plan[0]?.t||(list[0]&&KN.ymd(new Date(list[0].at))===d?clock(list[0].at):null);
  const many=()=>{const s=sheet({title:P.MEAL[m],body:h('div',{class:'rows'},plan.map(x=>row({title:x.name,sub:Diary.stateText(x),after:x.d<=App.today()&&Diary.logBtn(x)})),list.map(e=>row({title:e.name,sub:e.q?P.qty(e.q,e.u,!!e.foodId):'Quick entry',fig:e.n.kcal!=null?P.fig(P.nval('kcal',e.n.kcal),'kcal'):null,onclick:()=>{s.close();Diary.entrySheet(e.id)}})))})};
  const open=!one?()=>Diary.addSheet(d,m):items.length>1?many:plan[0]?r?()=>App.go('#cook/'+encodeURIComponent(r.id)):null:()=>Diary.entrySheet(list[0].id);
  const state=list.length&&!plan.length?h('span',{class:'mst yes'},icon('check'),'Eaten'):plan.length?h('span',{class:'mst'},plan[0].ok?'Eaten, not logged':plan[0].kind==='cook'&&!plan[0].done?'Planned':Diary.how(plan[0])||'Planned'):null;
  const text=[h('span',{class:'mw'},h('b',null,P.MEAL[m]),time&&h('small',null,time)),pic,h('span',{class:'mn'+(one?'':' soft')},one?items.map(x=>x.name).join(', '):d<App.today()?'Nothing logged':'Nothing planned')];
  const act=plan[0]&&plan[0].d<=App.today()?Diary.logBtn(plan[0]):null;
  return h('div',{class:'mrow'},open?h('button',{type:'button',class:'tap',onclick:open,key:'m-'+m},text):h('div',{class:'still'},text),act||state,h('span',{class:'mk'},kcal!=null&&P.track()!=='none'?[P.nval('kcal',kcal),h('small',null,' kcal')]:''),
    ib('plus',`Add to ${P.MEAL[m].toLowerCase()}`,()=>Diary.addSheet(d,m),{key:'add-'+m}));
}
function meals(d,day,skip){
  const rows=ORDER.map(m=>mealRow(d,m,day,skip)).filter(Boolean),near=P.dayName(d);
  return h('section',{class:'panel mlist'},h('div',{class:'phead'},h('h2',null,near?near==='Today'?'Today’s meals':near+'’s meals':'Meals')),rows);
}

// ---- the week, one column a day ----
const WORD={eaten:'eaten',planned:'planned',out:'eating out',skip:'skipped',open:'nothing planned',free:'nothing planned'};
function coverage(d){
  const mon=KN.monday(d),c={},days=Array.from({length:7},(_,i)=>KN.addDays(mon,i)).filter(x=>c[x]=Plan.day(x)?.cover);
  if(days.length<7)return null;
  const today=App.today(),open=days.filter(x=>x>=today).flatMap(x=>c[x].map((s,i)=>s==='open'||s==='free'?P.dayName(x)==='Today'?MAIN[i]:`${P.D(x,{weekday:'short'})} ${MAIN[i]}`:null)).filter(Boolean);
  // what was logged without a plan counts as eaten too
  const state=(x,i)=>c[x][i]!=='eaten'&&x<=today&&KN.day(P.st(),x).meals[MAIN[i]].length?'eaten':x<today&&c[x][i]==='open'?'free':c[x][i];
  return h('section',{class:'panel cover'},h('div',{class:'phead'},h('h2',null,mon===KN.monday(today)?'This week':'Week of '+P.D(mon,{day:'numeric',month:'short'})),h('span',{class:'soft cnote'},open.length?`Not planned yet: ${open.slice(0,2).join(', ')}${open.length>2?` and ${open.length-2} more`:''}`:'Every meal is planned'),txt('Open the plan',()=>HOST.send({op:'open',arg:'meals'}),{key:'c-plan'})),
    h('div',{class:'cgrid'},h('div',{class:'clab','aria-hidden':'true'},h('span'),MAIN.map(m=>h('span',null,P.MEAL[m]))),
      days.map(x=>h('button',{type:'button',class:'cday'+(x===today?' now':''),key:'c-'+x,'aria-pressed':String(x===d),onclick:()=>Diary.setDay(x),'aria-label':P.dweek(x)+': '+MAIN.map((m,i)=>`${m} ${WORD[state(x,i)]}`).join(', ')},
        h('b',null,P.D(x,{weekday:'short'}),' ',h('span',null,+x.slice(8))),MAIN.map((m,i)=>h('i',{class:'s-'+state(x,i),title:`${P.MEAL[m]}: ${WORD[state(x,i)]}`},state(x,i)==='eaten'&&icon('check'),state(x,i)==='open'&&'Open',state(x,i)==='out'&&'Out',state(x,i)==='skip'&&'Skip'))))));
}

// ---- nutrition: logged, still planned, and what has no values ----
function nutrition(d,day){
  if(P.track()==='none')return null;
  const tg=P.prof().targets||{},today=App.today(),plan=d>=today?Diary.planOf(d).filter(x=>!x.ok):[],eaten=Diary.planOf(d).filter(x=>x.ok).length;
  const known=plan.map(x=>Diary.recipeOf(x)).filter(Boolean).map(r=>KN.recipePortion(P.st(),r).partial),dark=plan.length-known.filter(p=>p.kcal.v!==null).length;
  const get=k=>({log:day.sum[k].v,plan:known.some(p=>p[k].v!==null)?known.reduce((a,p)=>a+(p[k].v||0),0):null});
  const figs=Object.fromEntries(P.MACROS.map(k=>[k,get(k)])),noVal=day.sum.kcal.total-day.sum.kcal.known;
  const bar=(k,big)=>{const {log,plan:p}=figs[k],goal=tg[k]||Math.max(1,(log||0)+(p||0)),a=Math.min(100,(log||0)/goal*100),b=Math.min(100-a,(p||0)/goal*100);
    return h('div',{class:'nbar'+(big?' xl':''),role:'img','aria-label':`${P.NUT[k][0]}: ${log===null?'nothing':P.nval(k,log)} logged, ${p===null?'nothing':P.nval(k,p)} planned${tg[k]?`, target ${P.nval(k,tg[k])}`:''}`},h('i',{style:`width:${a}%`}),h('i',{class:'plan',style:`width:${b}%`}))};
  const k=figs.kcal,future=d>today,main=future?k.plan:k.log;
  const gaps=[noVal>0&&`${noVal} logged ${P.plural(noVal,'item')} without values`,dark>0&&`${dark} planned ${P.plural(dark,'meal')} without values`,eaten>0&&`${eaten} eaten ${P.plural(eaten,'meal')} not logged`].filter(Boolean);
  return h('section',{class:'panel nutri'},h('div',{class:'phead'},h('h2',null,future?'Planned nutrition':'Nutrition'),day.logged>0&&txt('Details',()=>detail(d,day),{key:'n-more'}),h('a',{class:'txt',href:'#more/values',key:'n-goal'},Object.keys(tg).length?'Targets':'Set targets')),
    h('div',{class:'ntop'},h('p',{class:'nk'},h('b',null,main===null?'–':P.nval('kcal',main)),h('span',null,tg.kcal?` of ${P.nval('kcal',tg.kcal)} kcal`:' kcal')),
      h('p',{class:'nleg'},!future&&h('span',null,h('i'),'Logged'),h('span',null,h('i',{class:'plan'}),k.plan===null?'Nothing planned':future?'Planned, estimate':`Planned, estimate ${P.nval('kcal',k.plan)}`))),bar('kcal',true),
    h('div',{class:'nm'},P.MACROS.slice(1).map(m=>{const x=figs[m],v=future?x.plan:x.log;return h('div',null,h('p',null,h('span',null,P.SHORT[m]),h('b',null,v===null?'–':P.nval(m,v),h('small',null,tg[m]?` / ${P.nval(m,tg[m])} g`:' g'))),bar(m))})),
    gaps.length?h('p',{class:'nfoot'},gaps.join(', ')+'.'):null);
}
function detail(d,day){sheet({title:'Nutrition, '+P.dweek(d),body:[P.label([{head:'Logged',sum:day.sum}],{keys:P.track()==='all'?KN.NKEYS:P.MACROS,targets:P.prof().targets,unknown:'–'}),h('p',{class:'note'},P.gaps(day.sum))]})}

// ---- water ----
function water(d){
  if(d>App.today())return null;const w=Plan.water(d);
  const last=w.list.at(-1),pct=Math.min(100,w.ml/w.target*100);
  const add=(ml,text,pic)=>h('button',{type:'button',class:'gl',key:'w-'+ml,onclick:()=>Diary.drink({ml}),'aria-label':`${text}, add ${ml} ml`},pic,h('span',null,h('b',null,text),h('small',null,ml+' ml')));
  return h('section',{class:'panel wat'},h('div',{class:'phead'},h('h2',null,'Water'),h('p',{class:'wfig'},h('b',null,Diary.litre(w.ml)),` of ${Diary.litre(w.target)} L`),txt('Undo',()=>last&&Diary.drink({drop:last.id}),{key:'w-undo',disabled:!last,'aria-label':last?`Undo the last ${last.ml} ml`:'Nothing to undo'})),
    h('div',{class:'wbar',role:'progressbar','aria-label':'Water today','aria-valuemin':'0','aria-valuemax':String(w.target),'aria-valuenow':String(Math.min(w.ml,w.target))},h('i',{style:`width:${pct}%`})),
    h('div',{class:'gls'},add(w.glasses[0],'Small glass',glass(15,9)),add(w.glasses[1],'Large glass',glass(20,3)),h('button',{type:'button',class:'gl own',key:'w-own',onclick:Diary.waterSheet},h('span',null,h('b',null,'Other'),h('small',null,'Amount, target')))));
}
// another day has no water: what has to be prepared for it stands there
function prepare(d){
  if(d<=App.today())return null;
  const list=Diary.planOf(d),cook=list.filter(x=>x.kind==='cook'&&!x.done),heat=list.filter(x=>x.kind==='left'),min=cook.reduce((a,x)=>a+(Diary.recipeOf(x)?.total||0),0),prep=Plan.prep();
  return h('section',{class:'panel prep'},h('div',{class:'phead'},h('h2',null,'To prepare'),min>0&&h('p',{class:'soft ptime'},minutes({total:min})+' in total')),
    h('div',{class:'lrows'},cook.map(x=>h('a',{class:'lrow',href:'#cook/'+encodeURIComponent(x.recipeId),key:'pr-'+x.slot},h('b',null,x.name),h('span',null,[P.MEAL[x.meal],minutes(Diary.recipeOf(x))].filter(Boolean).join(', ')))),
      heat.map(x=>h('div',{class:'lrow'},h('b',null,x.name),h('span',null,'Heat up'))),!cook.length&&!heat.length&&h('p',{class:'soft lnone'},'Nothing to cook on this day.'),
      prep?.d===d&&h('div',{class:'lrow'},h('b',null,`Cooking ahead, ${prep.from} to ${prep.to}`),h('span',null,P.list(prep.what)))));
}

// ---- what the meals of the day still need ----
function shopping(d){
  if(d<App.today())return null;
  const {cook,blind,list,todo}=Diary.needFor([d]),names=cook.map(c=>c.r.name),today=d===App.today();
  // a planned dish whose recipe is not here: what Morrow put on the list for it still counts, and its absence never reads as "nothing to buy"
  const listed=Object.values(P.st().shop).filter(i=>!i.bought&&i.need.some(n=>blind.includes(n))&&!list.some(m=>KN.normName(m.ing.n)===KN.normName(i.name)));
  const n=list.length+listed.length,on=n-todo.length,all=[...names,...blind];
  const head=n?`${n} ${P.plural(n,'ingredient')} missing`:blind.length?'Ingredients not checked':cook.length?'Everything is available':'Nothing to buy';
  const sub=!all.length?today?'no meal left to cook':'no meal to cook':!n?(blind.length?'no recipe for '+P.list(blind):'for '+P.list(names)):!todo.length?`${n===1?'':n===2?'both ':'all '}on your list`:on?`${on} on your list`:'not on your list yet';
  const act=todo.length?btn(on?`Add the other ${todo.length}`:'Add to Shopping',()=>run({t:'shop.add',items:P.lackItems(todo,names)},{say:`${todo.length} on the shopping list`}),'small main',{key:'s-add'}):h('a',{class:'txt',href:'#shopping',key:'s-open'},'Open Shopping');
  return h('section',{class:'panel shopt'},h('div',{class:'phead'},h('h2',null,today?'Shopping for today':'Shopping for this day'),act),
    h('p',{class:'sline '+(n||blind.length?'':'ok')},icon(n||blind.length?'shopping':'check'),h('span',null,h('b',null,head),h('small',null,sub))),
    n>0&&h('div',{class:'lrows'},list.slice(0,3).map(m=>h('div',{class:'lrow'},h('b',null,m.ing.n),h('span',null,m.basket?'In the basket':m.on.length?'':'Not on your list'),h('em',null,m.short?P.qty(m.short.q,m.short.u):''))),listed.slice(0,Math.max(0,3-list.length)).map(i=>h('div',{class:'lrow'},h('b',null,i.name),h('span',null,i.checked?'In the basket':''),h('em',null,i.q?P.qty(i.q,i.u):''))),n>3&&h('a',{class:'lmore',href:'#shopping',key:'s-more'},`${n-3} more`)));
}

// ---- what should be used soon, with a recipe that takes it ----
const RANK={soon:0,check:1,blocked:2};
function useSoon(d){
  const all=KN.stock(P.st(),App.today()).filter(s=>['soon','check','blocked'].includes(s.state)).sort((a,b)=>RANK[a.state]-RANK[b.state]||String(a.lot.date.d).localeCompare(String(b.lot.date.d))),rated=KN.suggest(P.st(),App.today(),{});
  const idea=s=>s.state==='blocked'||s.lot.kind==='batch'?null:rated.map(x=>({x,n:x.missing.filter(m=>m.short||m.status==='none').length})).filter(({x})=>x.recipe.ing.some(i=>i.foodId&&i.foodId===s.lot.foodId||KN.normName(i.n)===KN.normName(s.lot.name))).sort((a,b)=>a.n-b.n)[0]?.x.recipe;
  return h('section',{class:'panel usoon'},h('div',{class:'phead'},h('h2',null,'Use soon'),all.length>0&&h('a',{class:'txt',href:'#pantry/dates',key:'u-all'},'Show in Pantry')),
    h('div',{class:'ulist','data-pane':'soon'},all.length?all.map(s=>{const r=idea(s);return h('div',{class:'urow'},h('button',{type:'button',class:'tap',onclick:()=>Pantry.open(s.lot.id),key:'u-'+s.lot.id},h('span',{class:'un'},h('b',null,s.lot.name),h('small',null,P.qty(s.q,P.lotUnit(s.lot)))),h('span',{class:'ud'},P.until(s))),
      r?h('a',{class:'ur',href:'#cook/'+encodeURIComponent(r.id),key:'ur-'+s.lot.id,title:r.name},r.name):h('span',{class:'ur soft'},s.state==='blocked'?'Throw it away':''))}):h('p',{class:'soft lnone'},'Nothing in your pantry is close to its date.')));
}

window.Overview={
  render(d,day,head){
    Diary.refreshWater();
    const notes=d===App.today()?Diary.hintBody():[],x=lead(d);
    return{title:'Overview',stands:true,head,actions:[notes.length>0&&btn(`${notes.length} ${P.plural(notes.length,'note')}`,()=>sheet({title:'Worth a look',body:h('div',{class:'rows'},Diary.hintBody())}),'small',{key:'notes'})].filter(Boolean),
      body:h('div',{class:'ov'},h('div',{class:'ovl'},feature(d),meals(d,day,x),coverage(d)),h('div',{class:'ovr'},nutrition(d,day),water(d),prepare(d),shopping(d),useSoon(d)))};
  }};
})();
