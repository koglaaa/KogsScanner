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
  const wide=h('div',{class:'onlywide'},panel({title:'Nutrition values'},h('div',{class:'pbody'},day.logged?[dayTable(d,day),h('p',{class:'note'},P.gaps(day.sum))]:h('p',{class:'soft'},'Nothing logged'))));
  const tg=P.prof().targets||{},own=P.MACROS.filter(k=>tg[k]!=null).map(k=>`${P.nval(k,tg[k])} ${k==='kcal'?'kcal':'g '+P.SHORT[k].toLowerCase()}`);
  const phone=h('section',{class:'hero onlyphone','aria-label':'Values of the day'},
    h('div',{class:'top'},h('p',{class:'kc'},h('span',null,P.partial(day.sum.kcal)?'Eaten, at least':'Eaten'),h('b',null,day.logged&&day.sum.kcal.v===null?'–':P.nval('kcal',day.sum.kcal.v||0)),' kcal'),
      day.logged?txt('All values',()=>sheet({title:'Values, '+P.dweek(d),body:[dayTable(d,day),h('p',{class:'note'},P.gaps(day.sum))]}),{key:'details'}):h('a',{class:'txt',href:'#scan'},'Scan food')),
    h('dl',null,P.MACROS.slice(1).map(k=>{const s=day.sum[k];return h('div',null,h('dt',null,P.SHORT[k]),h('dd',null,P.partial(s)&&[h('span',{class:'vh'},'at least '),h('span',{'aria-hidden':'true'},'≥\u202f')],day.logged&&s.v===null?'–':P.nval(k,s.v||0),h('small',null,' g')))})),
    h('p',{class:'foot'},!day.logged?'Nothing logged':P.gaps(day.sum)||(own.length?'Your own values: '+own.join(', '):`${day.sum.kcal.total} ${P.plural(day.sum.kcal.total,'entry','entries')}`)));
  return [phone,wide];
}
const GO={review:'#pantry/dates',portions:'#pantry',backup:'#more/backup',pantry:'#pantry',recipes:'#cook'};
const LEAD={blocked:'stop',soon:'alert',portions:'pot',backup:'copy',pantry:'pantry',rhythm:'cook'};
const USE={blocked:'pantry',soon:'pantry',pantry:'pantry',portions:'cook',rhythm:'cook'};
function hints(){
  const use=P.prof().uses,list=KN.hints(P.st(),App.today()).filter(x=>!(x.kind==='backup'&&Syncing.on())).filter(x=>!Array.isArray(use)||!USE[x.kind]||use.includes(USE[x.kind]));
  if(!list.length)return null;
  return panel({title:'Needs attention'},list.map(x=>{
    const lead=icon(LEAD[x.kind]||'alert');if(['blocked','soon'].includes(x.kind))lead.classList.add('check');
    return row({title:x.text,lead,href:GO[x.action]||'#pantry',after:ib('close','Hide: '+x.text,()=>run({t:'hint.dismiss',key:x.key,until:KN.addDays(App.today(),['blocked','soon'].includes(x.kind)?2:7)},{say:'Hidden for a few days'}))})}));
}
Views.today={
  render(){
    const d=App.day(),day=KN.day(P.st(),d);
    const meals=KN.MEALS.map(m=>{
      const list=day.meals[m],sum=KN.sumN(list.map(e=>e.n));
      return panel({title:P.MEAL[m],lead:P.disc(m,'m'),fig:list.length?kcalFig(sum):null,action:ib('plus',`Add to ${P.MEAL[m].toLowerCase()}`,()=>addSheet(d,m),{key:'add-'+m})},
        list.map(e=>row({title:e.name,sub:e.q?P.qty(e.q,e.u,!!e.foodId):e.note||'Quick entry',fig:P.track()==='none'?null:e.n.kcal===null?P.fig('–','kcal'):P.fig(P.nval('kcal',e.n.kcal),'kcal'),onclick:()=>entrySheet(e.id),key:'e-'+e.id})));
    });
    return{title:'Today',head:head(d),body:h('div',{class:'cols c21'},h('div',{class:'stack mealcol'},meals),h('div',{class:'stack sumcol'},sumPanel(d,day),hints()))};
  }};

// ---- add something to a meal ----
function addSheet(d,m){
  const name=P.MEAL[m].toLowerCase(),s=sheet({title:'Add to '+name,sub:d===App.today()?null:P.dweek(d),tall:true});
  const ctx={d,meal:m};
  const batches=KN.stock(P.st(),App.today()).filter(x=>x.lot.kind==='batch'&&x.state!=='blocked');
  const foodRow=f=>{const u=Food.lastUsed(f),n=KN.nutrients(f,u.q,u.u);return row({title:f.name,sub:[f.brand,P.qty(u.q,u.u,true)].filter(Boolean).join(', '),fig:P.track()!=='none'&&n.kcal!==null?P.fig(P.nval('kcal',n.kcal),'kcal'):null,onclick:()=>Food.openFood(f,ctx)})};
  const group=(t,rows)=>rows.length?h('div',{class:'sect'},h('h3',null,t),h('div',{class:'rows'},rows)):null;
  const f=Food.finder({ctx,pick:x=>Food.openFood(x,ctx),start:()=>{
    const fav=Object.values(P.st().foods).filter(x=>x.fav).sort((a,b)=>a.name.localeCompare(b.name)),rec=Food.recent(12).filter(x=>!x.fav);
    return h('div',{class:'stack'},
      h('div',{class:'btns three'},h('button',{type:'button',class:'btn',onclick:()=>{App.scanFor={d,meal:m,label:'Adding to '+name,back:'#today'};go('#scan')}},'Scan barcode'),
        btn('Type in calories',()=>quickSheet(d,m)),btn('Copy a past meal',()=>copySheet(d,m))),
      group('Cooked portions',batches.map(x=>row({title:x.lot.name,sub:P.qty(x.q,'portion')+' left, '+P.LOC[x.lot.loc].toLowerCase(),onclick:()=>batchSheet(x,ctx)}))),
      group('Favourites',fav.map(foodRow)),group('Recent',rec.map(foodRow)),
      !fav.length&&!rec.length&&!batches.length&&h('p',{class:'soft'},'Type a name above. 106 basic foods such as Apfel or Reis are built in, and what you use shows up here next time.'))}});
  s.body(h('div',{class:'stack'},f.form,f.out));
}
// a cooked batch, or stock without a linked food
function batchSheet(x,{d=App.today(),meal=P.mealNow(),after}={}){
  const l=x.lot,U=l.unit,s=sheet({title:l.name,sub:P.qty(x.q,U)+' left, '+P.LOC[l.loc].toLowerCase()});
  const a=amount({food:null,units:[[U,U==='pc'?'piece':U]],q:['g','ml'].includes(U)?x.q:Math.min(1,x.q),u:U,result:q=>{
    if(q===null)return 'Enter an amount.';
    if(q>x.q+.001)return `Only ${P.qty(x.q,U)} left.`;
    if(P.track()==='none')return P.qty(q,U);
    const n=l.n||{},b=[n.kcal!=null&&P.nval('kcal',n.kcal*q)+' kcal',n.protein!=null&&P.nval('protein',n.protein*q)+' g protein'].filter(Boolean);
    return `${P.qty(q,U)}: ${b.length?b.join(', '):l.partial?'values not complete':'no values known'}`}});
  const mc=choice({label:'Meal'+(d===App.today()?'':', '+P.dweek(d)),options:Object.entries(P.MEAL),value:meal});
  s.body(h('div',{class:'stack'},a.el,mc.el));
  s.foot(btn('Log as eaten',()=>{const g=a.get();if(!g)return s.error('Enter an amount above 0.');
    if(run({t:'diary.add',d,meal:mc.value,lotId:l.id,q:g.q,u:U},{say:`Added to ${P.MEAL[mc.value].toLowerCase()}`,sheet:s})){closeAll();after?.()}},'main'));
}
function quickSheet(d,m){
  const s=sheet({title:'Type in calories',sub:'For '+P.MEAL[m].toLowerCase()});
  const name=input({placeholder:'What was it?',autocapitalize:'sentences'}),n={};
  for(const k of P.MACROS)n[k]=numIn(null,P.NUT[k][1]);
  const save=()=>{
    if(!name.value.trim()){s.error('Enter a name.');name.focus();return}
    const v={};for(const k of P.MACROS){const t=n[k].input.value.trim(),x=KN.parseNum(t);if(t&&x===null){s.error(`${P.NUT[k][0]}: enter a number, or leave it empty.`);n[k].input.focus();return}v[k]=t?x:null}
    if(run({t:'diary.add',d,meal:m,name:name.value,n:v},{say:`Added to ${P.MEAL[m].toLowerCase()}`,sheet:s}))closeAll();
  };
  s.body(h('form',{class:'stack',onsubmit:e=>{e.preventDefault();save()}},field('Name',name),
    h('div',{class:'two'},P.MACROS.map(k=>field(P.NUT[k][0],n[k],'optional'))),h('p',{class:'note'},'Empty means unknown, not 0.'),h('button',{type:'submit',hidden:true})));
  s.foot(btn('Add to '+P.MEAL[m].toLowerCase(),save,'main'));name.focus();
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
  const f=P.food(e.foodId),s=sheet({title:e.name,sub:e.moveIds.length?'Taken from the pantry':null});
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
window.Diary={batchSheet};
})();
