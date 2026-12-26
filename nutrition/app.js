// Shell: DOM helper, router, sheets, toast, and the one way to run an operation.
(function(){'use strict';
const $=id=>document.getElementById(id);
const SVG='http://www.w3.org/2000/svg';

const HOST=window.HOST,loc=HOST?HOST.loc:location; // HOST: this app runs inside Morrow (host.js)

function h(tag,props,...kids){
  // inside Morrow nothing leads out of it: a link to another website is plain text there
  if(HOST&&tag==='a'&&/^https?:/.test(props?.href||''))return h('span',null,...kids);
  const e=document.createElement(tag);
  for(const [k,v] of Object.entries(props||{})){
    if(v==null||v===false)continue;
    if(k.startsWith('on'))e.addEventListener(k.slice(2),v);
    else if(k==='value')e.value=v;
    else if(k==='checked')e.checked=!!v;
    else if(k==='text')e.textContent=v;
    else if(k==='style')e.style.cssText=v; // as an attribute the page's own security rules would drop it
    else e.setAttribute(k==='key'?'data-k':k,v===true?'':v);
  }
  e.append(...kids.flat(9).filter(x=>x!=null&&x!==false&&x!==''));
  return e;
}
function icon(name){
  const s=document.createElementNS(SVG,'svg'),u=document.createElementNS(SVG,'use');
  s.setAttribute('class','ico');s.setAttribute('aria-hidden','true');u.setAttribute('href','#i-'+name);s.append(u);return s;
}
const uid=()=>{const b=crypto.getRandomValues(new Uint8Array(9));return Date.now().toString(36)+Array.from(b,x=>(x%36).toString(36)).join('')};

// ---- sheets: modal panels that sit above the page, so opening one never moves the page ----
const stack=[];
function shield(){
  const top=stack.at(-1);
  $('shell').inert=!!top;document.body.classList.toggle('sheeton',!!top);
  document.querySelectorAll('.full').forEach(f=>f.inert=!!top);
  stack.forEach(s=>s.back.inert=s!==top);
}
function sheet({title,sub,body,foot,tall,onclose,focus}){
  const from=document.activeElement,fromKey=from?.dataset?.k;
  const h2=h('h2',{tabindex:'-1',id:'sh'+uid()}),sbody=h('div',{class:'sbody'}),sfoot=h('div',{class:'sfoot'});
  const box=h('div',{class:'sheet'+(tall?' tall':''),role:'dialog','aria-modal':'true','aria-labelledby':h2.id},
    h('div',{class:'shead'},h2,h('button',{type:'button',class:'ib','aria-label':'Close',onclick:()=>s.close()},icon('close'))),sbody,sfoot);
  const back=h('div',{class:'back'},box);
  let downOnBack=false;
  // the page behind stays where it is
  for(const t of ['wheel','touchmove'])back.addEventListener(t,e=>{if(!sbody.contains(e.target)||sbody.scrollHeight<=sbody.clientHeight)e.preventDefault()},{passive:false});
  back.addEventListener('pointerdown',e=>downOnBack=e.target===back);
  back.addEventListener('click',e=>{if(e.target===back&&downOnBack&&e.detail<2)s.close()}); // not the second half of a double click
  back.addEventListener('keydown',e=>{
    if(e.key==='Escape'){e.stopPropagation();s.close()}
    if(e.key==='Tab'){
      const f=[...box.querySelectorAll('button,input,select,textarea,a[href],summary')].filter(x=>!x.disabled&&x.getClientRects().length);
      if(!f.length)return;
      const a=document.activeElement;
      if(e.shiftKey&&(a===f[0]||a===h2)){e.preventDefault();f.at(-1).focus()}
      else if(!e.shiftKey&&a===f.at(-1)){e.preventDefault();f[0].focus()}
    }
  });
  // new content must not drop the keyboard focus out of the sheet
  const hold=()=>{if(back.isConnected&&stack.at(-1)===s&&!box.contains(document.activeElement))h2.focus({preventScroll:true})};
  const s={back,box,open:true,
    tall(on){box.classList.toggle('tall',on)},
    title(t,sb){h2.replaceChildren(t);if(sb)h2.append(h('small',null,sb))},
    body(...n){sbody.replaceChildren(...n.flat(9).filter(Boolean));sbody.scrollTop=0;hold()},
    foot(...n){const k=n.flat(9).filter(Boolean);sfoot.replaceChildren(...k);sfoot.hidden=!k.length;hold()},
    error(t){let e=sfoot.querySelector('.err');if(!e){e=h('p',{class:'err',role:'alert'});sfoot.prepend(e)}e.textContent=t||'';sfoot.hidden=false},
    close(){
      if(!s.open)return;s.open=false;
      stack.splice(stack.indexOf(s),1);back.remove();shield();onclose?.();
      if(!stack.length||from?.isConnected){
        const t=from?.isConnected?from:fromKey?document.querySelector(`[data-k="${CSS.escape(fromKey)}"]`):null;
        (t||$('main')).focus({preventScroll:true});
      }
    }};
  $('toast').replaceChildren(); // the person moved on; nothing may cover the new sheet
  s.title(title,sub);s.body(body||[]);s.foot(foot||[]);
  stack.push(s);$('sheets').append(back);shield();
  (focus?box.querySelector(focus):h2)?.focus({preventScroll:true});
  return s;
}
const closeAll=()=>{for(const s of [...stack].reverse())s.close()};

// After a button that counts a meal or a purchase, the second click of a double click does nothing: neither the same
// again, nor whatever came up in its place.
let counted=false;
document.addEventListener('click',e=>{
  if(e.detail>1&&counted){e.preventDefault();e.stopPropagation();return}
  counted=!!e.target.closest?.('[data-once]');
},true);

// ---- toast ----
let toastTimer=0;
function toast(text,{undo,open,ms}={}){
  clearTimeout(toastTimer);
  const t=h('div',{class:'toast'},h('p',null,text),undo&&h('button',{type:'button',onclick:()=>{
    if(typeof undo==='function')undo();else if(Store.undo())toast('Undone');else toast('Something changed since, so this can no longer be undone');
  }},'Undo'),open&&h('button',{type:'button',onclick:()=>{$('toast').replaceChildren();go(open[1])}},open[0]));
  $('toast').replaceChildren(t);
  toastTimer=setTimeout(()=>$('toast').replaceChildren(),ms||(undo||open?7000:4000));
}

// ---- operations ----
const ERR={
  not_enough:'There is not that much left.',bad_quantity:'Enter an amount above 0.',bad_unit:'This amount does not fit the food. Try grams.',
  missing:'This entry no longer exists.',expired:'The use-by date has passed, so it cannot be used here.',in_use:'There is still some of it in the pantry. Use it up or remove it there first.',
  bad_input:'Something is missing or not valid.',repeat:'This receipt is already in the app.',full:'The storage of this browser is full, so nothing was saved. Make a backup under More.'};
// a planned recipe that is eaten counts as that meal of the plan, whichever way it is logged
const withSlot=o=>{if(o.t!=='diary.add'||o.slot)return o;const slot=P.slotFor(o.d,o.meal,o.recipeId||P.st().lots[o.lotId]?.recipeId);return slot?{...o,slot}:o};
function run(op,{say,undo=true,sheet:s}={}){
  try{
    const r=Store.commit([op].flat().map(o=>typeof o==='function'?r=>({id:uid(),...o(r)}):{id:uid(),...withSlot(o)}));
    if(say)toast(say,{undo:undo&&Store.canUndo()});
    return r||{};
  }catch(e){
    if(!e.code||!ERR[e.code])console.error(e);
    const text=ERR[e.code]||'That did not work. Nothing was saved.';
    if(s)s.error(text);else toast(text);
    return null;
  }
}

// ---- router ----
const NAV=[['today','Today'],['pantry','Pantry'],['scan','Scan'],['cook','Cook'],['shopping','Shopping'],['week','Week'],['more','More']];
const Views={};
let cur=null,curHash='',view=null,listY=0;
function parseHash(){
  const [name,...args]=loc.hash.slice(1).split('/').map(x=>{try{return decodeURIComponent(x)}catch{return x}});
  return Views[name]?[name,...args]:['today'];
}
function nav(){
  const on=cur==='setup'?'more':cur==='receipt'?WIDE.matches?'pantry':'scan':cur;
  const items=NAV.map(([k,t])=>h('a',{href:'#'+k,class:k==='scan'?'scan':k==='week'||k==='more'?'wide':null,'aria-current':on===k?'page':null},icon(k),t));
  $('nav').replaceChildren(...HOST?[]:[h('span',{class:'brand'},h('img',{src:'logo.webp',class:'onlylight',alt:'Morrow Table',width:821,height:108}),h('img',{src:'logo-dark.webp',class:'onlydark',alt:'Morrow Table',width:821,height:108}))],...items);
}
// ---- a page that stands still ----
// In a wide window a view may return `stands`: then the page itself does not scroll, only the parts marked data-pane do.
// A part keeps its place through every redraw as long as its name stays the same; another name begins at the top.
const WIDE=matchMedia('(min-width:1000px)');
const paneTop=name=>{const p=document.querySelector(`[data-pane="${CSS.escape(name)}"]`);if(p)p.scrollTop=0};
function draw(keep){
  const [name,...args]=parseHash();
  const y=scrollY,k=keep&&document.activeElement?.closest('[data-k]')?.dataset.k,inMain=$('shell').contains(document.activeElement);
  const at=new Map([...document.querySelectorAll('[data-pane]')].map(p=>[p.dataset.pane,p.scrollTop]));
  view.kept=!keep; // the view may reuse what it has drawn: only the address changed, not the data
  const r=view.render(...args);
  document.body.classList.toggle('stands',!!r.stands);document.body.classList.toggle('fit',!!r.fit);
  document.title=(r.title?r.title+' – ':'')+'Morrow Table';
  const gear=h('a',{class:'ib gear',href:'#more','aria-label':'More',key:'gear'},icon('more'));
  $('head').replaceChildren(...(r.head||[h('h1',null,r.title)]),...(r.actions||[]),...(name==='more'||r.plain?[]:[gear]));
  const was=document.activeElement;
  $('main').replaceChildren(...[r.body].flat());
  if(was!==document.activeElement&&was?.isConnected)was.focus({preventScroll:true}); // it was only moved
  for(const p of document.querySelectorAll('[data-pane]'))if(at.get(p.dataset.pane))p.scrollTop=at.get(p.dataset.pane);
  if(keep){scrollTo(0,y);if(k&&inMain)document.querySelector(`#shell [data-k="${CSS.escape(k)}"]`)?.focus({preventScroll:true})}
}
function route(){
  const [name,...rest]=parseHash();
  closeAll();
  if(curHash==='#cook')listY=scrollY;
  if(view?.leave)view.leave(name);
  const back=curHash.startsWith('#cook/');cur=name;curHash=loc.hash;const other=!!view&&view!==Views[name];view=Views[name];nav();draw(false);
  scrollTo(0,name==='cook'&&!rest.length&&back?listY:0); // back from a recipe: the list stands where it was
  // another page comes in softly where it stands; nothing moves
  if(other&&!matchMedia('(prefers-reduced-motion: reduce)').matches)$('main').animate?.([{opacity:.25},{opacity:1}],{duration:180,easing:'ease-out'});
  view.enter?.(...parseHash().slice(1));HOST?.at();
  if(document.activeElement===document.body||!document.activeElement)$('main').focus({preventScroll:true});
}
let late=false;
const typing=()=>{const a=document.activeElement;return a&&$('main').contains(a)&&a.matches('input:not([type=checkbox]):not([type=radio]):not([type=file]),textarea')&&a.value!==''};
const refresh=(_,who)=>{const remote=!!who;notice();if(!view)return;
  if(remote===true&&typing()&&!view.keepsTyping?.()){late=true;return} // a change from elsewhere must not wipe what is being typed
  late=false;if(view.update)view.update();else draw(true)};
const go=hash=>{if(loc.hash===hash)route();else loc.hash=hash};
const swap=hash=>HOST?loc.swap(hash):history.replaceState(null,'',hash); // changes the address only

function notice(){
  const p=Store.problem,n=$('notice');
  const first=HOST?.sync&&Syncing.waiting()?'Getting your data from your Google Sheet…':'';
  const text=p==='broken'?'The saved data could not be read. The damaged text was kept on this device and the app started empty. If you have a backup, import it under More.'
    :p==='brokenstuck'?'The saved data could not be read and was left untouched. Nothing you enter now will be kept. Import a backup under More after freeing space.'
    :p==='blocked'?'This browser does not allow saving. What you enter is lost when the page closes. Private browsing may be the reason.':first;
  if(Store.isExample){const b=h('button',{type:'button',class:'txt',onclick:()=>{localStorage.removeItem('kogsnutrition-example');location.reload()}},'Back to my own data');document.body.classList.add('example');n.hidden=false;if(!n.firstChild)n.append(h('span',null,'Example data'),b);return}
  n.hidden=!text;if(n.textContent!==text)n.textContent=text;
}

// iPhone: keep the sheet above the on-screen keyboard
if(window.visualViewport){
  const kb=()=>{const v=Math.max(0,innerHeight-visualViewport.height-visualViewport.offsetTop),up=v>80&&visualViewport.scale<1.05;
    document.documentElement.style.setProperty('--kb',up?v+'px':'0px');document.body.classList.toggle('kbup',up)};
  visualViewport.addEventListener('resize',kb);visualViewport.addEventListener('scroll',kb);
}

function start(){
  Store.init();
  App.off=OFF.create({fetch:HOST?lookFor:(...a)=>fetch(...a),now:()=>Date.now(),storage:safeStorage()});
  Store.on(refresh);
  WIDE.addEventListener('change',()=>refresh());
  addEventListener('hashchange',route);
  $('main').addEventListener('focusout',()=>setTimeout(()=>{if(late&&!typing())refresh()},300));
  if(!loc.hash&&!HOST?.sync&&!Store.isExample&&!Object.keys(Store.state.profile).length&&!Object.keys(Store.state.diary).length&&!Object.keys(Store.state.foods).length)swap('#setup');
  Pictures.on(remote=>{if(view===Views.cook||view===Views.today)refresh(null,remote)});
  Plan.start?.();
  Syncing.start();Photos.start().then(Photos.pump);
  notice();route();
  // what is missing for the meals of the week, sent from Meal planning
  HOST?.on('add',m=>{const r=run({t:'shop.add',items:m.items},{});if(r?.ids)HOST.send({op:'added',arg:r.ids.length})});
  // Morrow asks and waits for the answer: what is stored now, and the needs of a meal plan. `dry` only says what would change
  const ASKS={state:()=>JSON.stringify(KN.exportData(Store.fresh(),Date.now())),
    shop:({plan,items,dry})=>{const op={id:uid(),t:'shop.plan',plan,items},{result}=KN.apply(Store.fresh(),op,Date.now());
      if(!dry&&result.added+result.changed+result.removed)Store.commit([op]);return result}};
  HOST?.on('ask',async m=>{
    // the first data may still be on the way from the sheet; an answer before that would be about an empty app
    for(let i=0;i<40&&Syncing.waiting();i++)await new Promise(r=>setTimeout(r,250));
    let r;try{r=Syncing.waiting()?{ok:false,code:'waiting'}:{ok:true,value:ASKS[m.ask](m.arg||{})}}catch(e){console.error(e);r={ok:false,code:e.code||'error'}}
    HOST.send({op:'answer',arg:{n:m.n,...r}})});
  // a recipe that was made in Meal planning; the same id again changes it instead of adding a second one
  HOST?.on('recipe',m=>{if(m.recipe?.id)run({t:'recipe.save',recipe:m.recipe},{})});
  if(!HOST&&'serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
  try{navigator.storage?.persist?.().catch(()=>{})}catch{}
  // a new day while the page stays open
  let day=KN.ymd(new Date());
  document.addEventListener('visibilitychange',()=>{const d=KN.ymd(new Date());if(!document.hidden&&d!==day){day=d;App.date=null;if(!stack.length)refresh()}});
}
// inside Morrow a barcode or a search word goes to Open Food Facts through Morrow, which can do that only as an installed app
async function lookFor(url){
  const r=await HOST.ask('look',url);return{status:r.status,json:async()=>JSON.parse(r.text),headers:{get:()=>null}};
}
function safeStorage(){
  try{localStorage.getItem('x');return localStorage}
  catch{const m=new Map();return{getItem:k=>m.get(k)??null,setItem:(k,v)=>m.set(k,String(v)),removeItem:k=>m.delete(k)}}
}
// Small things a page wants to find again after a reload: a filter, the step of a recipe. On this device only, never synced.
// In the example they last as long as the page.
const small=new Map();
function saved(k){try{return JSON.parse(Store.isExample?small.get(k)??null:localStorage.getItem('kogsnutrition-ui-'+k))}catch{return null}}
function save(k,v){try{const t=JSON.stringify(v);if(Store.isExample)v==null?small.delete(k):small.set(k,t);else if(v==null)localStorage.removeItem('kogsnutrition-ui-'+k);else localStorage.setItem('kogsnutrition-ui-'+k,t)}catch{}}
window.App={saved,save,h,icon,uid,sheet,closeAll,toast,run,Views,start,go,swap,loc,notice,refresh,redraw:()=>draw(true),wide:()=>WIDE.matches,paneTop,off:null,date:null,scanFor:null,
  today:()=>KN.ymd(new Date()),day:()=>App.date||App.today(),get sheets(){return stack.length},topSheet:()=>stack.at(-1)};
})();
