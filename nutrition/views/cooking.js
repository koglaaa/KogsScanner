// Cook mode: one large step at a time, timers from the text, then "what was really used".
(function(){'use strict';
const {h,icon,sheet,run,toast,closeAll,go}=App;
const {btn,ib,row,field,input,choice,stepper,amount}=P;
let full=null,lock=null,tick=0,timers=[],audio=null,used=[]; // used: what was scanned while cooking

const RX=/(\d+(?:[.,]\d+)?)(?:\s*(?:-|–|bis|to)\s*\d+(?:[.,]\d+)?)?\s*(h|hours?|hrs?|std\.?|stunden?|min(?:utes?|uten?|s)?\.?|s|sec(?:onds?)?|sek(?:unden?)?\.?)(?![a-zäöü])/gi;
function times(text){
  const seen=new Set(),out=[];
  for(const m of text.matchAll(RX)){
    const u=m[2].toLowerCase(),s=KN.parseNum(m[1])*(u[0]==='h'||u.startsWith('st')?3600:u[0]==='m'?60:1);
    if(s>=5&&s<=43200&&!seen.has(s)){seen.add(s);out.push({s,text:m[0].trim()})}
  }
  return out;
}
const clock=s=>{s=Math.max(0,Math.ceil(s));const p=x=>String(x).padStart(2,'0');return s>=3600?`${Math.floor(s/3600)}:${p(Math.floor(s/60)%60)}:${p(s%60)}`:`${Math.floor(s/60)}:${p(s%60)}`};
function beep(){try{for(const t of [0,.35,.7]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.25;o.connect(g).connect(audio.destination);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.2)}}catch{}try{navigator.vibrate?.([200,100,200])}catch{}}
async function wake(){try{lock=await navigator.wakeLock?.request('screen')}catch{}}
const onVis=()=>{if(full&&!document.hidden)wake()};
document.addEventListener('visibilitychange',onVis);

function start(r,n){
  stop();
  const s=KN.scale(r,n),pages=[null,...r.steps];let at=0;
  const box=h('div',{class:'fbody'}),bar=h('i'),title=h('h2',{tabindex:'-1'}),foot=h('div',{class:'ffoot'});
  full=h('div',{class:'full',role:'dialog','aria-modal':'true','aria-label':'Cooking '+r.name},
    h('div',{class:'fhead'},title,btn([icon('scan'),'Scan item'],()=>scanUse(r,n,plan(r,n).lines,u=>{put(used,u);if(!at)show()}),'small'),ib('close','Stop cooking',()=>go('#cook/'+encodeURIComponent(r.id)))),h('div',{class:'prog'},bar),box,foot);
  const timersBox=h('div',{class:'timers'});
  const timerBtn=t=>{const b=h('button',{type:'button',class:'btn timer',onclick:()=>{
    if(!t.end){audio||=window.AudioContext?new AudioContext():null;audio?.resume?.();t.end=Date.now()+t.s*1000;t.rang=false;if(!timers.includes(t))timers.push(t)}else{t.end=0;timers=timers.filter(x=>x!==t)}
    paint()}});t.btn=b;return b};
  const perPage=pages.map((p,i)=>p?times(p).map(t=>({...t,page:i})):[]);
  function paint(){
    for(const t of [...perPage[at],...timers]){if(!t.btn)continue;
      const left=t.end?(t.end-Date.now())/1000:t.s,up=t.end&&left<=0;
      if(up&&!t.rang){t.rang=true;beep()}
      t.btn.className='btn timer'+(up?' up':t.end?' on':'');
      t.btn.replaceChildren(icon('clock'),up?`${t.text} are up`:t.end?`${clock(left)} left, stop`:`Start ${t.text}`);
    }
  }
  function show(){
    title.textContent=at?`Step ${at} of ${r.steps.length}`:`Get ready: ${KN.fmt(n)} ${P.plural(n,'portion')}`;const got=i=>used.find(x=>x.ing===i);
    bar.style.width=100*(at+1)/pages.length+'%';
    const here=perPage[at],others=timers.filter(t=>t.page!==at);
    timersBox.replaceChildren(...[...here,...others].map(timerBtn));
    box.replaceChildren(...[at?h('p',{class:'steptext'},pages[at]):h('div',{class:'panel'},h('div',{class:'rows'},s.ing.map((i,j)=>{const u=got(j);return row({title:i.n,sub:u?`Taken: ${P.qty(u.q,u.u)}`:null,fig:i.q?P.qfig(i.q,i.u):null})}),used.filter(x=>x.ing==null).map(u=>row({title:u.name,sub:'Taken as well',fig:P.qfig(u.q,u.u)})),!s.ing.length&&!used.length&&row({title:'No ingredients listed'}))),timersBox,at<pages.length-1&&h('div',{class:'upnext'},h('b',null,at?'Then':'First'),h('p',null,pages[at+1]))].filter(Boolean));
    box.scrollTop=0;paint();
    const last=at===pages.length-1;
    foot.replaceChildren(btn('Previous step',()=>{at--;show()},'',{disabled:!at}),btn(last?'Finish cooking':'Next step',()=>{if(last)finish(r,n);else{at++;show()}},'main'));
  }
  full.addEventListener('keydown',e=>{
    if(e.key==='Escape')go('#cook/'+encodeURIComponent(r.id));
    if(e.key==='ArrowRight'&&at<pages.length-1){at++;show()}if(e.key==='ArrowLeft'&&at){at--;show()}
    if(e.key==='Tab'){const f=[...full.querySelectorAll('button:not(:disabled)')];if(e.shiftKey&&(document.activeElement===f[0]||document.activeElement===title)){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}
  });
  document.getElementById('shell').after(full);document.documentElement.style.overflow='hidden';
  show();title.focus({preventScroll:true});tick=setInterval(paint,500);wake();
}
function stop(){clearInterval(tick);timers=[];used=[];if(full){full.remove();full=null;document.documentElement.style.overflow=''}lock?.release?.().catch(()=>{});lock=null}

// ---- which stock goes into which ingredient ----
// lines: {name, ing (place in the recipe)|null, foodId, lotId, q, u, lots, scanned}
function plan(r,n,taken=used){
  const st=P.st(),today=App.today(),lines=[],bare=[];
  KN.scale(r,n).ing.forEach((i,ing)=>{
    if(!i.q){bare.push({n:i.n,ing});return}
    const lots=KN.available(st,{foodId:i.foodId,name:i.n},today).lots,u=KN.unit(i.u)||'pc';let left=i.q;
    for(const s of lots){
      const f=s.food||P.food(i.foodId),want=Food.conv(f,left,u,s.lot.unit);if(want===null||left<=.0005)continue;
      const take=Math.min(want,s.q);lines.push({name:i.n,ing,foodId:i.foodId||s.lot.foodId,lotId:s.lot.id,q:+take.toFixed(3),u:s.lot.unit,lots});
      left=take>=want-.0005?0:left-Food.conv(f,take,s.lot.unit,u);
    }
    if(left>.0005)lines.push({name:i.n,ing,foodId:i.foodId,lotId:null,q:+left.toFixed(3),u,lots});
  });
  for(const u of taken)place(lines,u);
  return{lines,bare};
}
const put=(list,u)=>{const i=list.findIndex(x=>x.lotId?x.lotId===u.lotId:!u.lotId&&x.foodId===u.foodId);if(i<0)list.push(u);else list[i]=u};
// One stock stands in one line only: a scan changes the line it belongs to, or takes the place of the ingredient it was used for.
function place(lines,u){
  let at=u.lotId?lines.findIndex(l=>l.lotId===u.lotId):lines.findIndex(l=>l.scanned&&!l.lotId&&l.foodId===u.foodId);
  if(at<0&&u.ing!=null){at=lines.findIndex(l=>l.ing===u.ing&&!l.scanned);if(at>=0)for(let i=lines.length-1;i>at;i--)if(lines[i].ing===u.ing&&!lines[i].scanned)lines.splice(i,1)}
  const line={...u,ing:at<0?u.ing:lines[at].ing,name:at<0?u.name:lines[at].name,scanned:true};
  if(at<0)lines.push(line);else lines[at]=line;
}
// ---- scan a pack while cooking: which stock, for which ingredient, how much ----
const words=t=>t.toLowerCase().normalize('NFD').replace(/[^a-z\s]/g,'').split(/\s+/).filter(w=>w.length>3);
const like=(a,b)=>words(a).some(x=>words(b).some(y=>x.includes(y)||y.includes(x)));
function scanUse(r,n,lines,done){
  Food.pickFood('Scan what you use',(f,linked)=>{
    const lots=()=>KN.available(P.st(),{foodId:f.id,name:f.name},App.today()).lots.filter(x=>x.lot.kind==='food');
    // stock that came from a receipt may not know its food yet
    const open=lots().length?[]:KN.stock(P.st(),App.today()).filter(x=>x.lot.kind==='food'&&P.eaten(x.lot)&&!x.lot.foodId&&x.state!=='blocked');
    if(!open.length)return howMuch(r,n,f,lots(),lines,done,linked);
    open.sort((a,b)=>like(b.lot.name,f.name)-like(a.lot.name,f.name));
    const s=sheet({title:'Which pack are you using?',sub:f.name});
    s.body(h('div',{class:'stack'},h('div',{class:'rows'},open.map(x=>row({title:x.lot.name,sub:P.LOC[x.lot.loc],fig:P.qfig(x.q,P.lotUnit(x.lot)),onclick:()=>{
      if(run({t:'mark.link',name:x.lot.name,foodId:f.id},{say:'Linked. The values are now stored for good.',sheet:s})){s.close();howMuch(r,n,f,lots(),lines,done,true)}}}))),
      h('p',{class:'note'},'It is remembered, so the next scan finds it at once.')));
    s.foot(btn('None of these packs',()=>{s.close();howMuch(r,n,f,[],lines,done)}));
  },{scan:true,sub:r.name});
}
function howMuch(r,n,f,lots,lines,done,linked){
  const mine=lines.find(l=>lots.some(x=>x.lot.id===l.lotId))||lines.find(l=>l.foodId===f.id),lot=lots.find(x=>x.lot.id===mine?.lotId)||lots[0]||null;
  f=P.food(f.id)||f;
  const s=sheet({title:f.name,sub:lot?`${P.LOC[lot.lot.loc]}, ${P.lotQty(lot.q,lot.lot)} left`:'Not in the pantry'});
  const ings=KN.scale(r,n).ing,same=mine?.ing??ings.findIndex(i=>i.foodId===f.id||!i.foodId&&(like(i.n,f.name)||lot&&like(i.n,lot.lot.name)));
  const forI=h('select',{class:'in'},ings.map((i,j)=>h('option',{value:j},i.n+(i.q?', '+P.qty(i.q,KN.unit(i.u)||'pc'):''))),h('option',{value:''},'Something extra'));
  forI.value=same>=0?same:'';
  const base=lot?lot.lot.unit:f.per,units=[...(lot?[[base,P.isPack(lot.lot)?'pack':base==='pc'?'piece':base]]:[]),...P.unitsFor(f).filter(u=>!lot||u[0]!==base&&Food.conv(f,1,u[0],base)!==null)];
  const need=()=>{const i=ings[forI.value];if(forI.value===''||!i?.q)return null;const v=Food.conv(f,i.q,KN.unit(i.u)||'pc',base);return v===null?null:+v.toFixed(3)};
  const q0=mine&&mine.u===base?mine.q:need();
  const a=amount({food:f,units,q:q0??(['g','ml'].includes(base)?100:1),u:base,label:'How much',result:(q,u)=>{
    if(q===null)return 'Enter an amount.';if(!lot)return P.resultLine(f,q,u);
    const x=Food.conv(f,q,u,base);return x>lot.q+.001?`Only ${P.lotQty(lot.q,lot.lot)} there.`:x>=lot.q-.001?'All of it':`${P.lotQty(+(lot.q-x).toFixed(2),lot.lot)} stays`}});
  forI.addEventListener('change',()=>{const v=need();if(v)a.set(v,base)});
  s.body(h('div',{class:'stack'},linked&&h('p',{class:'note'},'Linked. The values are now stored for good.'),a.el,ings.length>0&&field('Used for',forI)));
  s.foot(btn('Add to this dish',()=>{
    const g=a.get();if(!g)return s.error('Enter an amount above 0.');
    const x=lot?Food.conv(f,g.q,g.u,base):g.q;
    if(lot&&x>lot.q+.001)return s.error(`Only ${P.lotQty(lot.q,lot.lot)} there.`);
    s.close();done({name:f.name,ing:forI.value===''?null:+forI.value,foodId:f.id,lotId:lot?.lot.id||null,q:+x.toFixed(3),u:lot?base:g.u,lots});
    if(!App.sheets)toast(`${f.name}: ${P.qty(g.q,g.u)}`);
  },'main'));
}

// ---- the lines of what was used: amount and stock of each, as the desktop and the phone show them ----
function lineEditor(lines,changed){
  const box=h('div',{class:'ings'});
  const draw=()=>{box.replaceChildren(...lines.map((x,j)=>{
    const unit=h('span',{class:'uni'},x.u==='pc'?'pc':x.u);
    const q=input({class:'in num',inputmode:'decimal',value:KN.fmt(x.q,3),'aria-label':`Amount of ${x.name}`,oninput:()=>{x.q=KN.parseNum(q.value);x.bad=x.q===null;q.setAttribute('aria-invalid',x.bad);changed?.()}});
    const from=h('select',{class:'in','aria-label':`${x.name}: taken from`,onchange:()=>{
      const l=x.lots.find(s=>s.lot.id===from.value);x.lotId=l?.lot.id||null;
      if(l){const v=Food.conv(l.food,x.q||0,x.u,l.lot.unit);if(v!==null)x.q=+v.toFixed(3);x.u=l.lot.unit;x.foodId=l.lot.foodId||x.foodId;draw();box.querySelectorAll('select')[j]?.focus()}}},
      x.lots.map(s=>h('option',{value:s.lot.id},`${P.LOC[s.lot.loc]}, ${P.lotQty(s.q,s.lot)}`)),h('option',{value:''},'Not from the pantry'));
    from.value=x.lotId||'';
    return h('div',{class:'ing'},h('b',null,x.name),ib('close','Not used: '+x.name,()=>{lines.splice(j,1);draw()}),h('div',{class:'ingq'},h('div',{class:'qu'},q,unit),from));
  }));changed?.()};
  return{el:box,draw};
}
// what stands in the way of saving these lines, in words
function check(lines){
  if(lines.some(x=>x.bad))return 'One amount is not a number.';
  const need=new Map();for(const x of lines)if(x.lotId&&x.q)need.set(x.lotId,(need.get(x.lotId)||0)+x.q);
  for(const [id,q] of need)if(q>KN.lotQty(P.st(),id)+.001){const x=lines.find(x=>x.lotId===id);return `${x.name}: only ${P.qty(KN.lotQty(P.st(),id),x.u)} there.`}
  return '';
}
const usesOf=lines=>lines.filter(x=>x.q>0).map(({name,foodId,lotId,q,u})=>({name,foodId:foodId||null,lotId,q,u}));
// a food that is not in the recipe
const addOther=(lines,done)=>Food.pickFood('What else was used?',f=>{const lots=KN.available(P.st(),{foodId:f.id,name:f.name},App.today()).lots;lines.push({name:f.name,foodId:f.id,lotId:null,q:100,u:f.per,lots});done()});

// ---- finish: every line says how much and from where ----
function finish(r,n,o={}){
  const today=App.today(),sh=sheet({title:'What did you use?',sub:r.name,tall:true}),{lines,bare}=plan(r,n);
  const inc=h('p',{class:'note'});
  const loose=()=>bare.filter(b=>!lines.some(l=>l.ing===b.ing)).map(b=>b.n);
  const incomplete=()=>{const l=[...new Set(lines.filter(x=>x.q&&KN.nutrients(P.food(x.foodId),x.q,x.u).kcal===null).map(x=>x.name))];
    inc.textContent=[l.length&&P.track()!=='none'?`No values for ${P.list(l)}, so the values of this dish stay incomplete.`:'',loose().length?`Not counted, because the recipe gives no amount: ${P.list(loose())}.`:''].filter(Boolean).join(' ')};
  const ed=lineEditor(lines,incomplete),box=ed.el;
  ed.draw();
  const hh=P.num(P.prof().household)||1;
  const others0=Math.max(0,Math.min(hh-1,n-1)),mealNow=o.meal||P.mealNow();
  const made=stepper({value:n,min:1,label:'portions made',onchange:()=>upd()}),me=stepper({value:Math.min(1,n),min:0,label:'eaten by me',onchange:()=>upd()}),ot=stepper({value:others0,min:0,label:'eaten by others',onchange:()=>upd()});
  const meal=choice({label:'Goes into the diary as',options:Object.entries(P.MEAL),value:mealNow});
  const rest=h('p',{class:'result','aria-live':'polite'});
  const loc=P.place('fridge',null,'Where does the rest go'),date=P.dateForm(r.keeps?{kind:'best_before',d:KN.addDays(today,r.keeps)}:null);
  const over=()=>made.value-me.value-ot.value;
  const upd=()=>{const x=over();rest.className='result'+(x<0?' bad':'');rest.textContent=x<0?'More eaten than made.':x?`${P.qty(x,'portion')} left to store`:'Nothing left to store'};upd();
  const count=(t,s)=>h('div',{class:'row'},h('div',{class:'still'},h('span',{class:'rt'},h('b',null,t)),s.el));
  const add=btn('Add another food',()=>addOther(lines,ed.draw));
  sh.body(h('div',{class:'stack'},box,h('div',{class:'btns'},add,btn([icon('scan'),'Scan another food'],()=>scanUse(r,n,lines,u=>{place(lines,u);ed.draw()}))),inc,
    h('div',{class:'rows sep'},count('Portions made',made),count('Eaten now by me',me),count('Eaten now by others',ot)),rest,meal.el,loc.el,date.el));
  sh.foot(btn('Save this meal',()=>{
    if(over()<0)return sh.error('More eaten than made. Check the portions.');
    if(!date.ok())return sh.error('Choose the date, or “No date”.');
    const wrong=check(lines);if(wrong)return sh.error(wrong);
    const uses=usesOf(lines);
    const op={t:'recipe.cook',recipeId:r.id,portions:made.value,uses,loc:loc.value,date:date.get(),...(me.value&&{eat:{portions:me.value,d:today,meal:meal.value,slot:P.slotFor(today,meal.value,r.id)}})};
    const more=ot.value?[b=>({t:'lot.set',lotId:b.id,q:over(),why:'correct'})]:[];
    if(run([op,...more],{say:over()?`Cooked. ${P.qty(over(),'portion')} in the ${P.LOC[loc.value].toLowerCase()}`:'Cooked and eaten',sheet:sh})){closeAll();window.HOST?.send({op:'cooked',arg:{recipeId:r.id,portions:made.value}});if(o.stay)o.after?.();else go('#cook/'+encodeURIComponent(r.id))}
  },'main'));
}
// cooked without the step view: straight to what was used and eaten
const justCooked=(r,o)=>{stop();if(!App.wide())return PhoneCooking.finish(r,{...o,stay:true});finish(r,r.serves,{...o,stay:true})};
window.Cooking={start,stop,times,clock,justCooked,plan,put,place,scanUse,lineEditor,check,uses:usesOf,addOther};
})();
