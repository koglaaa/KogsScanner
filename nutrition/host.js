// Morrow Table inside Morrow. Morrow shows this app in a sandboxed frame that has no storage and no network of its own.
// This file, loaded first and only there, stands in for both: storage is a copy that Morrow keeps, everything else is a
// request to Morrow. The app itself does not change; where it must behave differently it asks `window.HOST`.
//   window.MORROW = {store: {key: text}, sync, dark, hash, photos, tabs}   set by Morrow before this file
//   window.MORROW.plan, and later {say: 'plan', plan, more}: what Meal planning has for some days, [{d, meal, name, recipeId?, slot, kind, ok, when}]; optional
//   more: {water: {target, ml, list: [{id, at, ml}]}, draft: {label, items: [{name, q, u, need}]}, week: {n, of}, prep: {when, text}, saved: week with a sent list}   what only Morrow knows
//   HOST.ask(op, arg) -> promise, rejects with {code}
(function(){'use strict';
const boot=window.MORROW||{},waiting=new Map(),heard={};
let n=0,hash=boot.hash||'';
const send=m=>parent.postMessage({table:1,...m},'*');
const ask=(op,arg)=>new Promise((yes,no)=>{const id=++n;waiting.set(id,{yes,no});send({op,id,arg})});
function shelf(first,tell){
  const m=new Map(Object.entries(first)),put=(k,v)=>{m.set(String(k),String(v));tell(String(k),String(v))};
  // Object.keys(localStorage) is used when everything is deleted, so the keys must be own properties
  return new Proxy({getItem:k=>m.get(String(k))??null,setItem:put,removeItem:k=>{m.delete(String(k));tell(String(k),null)},take:(k,v)=>{if(v==null)m.delete(k);else m.set(k,v)}},
    {ownKeys:()=>[...m.keys()],getOwnPropertyDescriptor:(t,k)=>m.has(k)?{value:m.get(k),enumerable:true,configurable:true}:undefined});
}
const local=shelf(boot.store||{},(k,v)=>send({op:'store',arg:{k,v}}));
Object.defineProperty(window,'localStorage',{value:local});
Object.defineProperty(window,'sessionStorage',{value:shelf({},()=>{})});
const tabs=on=>document.documentElement.toggleAttribute('data-tabs',!!on);tabs(boot.tabs);
const theme=dark=>document.documentElement.dataset.theme=dark?'dark':'light';theme(boot.dark);
const loc={get hash(){return hash},set hash(h){h=h&&h[0]!=='#'?'#'+h:h;if(h===hash)return;hash=h;dispatchEvent(new Event('hashchange'))},
  // changes the address without opening the page again
  swap(h){hash=h;at()}};
// the tabs of Morrow show which page is open
const at=()=>send({op:'at',arg:hash});
addEventListener('message',e=>{
  const m=e.data;if(e.source!==parent||!m||m.table!==1)return;
  if(m.id){const w=waiting.get(m.id);waiting.delete(m.id);if(w)m.ok?w.yes(m.value):w.no(Object.assign(new Error(m.text||m.code||'error'),{code:m.code||'error',say:m.text||''}));return}
  if(m.say==='theme')theme(m.dark);
  else if(m.say==='tabs')tabs(m.on);
  else if(m.say==='plan'){HOST.plan=plan(m.plan);HOST.more=m.more||{};Plan.said();App.refresh(null,true)}
  else if(m.say==='go')App.go(m.hash);
  else if(m.say==='stored'){local.take(m.k,m.v);dispatchEvent(Object.assign(new Event('storage'),{key:m.k}))}
  else heard[m.say]?.(m);
});
// links inside the app change the page here; the frame itself never goes anywhere
document.addEventListener('click',e=>{
  const a=e.target.closest?.('a[href]');if(!a)return;e.preventDefault();
  const h=a.getAttribute('href');if(h[0]==='#')App.go(h);
});
// Morrow's own shortcut keeps working while the cursor is in here
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.altKey&&e.key.toLowerCase()==='f'){e.preventDefault();send({op:'search'})}});
// a file of Morrow, run as a script: the barcode and the PDF reader are large and only loaded when needed
const run=(text,module)=>new Promise((yes,no)=>{const s=document.createElement('script');if(module)s.type='module';s.textContent=text;
  if(module){const k='ran'+(++n);window[k]=()=>{delete window[k];yes()};s.textContent+=`\n;window.${k}();`}
  s.onerror=()=>no(new Error('load'));document.head.append(s);if(!module)yes();else setTimeout(()=>no(new Error('load')),20000)});
const plan=l=>Array.isArray(l)?l.filter(x=>x&&typeof x.name==='string'&&x.name&&typeof x.d==='string'):[];
window.HOST={plan:plan(boot.plan),more:boot.more||{},ask,send,loc,at,sync:!!boot.sync,photos:!!boot.photos,example:!!boot.example,on:(say,f)=>{heard[say]=f},
  load:async(name,module)=>{for(const text of await ask('file',name))await run(text,module)}};
})();
