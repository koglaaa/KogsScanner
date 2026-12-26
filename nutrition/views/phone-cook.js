// Cook on the phone: the recipes, one recipe, and the cooked portions that are waiting.
(function(){'use strict';
const {h,icon,sheet,run,go}=App;
const {btn,ib,input,choice,stepper}=P;
const enc=encodeURIComponent;
const QUICK=20,PROTEIN=40; // the same as on the desktop
const FILTERS=[['fav','Favourites'],['now','Available now'],['one','Missing one'],['soon','Use soon'],['quick','Quick'],['protein','High protein'],['prep','Meal prep'],['breakfast','Breakfast'],['lunch','Lunch'],['dinner','Dinner'],['snack','Snacks']];
const TIMES=[[0,'Any time'],[20,'20 min'],[30,'30 min'],[45,'45 min'],[60,'1 hour']];
let view=null,watch=null;
const time=m=>m>=60?`${Math.floor(m/60)} h${m%60?` ${m%60} min`:''}`:`${m} min`;
const filters=()=>view||=(()=>{const s=App.saved('cook-f')||{},m=P.num(P.prof().maxMin);
  return{seg:s.seg==='prepared'?'prepared':'recipes',q:s.q||'',max:s.max??(TIMES.map(t=>t[0]).find(t=>m&&t>=m)||0),f:(s.f||[]).filter(k=>FILTERS.some(x=>x[0]===k))}})();
const keep=()=>App.save('cook-f',view);

// a heart of its own, the sprite has none
function heart(){
  const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS('http://www.w3.org/2000/svg','path');
  s.setAttribute('viewBox','0 0 24 24');s.setAttribute('class','ico ck-heart');s.setAttribute('aria-hidden','true');
  p.setAttribute('d','M12 19.5S4 14.700 4 9.200A4.200 4.200 0 0 1 12 7a4.200 4.200 0 0 1 8 2.200c0 5.500-8 10.300-8 10.300z');s.append(p);return s;
}
const favButton=(r,cls)=>h('button',{type:'button',class:cls,key:'fav-'+r.id,'aria-pressed':String(!!r.fav),'aria-label':(r.fav?'Remove from favourites: ':'Add to favourites: ')+r.name,onclick:()=>run({t:'recipe.save',recipe:{...r,fav:!r.fav}})},heart());

// ---- the list ----
const short=x=>x.missing.filter(m=>['none','part'].includes(m.status)).length;
const tagged=(r,t)=>r.tags.some(x=>x.toLowerCase()===t);
const TEST={fav:x=>x.recipe.fav,now:x=>x.recipe.ing.length>0&&x.missing.every(m=>m.status==='have'),one:x=>short(x)===1,soon:x=>x.soon>0,quick:x=>x.recipe.total&&x.recipe.total<=QUICK,
  protein:x=>KN.recipeN(P.st(),x.recipe).perPortion.protein.v>=PROTEIN,prep:x=>tagged(x.recipe,'meal prep')};
function everything(){
  const ok=KN.suggest(P.st(),App.today(),{}),seen=new Set(ok.map(x=>x.recipe.id));
  return[...ok,...Object.values(P.st().recipes).filter(r=>!seen.has(r.id)).map(recipe=>({recipe,missing:KN.missing(P.st(),recipe,recipe.serves,App.today()),avoid:true}))];
}
function matching(all,f=view){
  const find=f.q?KN.matcher(f.q):null,meals=f.f.filter(k=>P.MEAL[k]),rest=f.f.filter(k=>TEST[k]);
  return all.filter(x=>rest.every(k=>TEST[k](x))&&(!meals.length||meals.some(m=>tagged(x.recipe,m)))&&(!f.max||x.recipe.total&&x.recipe.total<=f.max)
    &&(!find||find.test(x.recipe.name,...x.recipe.ing.map(i=>i.n),...x.recipe.tags)));
}
function badge(x){
  if(x.avoid)return['warn','Avoid list'];
  if(!x.recipe.ing.length)return null;
  const n=short(x);
  if(n)return['warn',`${n} missing`];
  if(x.soon>0)return['warn','Use soon'];
  return x.missing.some(m=>m.status==='unknown')?['','Check at home']:['ok','All at home'];
}
function card(x,find){
  const r=x.recipe,b=badge(x),n=P.track()!=='none'&&KN.recipeN(P.st(),r).perPortion;
  const fit=n&&[n.kcal.v!==null&&P.nval('kcal',n.kcal.v)+' kcal',n.protein.v!==null&&Math.round(n.protein.v)+' g protein'].filter(Boolean).join(', ');
  return h('div',{class:'ck-card'},h('a',{href:'#cook/'+enc(r.id),key:'r-'+r.id},
    h('span',{class:'ck-pic'},P.dish(r),b&&h('span',{class:'ck-badge '+b[0]},b[1])),
    h('b',null,P.mark(r.name,find)),h('small',null,r.total?time(r.total):P.qty(r.serves,'portion')),
    h('small',{class:'ck-fit'},fit?[P.partial(n.kcal)||P.partial(n.protein)?'≥ ':'',fit]:'')),favButton(r,'ck-fav'));
}
function filterSheet(){
  const s=sheet({title:'Filters'}),all=everything();
  const draw=()=>{
    const n=matching(all).length;
    s.body(h('div',{class:'ck-toggles',role:'group','aria-label':'Filters'},FILTERS.map(([k,t])=>{const on=view.f.includes(k);
      return h('button',{type:'button',class:'ck-toggle','aria-pressed':String(on),key:'ft-'+k,onclick:()=>{view.f=on?view.f.filter(x=>x!==k):[...view.f,k];keep();draw();s.box.querySelector(`[data-k="ft-${k}"]`).focus({preventScroll:true});App.redraw()}},t)})));
    s.foot(h('div',{class:'ck-two'},btn('Clear',()=>{view.f=[];keep();draw();App.redraw()},'',{disabled:!view.f.length}),btn(`Show ${n} ${P.plural(n,'recipe')}`,()=>s.close(),'main',{key:'ft-show'})));
  };
  draw();
}
function resume(){
  const s=PhoneCooking.session();if(!s)return null;
  const r=P.st().recipes[s.rid];
  return h('section',{class:'panel ck-resume'},h('a',{href:`#cook/${enc(r.id)}/go`,key:'ck-resume'},P.dish(r),h('span',null,h('small',null,`Continue cooking, step ${s.step+1}${r.steps.length?' of '+r.steps.length:''}`),h('b',null,r.name))),
    ib('close','Stop cooking '+r.name,()=>PhoneCooking.discard(),{key:'ck-stop'}));
}
function recipes(){
  const all=everything();
  if(!all.length)return[h('section',{class:'panel'},P.empty('No recipes yet. Start with ten high-protein recipes, or write your own.',btn('Add 10 sample recipes',()=>Views.cook.samples(),'main wide',{key:'samples'}),h('a',{class:'btn wide',href:'#cook/new'},'Write a recipe'),h('a',{class:'btn wide',href:'#more/recipes'},'Import recipes')))];
  const grid=h('div',{class:'ck-grid'}),count=h('p',{class:'ck-count-line',role:'status'});
  const draw=()=>{
    const show=matching(all),find=view.q?KN.matcher(view.q):null;
    count.textContent=`${show.length} ${P.plural(show.length,'recipe')}`;
    grid.replaceChildren(...show.map(x=>card(x,find)));
    if(!show.length)grid.replaceChildren(h('div',{class:'panel ck-none'},P.empty(view.q?`No recipe matches “${view.q}”${view.f.length||view.max?' with these filters':''}.`:'No recipe fits these filters.',
      btn('Show all recipes',()=>{view.q='';view.f=[];view.max=0;keep();App.redraw()},'main',{key:'ck-all'}))));
  };
  const q=input({type:'search',placeholder:'Search recipes','aria-label':'Search recipes and ingredients',value:view.q,key:'q',enterkeyhint:'search',oninput:()=>{view.q=q.value.trim();keep();draw()}});
  const times=choice({label:'Time',hide:true,cls:'tabs',value:view.max,options:TIMES,onchange:v=>{view.max=v;keep();draw()}});
  draw();
  const active=FILTERS.filter(([k])=>view.f.includes(k));
  return[h('div',{class:'ck-search'},P.search(q),h('button',{type:'button',class:'ck-filters'+(active.length?' on':''),key:'ck-filters',onclick:filterSheet},'Filters',active.length>0&&h('i',null,active.length))),times.el,
    h('div',{class:'ck-active'},count,active.map(([k,t])=>h('button',{type:'button',class:'ck-chip',key:'x-'+k,'aria-label':'Remove filter: '+t,onclick:()=>{view.f=view.f.filter(x=>x!==k);keep();App.redraw()}},t,icon('close')))),grid];
}

// ---- a day and a meal of the plan ----
function toPlan(title,sub,meal,make){
  const s=sheet({title,sub}),today=App.today();
  let d=today,m=meal||'dinner';
  const draw=()=>{
    const days=Array.from({length:14},(_,i)=>KN.addDays(today,i)),was=Plan.at(d,m),label=`${P.dayName(d)||P.dweek(d)}, ${P.MEAL[m].toLowerCase()}`;
    const row=Phone.chips('Day',days.map(x=>[x,P.dayName(x)||P.dweek(x)]),d,v=>{d=v;draw()},'pd');
    const meals=choice({label:'Meal',options:Object.entries(P.MEAL),value:m,onchange:v=>{m=v;draw()}});
    const at=s.box.querySelector('.pchips')?.scrollLeft||0;
    s.body(h('div',{class:'stack'},row,meals.el,h('p',{class:'note ck-was'},was&&was.name&&was.kind!=='none'?`This replaces ${was.name}.`:'Nothing is planned there yet.')));
    row.scrollLeft=at;
    s.foot(btn(`Assign to ${label}`,()=>{if(run({t:'plan.set',d,meal:m,...make()},{say:`Planned for ${label}`,sheet:s}))s.close()},'main wide',{key:'pd-go','data-once':true}));
  };
  draw();
}
const mealOf=r=>['dinner','lunch','breakfast','snack'].find(m=>tagged(r,m));

// ---- one recipe ----
const full=new Map(); // picture version → the sharper picture of the page
function bigPhoto(r){
  const img=P.dish(r,'','Picture of '+r.name),m=Photos.row('cover:'+r.id);
  if(m){const k=m.v+(m.crop||'');if(full.has(k))img.src=full.get(k);else Photos.detail(m.id).then(d=>{if(d){full.clear();full.set(k,d);img.src=d}},()=>{})}
  const has=!!Photos.cover(r.id);
  return h('button',{type:'button',class:'ck-photo',key:'ck-photo','aria-label':has?'Change the photo of '+r.name:'Add a photo of '+r.name,onclick:()=>PhotoSheet.open({kind:'cover',ref:r.id,title:r.name,has})},
    img,h('span',null,icon('camera'),has?'Photo':'Add photo'));
}
function recipe(r,portions){
  const n=portions[r.id]??r.serves,x=P.lack(r,n),val=KN.recipeN(P.st(),r),sum=val.perPortion;
  const known=P.MACROS.some(k=>sum[k].v!==null),avoid=!KN.suggest(P.st(),App.today(),{}).some(y=>y.recipe.id===r.id),s=PhoneCooking.session(),going=s?.rid===r.id;
  const sp=stepper({value:n,label:'portions',onchange:v=>{portions[r.id]=v;App.redraw()}});
  sp.el.querySelectorAll('button').forEach((b,i)=>b.dataset.k='pn'+i);
  const lacks=new Map(x.list.map(l=>[l.ing,l]));
  const ing=m=>{
    const l=lacks.get(m.ing),kind=m.status==='have'?'ok':m.status==='unknown'?'look':'miss',at=m.have?.q>0?`${P.qty(m.have.q,m.have.u)} at home`:'Not at home';
    const word=kind==='ok'?at:kind==='look'?(m.need?'At home, check the amount':'No amount given'):l?.basket?at+', in the basket':l&&l.todo===0?at+', on your list':m.status==='part'?`${at}, ${P.qty(m.short.q,m.short.u)} missing`:'Missing';
    const listed=l&&l.todo===0;
    return h('li',{class:listed?'listed':kind},icon(listed?'shopping':kind==='ok'?'check':kind==='miss'?'close':'minus'),h('span',null,h('b',null,m.ing.n),h('small',null,word)),h('em',null,m.need?P.qty(m.need.q,m.need.u):''));
  };
  const add=x.todo.length?btn(`Add ${x.todo.length} missing to Shopping`,()=>run({t:'shop.add',items:P.lackItems(x.todo,[r.name])},{say:`${x.todo.length} on the shopping list`}),'wide',{key:'ck-add','data-once':true})
    :x.list.length?h('a',{class:'btn wide',href:'#shopping'},x.list.length===1?'The missing item is on Shopping':`All ${x.list.length} missing are on Shopping`):null;
  const facts=[r.active&&['Hands-on',time(r.active)],r.total&&['Total',time(r.total)],r.keeps&&['Keeps',`${r.keeps} ${P.plural(r.keeps,'day')}`],r.ing.length&&['Ingredients',x.list.length?`${x.list.length} missing`:'All at home']].filter(Boolean);
  return[
    h('div',{class:'ck-mini','aria-hidden':'true'},P.dish(r),h('b',null,r.name)),
    bigPhoto(r),
    h('h2',{class:'ck-name'},r.name),
    facts.length>0&&h('dl',{class:'ck-facts'},facts.map(([k,v])=>h('div',null,h('dt',null,k),h('dd',null,v)))),
    avoid&&P.warn('Contains something on your avoid list.'),
    h('section',{class:'panel ck-sec'},h('div',{class:'ck-portions'},h('h3',null,'Portions'),sp.el),
      P.track()==='none'?null:known?h('div',{class:'ck-nut'},h('p',null,P.MACROS.some(k=>P.partial(sum[k]))?'Per portion, at least':val.est?'Per portion, estimate':'Per portion'),P.strip(sum,true)):h('p',{class:'soft ck-nut'},'Nutrition is not known. Link the ingredients to foods under Edit.')),
    h('section',{class:'panel ck-sec'},h('h3',null,'Ingredients'),r.ing.length?h('ul',{class:'ck-ing'},x.miss.map(ing)):h('p',{class:'soft'},'No ingredients entered.'),add),
    h('div',{class:'ck-two'},btn('Assign to plan',()=>toPlan('Assign to plan',r.name,mealOf(r),()=>({kind:'cook',recipeId:r.id,portions:portions[r.id]??r.serves})),'',{key:'ck-plan'}),
      btn('Log a portion',()=>Diary.recipeSheet(r),'',{key:'ck-log'})),
    r.steps.length>0&&h('section',{class:'panel ck-sec'},h('h3',null,'Steps'),h('ol',{class:'ck-steps'},r.steps.map((t,i)=>h('li',null,h('b',null,i+1),h('span',null,t))))),
    r.note&&h('section',{class:'panel ck-sec'},h('h3',null,'Note'),h('p',null,r.note)),
    h('a',{class:'ck-start',href:`#cook/${enc(r.id)}/go`,key:'ck-go'},going?`Continue cooking at step ${s.step+1}`:'Start cooking')];
}
// the short head shows once the name has left the screen
function sticky(){
  unstick();
  requestAnimationFrame(()=>{
    const bar=document.querySelector('.ck-mini'),name=document.querySelector('.ck-name');if(!bar||!name)return;
    watch=()=>bar.classList.toggle('on',name.getBoundingClientRect().bottom<8);
    addEventListener('scroll',watch,{passive:true});watch();
  });
}
function unstick(){if(watch)removeEventListener('scroll',watch);watch=null}

// ---- cooked portions ----
const batches=()=>KN.stock(P.st(),App.today()).filter(s=>s.lot.kind==='batch');
function batchPicture(l){
  const r=P.st().recipes[l.recipeId],own=Photos.card('meal:'+l.id.replace(/-0$/,''));
  return own?h('img',{class:'dish',src:own,alt:'',decoding:'async'}):r?P.dish(r):P.disc('lunch','m');
}
const portionsText=q=>P.qty(q,'portion');
function eat(x){
  const l=x.lot,s=sheet({title:'Eat now',sub:`${l.name}, ${portionsText(x.q)} left`});
  const q=stepper({value:Math.min(1,x.q),min:Math.min(.5,x.q),max:x.q,step:.5,label:'portions to eat',onchange:()=>upd()});
  const meal=choice({label:'Goes into the diary as',options:Object.entries(P.MEAL),value:P.mealNow()});
  const go_=btn('',()=>{if(run({t:'diary.add',d:App.today(),meal:meal.value,lotId:l.id,q:q.value,u:'portion'},{say:`${portionsText(q.value)} logged`,sheet:s}))s.close()},'main wide',{key:'eat-go','data-once':true});
  const upd=()=>{go_.textContent=`Log ${portionsText(q.value)} as eaten`};upd();
  s.body(h('div',{class:'stack'},h('div',{class:'ck-count'},h('span',null,'Portions'),q.el),meal.el));s.foot(go_);
}
function move(x,to){
  const l=x.lot,s=sheet({title:`Move to the ${P.LOC[to].toLowerCase()}`,sub:l.name});
  const q=stepper({value:x.q,min:Math.min(.5,x.q),max:x.q,step:.5,label:'portions to move'});
  const date=PhoneCooking.keptUntil(l.date);
  s.body(h('div',{class:'stack'},h('div',{class:'ck-count'},h('span',null,'Portions'),q.el),date.el));
  s.foot(btn(`Move to the ${P.LOC[to].toLowerCase()}`,()=>{
    if(!date.ok())return s.error('Choose the date, or “No date”.');
    const all=q.value>=x.q-.001,op=all?{t:'lot.edit',lotId:l.id,loc:to,date:date.get()}:{t:'lot.split',lotId:l.id,q:q.value,loc:to,date:date.get()};
    if(run(op,{say:`${portionsText(q.value)} moved to the ${P.LOC[to].toLowerCase()}`,sheet:s}))s.close();
  },'main wide',{key:'move-go','data-once':true}));
}
function adjust(x){
  const l=x.lot,s=sheet({title:'Adjust portions',sub:l.name});
  const q=stepper({value:x.q,min:.5,step:.5,label:'portions left'});
  s.body(h('div',{class:'ck-count'},h('span',null,'Portions left'),q.el));
  s.foot(btn('Set portions left',()=>{if(run({t:'lot.set',lotId:l.id,q:q.value},{say:`${portionsText(q.value)} left`,sheet:s}))s.close()},'main wide',{key:'adj-go'}));
}
function assignLeft(x){
  const l=x.lot,r=P.st().recipes[l.recipeId];
  toPlan('Assign to a meal',l.name,r&&mealOf(r),()=>({kind:'left',batch:l.id,name:l.name,portions:Math.min(1,x.q),...(r&&{recipeId:r.id})}));
}
function batchActions(x){
  const l=x.lot,r=P.st().recipes[l.recipeId],ok=x.state!=='blocked';
  Phone.actions(l.name,`${portionsText(x.q)}, ${P.LOC[l.loc].toLowerCase()}`,[
    ok&&{icon:'check',text:'Eat now',run:()=>eat(x),key:'a-eat'},
    ok&&{icon:'week',text:'Assign to a meal',run:()=>assignLeft(x),key:'a-plan'},
    l.loc!=='freezer'&&{icon:'d-frozen',text:'Move to freezer',run:()=>move(x,'freezer'),key:'a-freeze'},
    l.loc==='freezer'&&{icon:'pantry',text:'Move to fridge',run:()=>move(x,'fridge'),key:'a-thaw'},
    {icon:'minus',text:'Adjust portions',run:()=>adjust(x),key:'a-adjust'},
    r&&{icon:'cook',text:'Open the recipe',run:()=>go('#cook/'+enc(r.id))},
    {icon:'close',text:'Discard',red:true,run:()=>run({t:'lot.set',lotId:l.id,q:0,why:'waste'},{say:`${l.name} discarded`}),key:'a-discard'}]);
}
function prepared(){
  const list=batches();
  if(!list.length)return[h('section',{class:'panel'},P.empty('No cooked portions right now. What is left after cooking shows up here.',btn('Show recipes',()=>{view.seg='recipes';keep();App.redraw()},'main wide',{key:'ck-torecipes'})))];
  return list.map(x=>{const l=x.lot;
    return h('section',{class:'panel ck-prep'},h('button',{type:'button',class:'ck-prep-main',key:'b-'+l.id,onclick:()=>batchActions(x)},batchPicture(l),
      h('span',null,h('b',null,l.name),h('strong',null,`${portionsText(x.q)}, ${P.LOC[l.loc].toLowerCase()}`),l.cooked&&h('small',null,'Cooked '+P.dweek(l.cooked)),l.frozen&&l.loc==='freezer'&&h('small',null,'Frozen '+P.dweek(l.frozen)),l.date.d&&h('small',null,P.status(x)))),
      h('div',{class:'ck-two'},x.state!=='blocked'&&btn('Eat now',()=>eat(x),'small',{key:'e-'+l.id}),btn('More',()=>batchActions(x),'small',{key:'m-'+l.id,'aria-label':'More for '+l.name})));
  });
}

function render(id,portions){
  filters();unstick();
  const r=id?P.st().recipes[id]:null;
  if(r){
    sticky();
    return{title:r.name,plain:true,head:[h('a',{class:'ib',href:'#cook','aria-label':'Back to Cook',key:'ck-back'},icon('left')),h('span',{class:'ck-grow'}),Syncing.mark()],
      actions:[favButton(r,'ib ck-headfav'),h('a',{class:'txt',href:`#cook/${enc(r.id)}/edit`},'Edit')],
      body:h('div',{class:'stack ck-page'},recipe(r,portions))};
  }
  const n=batches().length;
  const seg=choice({label:'Show',hide:true,cls:'tabs',value:view.seg,options:[['recipes','Recipes'],['prepared',n?`Prepared (${n})`:'Prepared']],onchange:v=>{view.seg=v;keep();App.redraw()}});
  return{title:'Cook',head:Phone.head('Cook',h('a',{class:'ib',href:'#cook/new','aria-label':'New recipe',key:'ck-new'},icon('plus'))),
    body:h('div',{class:'stack ck-list'},id&&P.warn('This recipe is not here any more. It may have been deleted.'),seg.el,resume(),view.seg==='prepared'?prepared():recipes())};
}
window.PhoneCook={render,leave:unstick};
})();
