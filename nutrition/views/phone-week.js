// The week on the phone: seven days one under the other, from today on. A page behind Today (#today/week), not a tab.
// Meals read and act exactly as on Today (phone-today.js).
(function(){'use strict';
const {h,icon,sheet,run}=App;
const {btn,row,ib}=P,go_=App.go;
let shift=0,on=false,y=0; // shift: weeks from the one that starts today. y: where the page stood when it was left

function dayCard(d){
  const T=PhoneToday,today=App.today(),day=KN.day(P.st(),d),cal=Plan.day(d)?.cal||[],prep=Plan.prep(),near=P.dayName(d);
  const meals=KN.MEALS.map(m=>T.info(d,m,day));
  // the snack has a row only when there is one
  const shown=meals.filter(i=>i.m!=='snack'||i.state!=='empty');
  const min=meals.reduce((a,i)=>a+(i.x&&T.toCook(i.x)?T.recipeOf(i.x).total||0:0),0);
  const foot=[prep?.d===d&&`Cooking ahead ${prep.from} to ${prep.to}: ${P.list(prep.what)}`,d>=today&&min>0&&`Cooking time ${T.minutes(min)}`].filter(Boolean);
  const addSnack=shown.length<4&&h('button',{type:'button',class:'txt',key:`pw-snack-${d}`,'aria-label':'Add a snack on '+P.dweek(d),onclick:()=>d>today?T.pickRecipe(d,'snack'):T.open(d,'snack')},icon('plus'),'Add snack');
  return h('section',{class:'pw-day'+(d===today?' now':''),'aria-label':P.dweek(d)},
    h('div',{class:'pw-head'},h('h2',null,near?near+', ':'',P.D(d,near?{day:'numeric',month:'short'}:{weekday:'long',day:'numeric',month:'short'})),
      cal.map(c=>h('span',{class:'pw-cal'},[c.t,c.name].filter(Boolean).join(' ')))),
    shown.map(i=>T.mealRow(i,'pw-meal',`pw-${d}-${i.m}`)),
    (foot.length||addSnack)&&h('div',{class:'pw-foot'},h('p',null,foot.map(t=>h('span',null,t))),addSnack));
}
// what the shown days still need, counted together so that two meals do not both rely on the same pack
function summary(days){
  const T=PhoneToday,list=days.filter(d=>d>=App.today()).flatMap(d=>Diary.planOf(d).filter(T.toCook));
  if(!list.length)return null;
  const need=Diary.needFor(days.filter(d=>d>=App.today()));
  const min=list.reduce((a,x)=>a+(T.recipeOf(x).total||0),0),names=[...new Set(list.map(x=>T.recipeOf(x).name))],n=need.list.length;
  return h('section',{class:'panel pw-sum'},
    row({title:`${list.length} ${P.plural(list.length,'meal')} to cook`,sub:[min&&T.minutes(min)+' in all','Review preparation'].filter(Boolean).join(' · '),lead:icon('pot'),after:icon('right'),key:'pw-prep',onclick:()=>prepSheet(list)}),
    row({title:n?`${n} ${P.plural(n,'ingredient')} missing`:need.blind.length?'Ingredients not checked':'Everything is at home',sub:need.blind.length?'No recipe for '+P.list([...new Set(need.blind)]):!n?null:!need.todo.length?'All on your list':n>need.todo.length?`${n-need.todo.length} already on your list`:'Not on your list yet',
      lead:icon(n?'shopping':'check'),after:n?icon('right'):null,key:'pw-need',onclick:n?()=>needSheet(need,names):null}),
    need.todo.length>0&&h('div',{class:'pw-act'},btn(`Add ${need.todo.length} to Shopping`,()=>run({t:'shop.add',items:P.lackItems(need.todo,names)},{say:`${need.todo.length} on the shopping list`}),'main',{key:'pw-add','data-once':true})));
}
function needSheet(need,names){
  const s=sheet({title:'Missing ingredients',sub:'For the meals of these days',tall:need.list.length>6});
  s.body(PhoneToday.missingList(need.list));
  s.foot(need.todo.length?btn(`Add ${need.todo.length} to Shopping`,()=>{if(run({t:'shop.add',items:P.lackItems(need.todo,names)},{say:`${need.todo.length} on the shopping list`}))s.close()},'main',{'data-once':true})
    :h('a',{class:'btn main pt-wide',href:'#shopping'},'Open Shopping'));
}
function prepSheet(list){
  const T=PhoneToday,prep=Plan.prep(),s=sheet({title:'Coming preparation',tall:list.length>5});
  s.body(h('div',{class:'rows'},prep&&row({title:`Cooking ahead, ${P.dayName(prep.d)||P.dweek(prep.d)} ${prep.from} to ${prep.to}`,sub:P.list(prep.what),lead:icon('clock')}),
    list.map(x=>{const r=T.recipeOf(x);return row({title:x.name,sub:[`${P.dayName(x.d)||P.dweek(x.d)}, ${P.MEAL[x.meal].toLowerCase()}`,T.minutes(r.total),P.qty(T.portionsOf(x,r),'portion')].filter(Boolean).join(' · '),lead:P.dish(r,'pt-thumb'),href:'#cook/'+encodeURIComponent(r.id),key:'pw-p-'+x.slot})})));
}
function render(){
  on=true;
  const today=App.today(),first=KN.addDays(today,shift*7),days=Array.from({length:7},(_,i)=>KN.addDays(first,i)),end=days[6];
  const go=n=>{shift+=n;App.redraw();scrollTo(0,0)};
  const range=`${P.D(first,{day:'numeric',month:first.slice(5,7)===end.slice(5,7)?undefined:'short'})} to ${P.D(end,{day:'numeric',month:'short'})}`;
  const draft=window.HOST?.more?.draft;
  return{title:'Week plan',
    head:[h('a',{class:'ib pw-back',href:'#today','aria-label':'Back to Today',key:'pw-back'},icon('left')),h('h1',null,'Week plan'),Syncing.mark()],
    body:h('div',{class:'pw'},
      h('div',{class:'pw-switch'},ib('left','Seven days before',()=>go(-1),{key:'pw-prev'}),
        h('button',{type:'button',class:'txt',key:'pw-now','aria-label':shift?'Back to the days from today':'Days shown',onclick:()=>go(-shift)},shift?range:'Next 7 days, '+range),
        ib('right','Seven days after',()=>go(1),{key:'pw-next'})),
      !window.HOST&&btn(PhonePlan.open()?'Continue your meal plan':'Plan my meals',()=>go_('#today/plan'),'main',{key:'pw-plan'}),
      summary(days),days.map(dayCard),
      window.HOST&&h('div',{class:'pw-host'},draft&&h('p',{class:'soft'},`Your draft for ${draft.label} is not saved yet.`),btn('Open Meal planning',()=>HOST.send({op:'open',arg:'meals'}),'',{key:'pw-morrow'})))};
}
window.PhoneWeek={render,
  fresh(){shift=0;y=0},
  leave(){if(on){y=scrollY;on=false}},
  // back from a recipe the days stand where they were
  enter(){scrollTo(0,y)}};
})();
