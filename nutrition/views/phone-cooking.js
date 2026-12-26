// Cooking on the phone: one step a screen, timers that run on, and what was made of it.
// The session lives on this device (App.save 'cooking'); its key makes the one operation id of the finished dish, so a double
// tap, or a second device that cooked the same planned meal, counts it once.
(function(){'use strict';
const {h,icon,sheet,run,toast,closeAll,go}=App;
const {btn,ib,stepper,choice}=P;
const enc=encodeURIComponent;
let full=null,open=null,tick=0,audio=null;

const session=()=>{const s=App.saved('cooking');return s&&P.st().recipes[s.rid]?s:null};
const keep=s=>App.save('cooking',s);
const timers=()=>App.saved('timers')||[];
const keepTimers=l=>{App.save('timers',l.length?l:null);arm()};
const logged=slot=>Object.values(P.st().diary).some(e=>e.slot===slot);
const made=key=>!!P.st().lots['cook:'+key+'-0'];
function fresh(r,n){
  const today=App.today(),planned=Plan.list().find(x=>x.d===today&&x.recipeId===r.id&&x.kind==='cook'&&!logged(x.slot));
  const key=planned&&!made(planned.slot+':'+r.id)?planned.slot+':'+r.id:App.uid();
  return{rid:r.id,n:n??planned?.portions??r.serves,step:0,key,used:[],...(planned&&{slot:planned.slot,meal:planned.meal})};
}

// ---- timers: they are times of day, so they run on while the page is closed ----
function beep(){try{for(const t of [0,.35,.7]){const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=880;g.gain.value=.25;o.connect(g).connect(audio.destination);o.start(audio.currentTime+t);o.stop(audio.currentTime+t+.2)}}catch{}try{navigator.vibrate?.([200,100,200])}catch{}}
function ring(){
  const list=timers();let news=false;
  for(const t of list)if(!t.rang&&t.end<=Date.now()){t.rang=true;news=true;beep();
    if(!full)toast(`${t.text} are up: ${t.name}, step ${t.step+1}`,{ms:15000,open:['Open',`#cook/${enc(t.rid)}/go`]})}
  if(news)App.save('timers',list);
  open?.paint();
}
function arm(){
  const on=timers().length>0;
  if(on&&!tick)tick=setInterval(ring,500);else if(!on&&tick){clearInterval(tick);tick=0}
}
function timerButton(t){
  const running=timers().find(x=>x.k===t.k);
  const b=h('button',{type:'button',class:'btn cm-timer',key:'t-'+t.k,onclick:()=>{
    if(running)keepTimers(timers().filter(x=>x.k!==t.k));
    else{try{audio||=new AudioContext();audio.resume()}catch{}keepTimers([...timers(),{...t,end:Date.now()+t.s*1000,rang:false}])}
    open?.timers()}});
  return b;
}
function timerText(t,here){
  const x=timers().find(y=>y.k===t.k),left=x?(x.end-Date.now())/1000:t.s,up=x&&left<=0,where=here?'':` (step ${t.step+1})`;
  return[x&&!up?'on':up?'up':'',up?`${t.text} are up${where}`:x?`${Cooking.clock(left)} left${where}, stop`:`Start ${t.text} timer`];
}

// ---- which ingredients a step speaks of ----
const PLAIN=new Set('and the with fresh dried ground large small low fat free white red green black frozen canned chopped plain light'.split(' '));
function inStep(name,text){
  const all=KN.normName(name).split(/[^a-z0-9]+/).filter(w=>w.length>2),words=all.filter(w=>!PLAIN.has(w)),t=KN.normName(text);
  return(words.length?words:all).some(w=>new RegExp('\\b'+(w.length>3?w.replace(/(es|s)$/,''):w)).test(t));
}
const ingLine=i=>h('li',null,h('span',null,i.n),h('b',null,i.q?P.qty(i.q,KN.unit(i.u)||i.u||'pc'):''));

// ---- cooking mode ----
function close(){
  if(!full)return;
  full.remove();full=null;open=null;document.documentElement.style.overflow='';Phone.awake(false);
}
function start(r,n){
  close();
  let s=session();
  if(!s||s.rid!==r.id){
    const was=s,wasTimers=timers();s=fresh(r,n);
    if(was){const name=P.st().recipes[was.rid].name;toast(`Cooking of ${name} was closed`,{undo:()=>{keep(was);keepTimers(wasTimers);go(`#cook/${enc(was.rid)}/go`)}})}
  }else if(n&&n!==s.n)s.n=n;
  keep(s);
  const dish=KN.scale(r,s.n),steps=r.steps.length?r.steps:['This recipe has no steps written down. Cook it your way, then finish.'];
  s.step=Math.min(s.step,steps.length-1);
  const back=()=>go('#cook/'+enc(r.id));
  const title=h('h2',{tabindex:'-1'}),bar=h('i'),body=h('div',{class:'cm-body'}),tbox=h('div',{class:'cm-timers'}),foot=h('div',{class:'cm-foot'});
  full=h('div',{class:'full cm',role:'dialog','aria-modal':'true','aria-label':'Cooking '+r.name},
    h('div',{class:'cm-head'},ib('close','Leave cooking mode',back),h('div',null,title,h('small',null,r.name)),btn('Ingredients',ingredients,'small',{key:'cm-ing'})),
    h('div',{class:'prog'},bar),body,tbox,foot);
  const perStep=steps.map((t,i)=>Cooking.times(t).map((x,j)=>({k:`${r.id}.${i}.${j}`,s:x.s,text:x.text.replace(/\.$/,''),step:i,rid:r.id,name:r.name})));
  let shown=[];
  function paint(){for(const [b,t] of shown){const [cls,text]=timerText(t,t.step===s.step&&t.rid===r.id);if(b.dataset.say===text)continue;b.dataset.say=text;b.className='btn cm-timer '+cls;b.replaceChildren(icon('clock'),text)}}
  function drawTimers(){
    const here=perStep[s.step],others=timers().filter(t=>!here.some(x=>x.k===t.k));
    shown=[...here,...others].map(t=>[timerButton(t),t]);tbox.replaceChildren(...shown.map(x=>x[0]));paint();
  }
  function show(){
    title.textContent=`Step ${s.step+1} of ${steps.length}`;bar.style.width=100*(s.step+1)/steps.length+'%';
    const text=steps[s.step],mine=dish.ing.filter(i=>inStep(i.n,text));
    body.replaceChildren(...[h('p',{class:'cm-step'+(text.length>220?' long':'')},text),mine.length>0&&h('ul',{class:'cm-ing','aria-label':'Ingredients of this step'},mine.map(ingLine))].filter(Boolean));
    body.scrollTop=0;drawTimers();
    const last=s.step===steps.length-1;
    foot.replaceChildren(btn('Previous',()=>turn(-1),'',{disabled:!s.step,key:'cm-prev'}),btn(last?'Finish cooking':'Next step',()=>last?finish(r,{session:s}):turn(1),'main',{key:'cm-next'}));
  }
  function turn(by){const to=s.step+by;if(to<0||to>=steps.length)return;s.step=to;keep(s);show()}
  function ingredients(){
    const sh=sheet({title:'Ingredients',sub:`${KN.fmt(s.n)} ${P.plural(s.n,'portion')}`});
    sh.body(h('ul',{class:'cm-ing all'},dish.ing.map(ingLine),s.used.map(u=>h('li',null,h('span',null,'Taken: '+u.name),h('b',null,P.qty(u.q,u.u))))));
    sh.foot(btn([icon('scan'),'Scan what you use'],()=>{sh.close();Cooking.scanUse(r,s.n,Cooking.plan(r,s.n,s.used).lines,u=>{Cooking.put(s.used,u);keep(s)})},'wide'));
  }
  full.addEventListener('keydown',e=>{
    if(e.key==='Escape')back();if(e.key==='ArrowRight')turn(1);if(e.key==='ArrowLeft')turn(-1);
  });
  open={paint,timers:drawTimers};
  document.getElementById('shell').after(full);document.documentElement.style.overflow='hidden';
  show();arm();title.focus({preventScroll:true});Phone.awake(true);
}

const keptUntil=x=>{const f=P.dateForm(x);f.el.querySelector('legend').textContent='Keep until';return f};

// ---- what was made: portions, place, photo, and what came out of the pantry ----
function finish(r,o={}){
  const s=o.session||fresh(r),today=App.today(),sh=sheet({title:'Cooking done',sub:r.name,tall:true,onclose:()=>{if(url)URL.revokeObjectURL(url);url=null}});
  let url=null,file=null,saving=false;
  const scaled=Cooking.plan(r,s.n,s.used),lines=scaled.lines;
  // portions
  const slotDone=s.slot&&logged(s.slot),hh=P.num(P.prof().household)||1;
  const n=stepper({value:s.n,min:1,step:1,label:'portions made',onchange:()=>upd()}),me=stepper({value:slotDone?0:Math.min(1,s.n),min:0,label:'eaten now by you',onchange:()=>upd()}),
    others=stepper({value:Math.max(0,Math.min(hh-1,s.n-1)),min:0,label:'eaten now by others',onchange:()=>upd()});
  const count=(t,st)=>h('div',{class:'ck-count'},h('span',null,t),st.el);
  const rest=h('p',{class:'result','aria-live':'polite'});
  const meal=choice({label:'Goes into the diary as',options:Object.entries(P.MEAL),value:o.meal||s.meal||P.mealNow()});
  const until=r.keeps?{kind:'best_before',d:KN.addDays(today,r.keeps)}:null;
  // in the freezer the fridge's date does not hold: the form starts empty there
  let date;const dbox=h('div'),dated=x=>{date=keptUntil(x);dbox.replaceChildren(date.el)};dated(until);
  const loc=P.place('fridge',v=>dated(v==='freezer'?null:until),'Where the rest goes');
  const left=()=>n.value-me.value-others.value;
  const mealBox=h('div',null,meal.el),storeBox=h('div',{class:'stack'},loc.el,dbox);
  function upd(){const x=left();rest.className='result'+(x<0?' bad':'');
    rest.textContent=x<0?'More eaten than made.':x?`${P.qty(x,'portion')} left over`:'Nothing left over';
    mealBox.hidden=!me.value;storeBox.hidden=x<=0}
  upd();
  // the photo, if one is wanted
  const cover=!!Photos.cover(r.id);
  const use=choice({label:'Use this photo',hide:true,options:cover?[['history','Meal history only'],['cover','Set as recipe cover']]:[['cover','Set as recipe cover'],['history','Meal history only']],value:cover?'history':'cover'});
  const photo=h('div',{class:'ck-done-photo'});
  const take=source=>()=>{PhotoSheet.pick(source).then(f=>{if(!f||!sh.open)return;file=f;if(url)URL.revokeObjectURL(url);url=URL.createObjectURL(f);drawPhoto()})};
  function drawPhoto(){
    photo.replaceChildren(h('h3',null,'Add a photo',h('small',null,' optional')),...(file
      ?[h('div',{class:'ph-shot'},h('img',{src:url,alt:'Your photo of the dish'})),use.el,btn('Skip the photo',()=>{file=null;drawPhoto()},'small',{key:'ck-nophoto'})]
      :[h('div',{class:'ck-two'},btn([icon('camera'),'Take photo'],take('camera'),'',{key:'ck-camera'}),btn('Choose from library',take('library'),'',{key:'ck-library'}))]));
  }
  drawPhoto();
  // from the pantry
  const sum=h('summary'),note=h('p',{class:'note'});
  const ed=Cooking.lineEditor(lines,()=>{const k=lines.filter(x=>x.lotId&&x.q>0).length;sum.textContent=k?`${k} ${P.plural(k,'item')} taken from the pantry`:'Nothing is taken from the pantry';
    const loose=scaled.bare.filter(b=>!lines.some(l=>l.ing===b.ing)).map(b=>b.n);note.textContent=loose.length?`Not counted, the recipe gives no amount: ${P.list(loose)}.`:''});
  ed.draw();
  const amounts=h('details',{class:'ck-used'},sum,ed.el,h('div',{class:'ck-two'},btn('Add another food',()=>Cooking.addOther(lines,ed.draw)),btn([icon('scan'),'Scan a food'],()=>Cooking.scanUse(r,s.n,lines,u=>{Cooking.place(lines,u);ed.draw()}))),note);
  sh.body(h('div',{class:'stack'},h('div',null,count('Portions made',n),count('Eaten now by you',me),count('Eaten now by others',others),rest),
    slotDone&&h('p',{class:'note'},`${P.MEAL[s.meal]} is already logged, so it is not logged again.`),mealBox,storeBox,photo,amounts));
  const save=btn('Save and finish',async()=>{
    if(saving)return;
    if(left()<0)return sh.error('More eaten than made. Check the portions.');
    if(left()>0&&!date.ok())return sh.error('Choose the date, or “No date”.');
    const wrong=Cooking.check(lines);if(wrong){amounts.open=true;return sh.error(wrong)}
    // one id for this session. An id whose dish was taken back with Undo is spent, a new one is needed then.
    let key=s.key;while(P.st().done.includes('cook:'+key)&&!made(key))key+='.again';
    const already=()=>{done();toast('This cooking was already saved')};
    if(made(key))return already();
    saving=true;save.disabled=true;save.textContent='Saving';
    let failed=null;
    if(file){
      const at={ref:r.id,file,title:r.name,d:today};
      try{await Photos.add({...at,kind:'meal',id:'meal:cook:'+key,...(me.value&&{meal:meal.value}),...(s.slot&&{slot:s.slot})});
        if(use.value==='cover')await Photos.add({...at,kind:'cover'})}
      catch(e){if(!e.code)console.error(e);failed=Photos.why(e)}
    }
    if(made(key))return already(); // another device was quicker while the photo was worked on
    const slot=s.slot&&!logged(s.slot)?s.slot:P.slotFor(today,meal.value,r.id);
    const op={id:'cook:'+key,t:'recipe.cook',recipeId:r.id,portions:n.value,uses:Cooking.uses(lines),loc:loc.value,date:left()>0?date.get():{kind:'unknown',d:null},
      ...(me.value&&{eat:{portions:me.value,d:today,meal:meal.value,...(slot&&{slot})}})};
    const rest_=left(),eaten=others.value?[b=>({id:'cook:'+key+':others',t:'lot.set',lotId:b.id,q:rest_,why:'correct'})]:[];
    if(!run([op,...eaten],{say:failed?`Cooked, but the photo was not kept. ${failed}`:rest_>0?`Cooked. ${P.qty(rest_,'portion')} in the ${P.LOC[loc.value].toLowerCase()}`:'Cooked and eaten',sheet:sh})){saving=false;save.disabled=false;save.textContent='Save and finish';return}
    window.HOST?.send({op:'cooked',arg:{recipeId:r.id,portions:n.value}});
    done();o.after?.();
  },'main wide',{key:'ck-save','data-once':true});
  function done(){
    if(session()?.key===s.key){App.save('cooking',null);keepTimers(timers().filter(t=>t.rid!==r.id))}
    closeAll();if(!o.stay)go('#cook/'+enc(r.id));else App.redraw();
  }
  sh.foot(save);
}
// stop without saving: nothing was counted yet, so there is nothing to take back but the session itself
function discard(){
  const s=session();if(!s)return;const was=timers();
  App.save('cooking',null);keepTimers(was.filter(t=>t.rid!==s.rid));App.redraw();
  toast('Cooking stopped',{undo:()=>{keep(s);keepTimers(was);App.redraw()}});
}
addEventListener('load',()=>setTimeout(arm,800));
window.PhoneCooking={start,close,finish,session,discard,keptUntil};
})();
