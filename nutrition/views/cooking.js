// Cook mode: one large step at a time, timers from the text, then "what was really used".
(function(){'use strict';
const {h,icon,sheet,run,closeAll,go}=App;
const {btn,ib,row,field,input,choice,stepper}=P;
let full=null,lock=null,tick=0,timers=[],audio=null;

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
    h('div',{class:'fhead'},title,ib('close','Stop cooking',()=>go('#cook/'+encodeURIComponent(r.id)))),h('div',{class:'prog'},bar),box,foot);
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
    title.textContent=at?`Step ${at} of ${r.steps.length}`:`Get ready: ${KN.fmt(n)} ${P.plural(n,'portion')}`;
    bar.style.width=100*(at+1)/pages.length+'%';
    const here=perPage[at],others=timers.filter(t=>t.page!==at);
    timersBox.replaceChildren(...[...here,...others].map(timerBtn));
    box.replaceChildren(...[at?h('p',{class:'steptext'},pages[at]):h('div',{class:'panel'},h('div',{class:'rows'},s.ing.map(i=>row({title:i.n,fig:i.q?P.qfig(i.q,i.u):null})),!s.ing.length&&row({title:'No ingredients listed'}))),timersBox,at<pages.length-1&&h('div',{class:'upnext'},h('b',null,at?'Then':'First'),h('p',null,pages[at+1]))].filter(Boolean));
    box.scrollTop=0;paint();
    const last=at===pages.length-1;
    foot.replaceChildren(btn('Back',()=>{at--;show()},'',{disabled:!at}),btn(last?'Finish':'Next',()=>{if(last)finish(r,n);else{at++;show()}},'main'));
  }
  full.addEventListener('keydown',e=>{
    if(e.key==='Escape')go('#cook/'+encodeURIComponent(r.id));
    if(e.key==='ArrowRight'&&at<pages.length-1){at++;show()}if(e.key==='ArrowLeft'&&at){at--;show()}
    if(e.key==='Tab'){const f=[...full.querySelectorAll('button:not(:disabled)')];if(e.shiftKey&&(document.activeElement===f[0]||document.activeElement===title)){e.preventDefault();f.at(-1).focus()}else if(!e.shiftKey&&document.activeElement===f.at(-1)){e.preventDefault();f[0].focus()}}
  });
  document.getElementById('shell').after(full);document.documentElement.style.overflow='hidden';
  show();title.focus({preventScroll:true});tick=setInterval(paint,500);wake();
}
function stop(){clearInterval(tick);timers=[];if(full){full.remove();full=null;document.documentElement.style.overflow=''}lock?.release?.().catch(()=>{});lock=null}

// ---- finish: every line says how much and from where ----
function finish(r,n){
  const st=P.st(),today=App.today(),sh=sheet({title:'What was really used?',sub:r.name,tall:true});
  const lines=[],bare=[];
  for(const i of KN.scale(r,n).ing){
    if(!i.q){bare.push(i.n);continue}
    const lots=KN.available(st,{foodId:i.foodId,name:i.n},today).lots,u=KN.unit(i.u)||'pc';let left=i.q;
    for(const s of lots){
      const f=s.food||P.food(i.foodId),want=Food.conv(f,left,u,s.lot.unit);if(want===null||left<=.0005)continue;
      const take=Math.min(want,s.q);lines.push({name:i.n,foodId:i.foodId||s.lot.foodId,lotId:s.lot.id,q:+take.toFixed(3),u:s.lot.unit,lots});
      left=take>=want-.0005?0:left-Food.conv(f,take,s.lot.unit,u);
    }
    if(left>.0005)lines.push({name:i.n,foodId:i.foodId,lotId:null,q:+left.toFixed(3),u,lots});
  }
  const box=h('div',{class:'ings'}),inc=h('p',{class:'note'});
  const incomplete=()=>{const l=[...new Set(lines.filter(x=>x.q&&KN.nutrients(P.food(x.foodId),x.q,x.u).kcal===null).map(x=>x.name))];
    inc.textContent=[l.length&&P.track()!=='none'?`No values for ${P.list(l)}, so the values of this dish stay incomplete.`:'',bare.length?`Not counted, because the recipe gives no amount: ${P.list(bare)}.`:''].filter(Boolean).join(' ')};
  const drawLines=()=>{box.replaceChildren(...lines.map((x,j)=>{
    const unit=h('span',{class:'uni'},x.u==='pc'?'pc':x.u);
    const q=input({class:'in num',inputmode:'decimal',value:KN.fmt(x.q,3),'aria-label':`Amount of ${x.name}`,oninput:()=>{x.q=KN.parseNum(q.value);x.bad=x.q===null;q.setAttribute('aria-invalid',x.bad);incomplete()}});
    const from=h('select',{class:'in','aria-label':`${x.name}: taken from`,onchange:()=>{
      const l=x.lots.find(s=>s.lot.id===from.value);x.lotId=l?.lot.id||null;
      if(l){const v=Food.conv(l.food,x.q||0,x.u,l.lot.unit);if(v!==null)x.q=+v.toFixed(3);x.u=l.lot.unit;x.foodId=l.lot.foodId||x.foodId;drawLines();box.querySelectorAll('select')[j]?.focus()}}},
      x.lots.map(s=>h('option',{value:s.lot.id},`${P.LOC[s.lot.loc]}, ${P.qty(s.q,s.lot.unit)}`)),h('option',{value:''},'Not from the pantry'));
    from.value=x.lotId||'';
    return h('div',{class:'ing'},h('b',null,x.name),ib('close','Not used: '+x.name,()=>{lines.splice(j,1);drawLines()}),h('div',{class:'ingq'},h('div',{class:'qu'},q,unit),from));
  }));incomplete()};
  drawLines();
  const hh=P.num(P.prof().household)||1;
  const others0=Math.max(0,Math.min(hh-1,n-1)),mealNow=P.mealNow();
  const made=stepper({value:n,min:1,label:'portions made',onchange:()=>upd()}),me=stepper({value:Math.min(1,n),min:0,label:'eaten by me',onchange:()=>upd()}),ot=stepper({value:others0,min:0,label:'eaten by others',onchange:()=>upd()});
  const meal=choice({label:'Goes into the diary as',options:Object.entries(P.MEAL),value:mealNow});
  const rest=h('p',{class:'result','aria-live':'polite'});
  const loc=P.place('fridge',null,'Where does the rest go'),date=P.dateForm(r.keeps?{kind:'best_before',d:KN.addDays(today,r.keeps)}:null);
  const over=()=>made.value-me.value-ot.value;
  const upd=()=>{const x=over();rest.className='result'+(x<0?' bad':'');rest.textContent=x<0?'More eaten than made.':x?`${P.qty(x,'portion')} left to store`:'Nothing left to store'};upd();
  const count=(t,s)=>h('div',{class:'row'},h('div',{class:'still'},h('span',{class:'rt'},h('b',null,t)),s.el));
  const add=btn('Something else',()=>Food.pickFood('What else was used?',f=>{const lots=KN.available(P.st(),{foodId:f.id,name:f.name},today).lots;lines.push({name:f.name,foodId:f.id,lotId:null,q:100,u:f.per,lots});drawLines()}));
  sh.body(h('div',{class:'stack'},box,h('div',{class:'btns'},add),inc,
    h('div',{class:'rows sep'},count('Portions made',made),count('Eaten now by me',me),count('Eaten now by others',ot)),rest,meal.el,loc.el,date.el));
  sh.foot(btn('Save',()=>{
    if(over()<0)return sh.error('More eaten than made. Check the portions.');
    if(lines.some(x=>x.bad))return sh.error('One amount is not a number.');
    if(!date.ok())return sh.error('Choose the date, or “No date”.');
    const need=new Map();for(const x of lines)if(x.lotId&&x.q)need.set(x.lotId,(need.get(x.lotId)||0)+x.q);
    for(const [id,q] of need)if(q>KN.lotQty(P.st(),id)+.001){const x=lines.find(x=>x.lotId===id);return sh.error(`${x.name}: only ${P.qty(KN.lotQty(P.st(),id),x.u)} there.`)}
    const uses=lines.filter(x=>x.q>0).map(({name,foodId,lotId,q,u})=>({name,foodId:foodId||null,lotId,q,u}));
    const op={t:'recipe.cook',recipeId:r.id,portions:made.value,uses,loc:loc.value,date:date.get(),...(me.value&&{eat:{portions:me.value,d:today,meal:meal.value}})};
    const more=ot.value?[b=>({t:'lot.set',lotId:b.id,q:over(),why:'correct'})]:[];
    if(run([op,...more],{say:over()?`Cooked. ${P.qty(over(),'portion')} in the ${P.LOC[loc.value].toLowerCase()}`:'Cooked and eaten',sheet:sh})){closeAll();go('#cook/'+encodeURIComponent(r.id))}
  },'main'));
}
window.Cooking={start,stop,times};
})();
