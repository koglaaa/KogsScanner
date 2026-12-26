// KRG Sync client. No DOM, no storage of its own: everything is handed in, so any KRG app can use it.
(function(root){'use strict';
const TABLES=['foods','diary','lots','recipes','shop','buys','hints','marks','water','plan','media'];
const KN=typeof module!=='undefined'&&module.exports?require('./core.js'):root.KN;
const has=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
const fail=code=>Object.assign(new Error(code),{code});

/* create({url, key, app, fetch, read, write, merge, pack, load, save, sent, onStatus})
   read() -> current state; write(state) saves it without undo; pack(state) -> file object
   merge(state, file) -> state (the same object when nothing changed); load()/save(rev, local): last rev seen on this device
   sent (optional): the `local` of the last save, when read().rev keeps its meaning over a reload; then the first round fetches nothing old
   sync() runs one round: fetch, merge, write, send if we know more than the store. Calls during a round are joined. */
function create(o){
  let running=null,again=false;
  async function call(body){
    const stop=new AbortController(),timer=setTimeout(()=>stop.abort(),30000);
    let r;
    // text/plain on purpose: any other type makes the browser ask first, which Apps Script can't answer
    try{r=await o.fetch(o.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({key:o.key,app:o.app,...body}),redirect:'follow',credentials:'omit',signal:stop.signal});
      r=await r.json()}
    catch{throw fail('offline')}
    finally{clearTimeout(timer)}
    if(!r.ok&&r.code!=='conflict')throw fail(r.code||'error');
    return r;
  }
  function take(r){
    if(r.data==null)return null;
    let file;try{file=JSON.parse(r.data)}catch{throw fail('damaged')}
    const mine=o.read(),next=o.merge(mine,file);  // read again after every wait: the person may have typed meanwhile
    if(next!==mine)o.write(next);
    return file;
  }
  const knowsMore=file=>!file||o.merge(file.state,o.pack(o.read()))!==file.state;
  let sentRev=o.sent??null; // local rev that is known to be in the store
  async function round(){
    const rev=o.load();
    let r=await call({op:'get',rev:sentRev===o.read().rev?rev:undefined});
    if(r.same)return;
    for(let i=0;i<5;i++){
      const file=take(r),snap=o.read();
      if(!knowsMore(file)){o.save(r.rev,snap.rev);sentRev=snap.rev;return}
      r=await call({op:'put',base:r.rev,at:Date.now(),data:JSON.stringify(o.pack(snap))});
      if(r.ok){o.save(r.rev,snap.rev);sentRev=snap.rev;if(o.read().rev!==snap.rev)again=true;return}
    }
    throw fail('busy');
  }
  function sync(){
    if(running){again=true;return running}
    running=(async()=>{
      o.onStatus?.({state:'busy'});
      try{do{again=false;await round()}while(again);o.onStatus?.({state:'ok',at:Date.now()})}
      catch(e){o.onStatus?.({state:'error',code:e.code||'error'})}
      finally{running=null;again=false}
    })();
    return running;
  }
  return{sync};
}

/* Undo that other devices understand. Putting the old state back would be reverted by the next sync, because the
   store still has the undone records. So: removed records get a tombstone, restored ones a new date, and stock
   changes stay and are balanced by an opposite move. A lot that was new stays with zero stock. */
function revert(cur,prev,now){
  const tab=(s,t)=>s[t]||{}; // a state saved before a table existed
  const out={...prev,tomb:{...cur.tomb},done:cur.done,moves:{...prev.moves,...cur.moves},rev:cur.rev+1};
  for(const t of TABLES){
    const table={...tab(prev,t)};
    for(const [id,r] of Object.entries(tab(prev,t)))if(tab(cur,t)[id]!==r&&JSON.stringify(tab(cur,t)[id])!==JSON.stringify(r)){
      const up=Math.max(now,(cur.tomb[id]||0)+1,(tab(cur,t)[id]?.up||0)+1);
      table[id]=t==='shop'?KN.restamp(r,tab(cur,t)[id],up):{...r,up};
      if(has(out.tomb,id))delete out.tomb[id];
    }
    for(const [id,r] of Object.entries(tab(cur,t)))if(!has(tab(prev,t),id)){
      if(t==='lots')table[id]=r;else out.tomb[id]=Math.max(now,r.up);
    }
    out[t]=table;
  }
  for(const [id,m] of Object.entries(cur.moves))if(!has(prev.moves,id)){
    const back='undo:'+id+':'+now;
    out.moves[back]={id:back,lotId:m.lotId,q:-m.q,why:'undo',ref:m.ref,at:now,up:now};
  }
  if(JSON.stringify(cur.profile)!==JSON.stringify(prev.profile)){const up=Math.max(now,(cur.profile.up||0)+1),{f,...was}=prev.profile;out.profile={...was,up}}
  return out;
}

/* For the workspace: rows of column A from the sheet -> {rev, at, file}, null when empty. Throws on a half-written tab. */
function decode(values){
  const v=(values||[]).map(r=>String(r?.[0]??''));
  if(!v[0])return null;
  const m=JSON.parse(v[0]),data=v.slice(1,1+m.parts).map(s=>s.slice(1)).join('');
  if(data.length!==m.len)throw fail('damaged');
  return{rev:m.rev,at:m.at,file:JSON.parse(data)};
}
const Sync={create,revert,decode};
if(typeof module!=='undefined'&&module.exports)module.exports=Sync;else root.Sync=Sync;
})(typeof self!=='undefined'?self:this);
