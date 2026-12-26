// The one place that touches the saved document. Every commit reads it fresh, applies one operation and writes once.
(function(){'use strict';
const KEY='kogsnutrition-v1';
const PARTS=['foods','diary','lots','moves','recipes','shop','buys','profile','hints','tomb','marks','water','plan','media'];
const empty=()=>({v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},marks:{},water:{},plan:{},media:{},done:[]});
const isObj=x=>x&&typeof x==='object'&&!Array.isArray(x);
const listeners=new Set();
let example=false;
let state=empty(), undo=null, problem=null, memory=null; // memory: the text itself when the browser gives no storage

function readRaw(){
  if(memory!==null)return memory||null;
  try{return localStorage.getItem(KEY)}catch{memory='';problem='blocked';return null}
}
function parse(raw){
  if(!raw)return empty();
  let s;try{s=JSON.parse(raw)}catch{return null}
  if(!isObj(s)||s.v!==1)return null;
  const out={...empty(),...s};
  for(const k of PARTS)if(!isObj(out[k]))return null;
  if(!Array.isArray(out.done))out.done=[];
  if(!Number.isFinite(out.rev))out.rev=0;
  return out;
}
function load(){
  const raw=readRaw(),s=parse(raw);
  if(s)return s;
  // Unreadable: keep the text under another key and start empty, so nothing is overwritten.
  try{localStorage.setItem(KEY+'-broken-'+Date.now(),raw);localStorage.removeItem(KEY);problem='broken'}
  catch{memory='';problem='brokenstuck'} // no room for a copy: leave the original where it is and work in memory
  return empty();
}
function write(next){
  const text=JSON.stringify(next);
  if(memory!==null){memory=text;return}
  try{localStorage.setItem(KEY,text)}
  catch(e){const x=new Error('full');x.code='full';throw x}
}
function emit(remote){for(const f of listeners)f(state,remote)} // remote: changed by another tab or device, not by the person here
function put(prev,next,undoable,remote){
  if(!(next.rev>prev.rev))next={...next,rev:prev.rev+1};
  // what still has to be sent is noted first: should the browser stop between the two, too much is sent, never too little
  Store.before?.(prev,next,remote);
  write(next);state=next;if(undoable)undo={before:prev,after:next};else if(!remote)undo=null;emit(remote);
}

const Store={
  get state(){return state},
  // what is saved right now: another tab may have written before this one heard of it
  fresh(){return state=load()},
  /* The example: made on 25 December 2026, moved so that this day is today. From here on nothing is read from or written to the
     storage of the browser; the person's own data waits there untouched. */
  get isExample(){return example},
  example(data){
    const from=Date.UTC(2026,11,25),n=new Date(),shift=Math.round((Date.UTC(n.getFullYear(),n.getMonth(),n.getDate())-from)/864e5),ms=shift*864e5;
    const day=d=>new Date(Date.parse(d+'T00:00:00Z')+ms).toISOString().slice(0,10);
    memory=JSON.stringify(data).replace(/\b20\d\d-\d\d-\d\d\b/g,day).replace(/"(at|up)":(\d{13})/g,(_,k,t)=>`"${k}":${Math.min(+t+ms,Date.now()-1000)}`);example=true;
  },
  get problem(){return problem},
  clearProblem(){problem=null},
  init(){state=load();return state},
  on(f){listeners.add(f);return()=>listeners.delete(f)},
  // One operation, or a list of them that is saved (and undone) as one step. A function in the list
  // gets the result of the first operation and returns the next one. Returns the result of the first.
  commit(ops){
    const prev=load(),now=Date.now();let next=prev,first;
    for(const o of [ops].flat()){const op=typeof o==='function'?o(first):o,r=KN.apply(next,op,now);next=r.state;first??=r.result}
    if(next===prev){state=prev;return first}
    put(prev,next,true);return first;
  },
  // like commit, for what no person did here (the plan that Morrow tells): no undo, no message
  quiet(ops,who=true){
    const prev=load(),now=Date.now();let next=prev;
    for(const o of [ops].flat())next=KN.apply(next,o,now).state;
    if(next!==prev&&KN.changedKeys(prev,next).length)put(prev,next,false,who);else state=prev;
  },
  canUndo(){return !!undo},
  // Takes back what the last change did and nothing else: what other devices changed since stays.
  undo(){
    const cur=load();if(!undo){state=cur;return false}
    const {before,after}=undo;put(cur,Sync.revert(cur,KN.withoutChange(cur,before,after),Date.now()),false);return true;
  },
  replace(next){const prev=load();put(prev,next,true)}, // import of a backup
  merge(next){put(load(),next,false,true)}, // from another device; not undoable
  wipe(){put(load(),empty(),false)},
};
addEventListener('storage',e=>{if(!example&&(e.key===KEY||e.key===null)){state=load();emit(true)}});
window.Store=Store;
})();
