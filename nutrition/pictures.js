// Pictures of recipes. They are large, so they live apart from the saved document: in IndexedDB, one small JPEG per recipe.
// Record: {id: recipe id, data: 'data:image/jpeg;base64,…', up} or {id, gone: true, up} for a removed one. The newer `up` wins.
(function(){'use strict';
const NAME='kogsnutrition-pictures',TABLE='p',SIDE=720,LIMIT=90000; // characters of one picture; about 65 KB
const OK=/^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/;
const listeners=new Set();
let all={},db=null; // all: every record, in memory. db stays null when the browser gives no storage
const tell=!window.HOST&&typeof BroadcastChannel==='function'?new BroadcastChannel(NAME):null;
const fail=code=>Object.assign(new Error(code),{code});

// inside Morrow the pictures lie in Morrow's storage: reading, saving and deleting all of them are requests to it
const ask=window.HOST?.ask;
const hosted=ask&&{getAll:()=>ask('pictures'),put:list=>ask('keep',list),clear:()=>ask('forget')};
const open=()=>hosted?Promise.resolve(hosted):new Promise((yes,no)=>{const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>r.result.createObjectStore(TABLE,{keyPath:'id'});r.onsuccess=()=>yes(r.result);r.onerror=()=>no(r.error);r.onblocked=()=>no(fail('blocked'))});
const work=(mode,f)=>{
  if(!hosted)return local(mode,f);
  const list=[];let job=null;
  f({getAll(){job=hosted.getAll()},put(r){list.push(r)},clear(){job=hosted.clear()}});
  return(list.length?hosted.put(list):job||Promise.resolve()).catch(e=>{throw fail(e.code)});
};
const local=(mode,f)=>new Promise((yes,no)=>{const t=db.transaction(TABLE,mode),r=f(t.objectStore(TABLE));t.oncomplete=()=>yes(r?.result);t.onerror=t.onabort=()=>no(fail(t.error?.name==='QuotaExceededError'?'full':'blocked'))});
const emit=remote=>{for(const f of listeners)f(remote)};
async function read(){const out={};for(const r of await work('readonly',s=>s.getAll()))if(valid(r.id,r))out[r.id]=r;all=out}

const valid=(id,r)=>!!id&&!!r&&typeof r==='object'&&Number.isFinite(r.up)&&(r.gone===true||typeof r.data==='string'&&r.data.length<=LIMIT*2&&OK.test(r.data));
const clean=(id,r)=>r.gone?{id,gone:true,up:r.up}:{id,data:r.data,up:r.up};
// the same object when nothing in `more` is newer
function merge(mine,more){
  let out=mine;
  if(more&&typeof more==='object')for(const [id,r] of Object.entries(more))if(id!=='__proto__'&&valid(id,r)&&!(Object.hasOwn(mine,id)&&mine[id].up>=r.up)){if(out===mine)out={...mine};out[id]=clean(id,r)}
  return out;
}
const named=p=>({rev:Object.values(p).map(r=>r.id+':'+r.up).sort().join(' '),pictures:p});
// saved first, shown second: a picture that could not be kept is never shown as kept
async function put(next){
  const list=Object.values(next).filter(r=>all[r.id]!==r);
  if(!list.length)return;
  if(!db)throw fail('blocked');
  await work('readwrite',s=>{for(const r of list)s.put(r)});
  const now={...all};for(const r of list)if(!(now[r.id]?.up>r.up))now[r.id]=r;
  all=now;emit();tell?.postMessage(1);
}

// Makes a small JPEG of a photo. Drawing it anew also leaves out where and when it was taken.
async function shrink(file){
  const url=URL.createObjectURL(file);
  try{
    const img=new Image();img.src=url;
    try{await img.decode()}catch{throw fail('unreadable')}
    if(!img.naturalWidth||!img.naturalHeight)throw fail('unreadable');
    for(let side=SIDE;side>=240;side*=.8){
      const k=Math.min(1,side/Math.max(img.naturalWidth,img.naturalHeight)),c=document.createElement('canvas'),x=c.getContext('2d');
      c.width=Math.max(1,Math.round(img.naturalWidth*k));c.height=Math.max(1,Math.round(img.naturalHeight*k));
      x.fillStyle='#fff';x.fillRect(0,0,c.width,c.height);x.imageSmoothingQuality='high';x.drawImage(img,0,0,c.width,c.height);
      for(const q of [.82,.72,.62,.5]){const d=c.toDataURL('image/jpeg',q);if(OK.test(d)&&d.length<=LIMIT)return d}
    }
    throw fail('unreadable');
  }finally{URL.revokeObjectURL(url)}
}

window.Pictures={
  shrink,
  async start(){try{db=await open();db.onversionchange=()=>{db.close();db=null};await read();emit(true)}catch{db=null}},
  on(f){listeners.add(f)},
  get(id){return all[id]?.data||null},
  count(){return Object.values(all).filter(r=>r.data).length},
  // data null removes the picture. Resolves to a function that puts the earlier one back.
  async set(id,data){
    const was=Pictures.get(id);if(!data&&!was)return async()=>{};
    const up=Math.max(Date.now(),(all[id]?.up||0)+1);
    await put({...all,[id]:data?{id,data,up}:{id,gone:true,up}});
    return()=>Pictures.set(id,was);
  },
  // pictures of recipes that were deleted; done at the next start, so that Undo still finds them
  async tidy(state){const up=Date.now(),next={...all};let n=0;
    for(const r of Object.values(all))if(r.data&&!state.recipes[r.id]&&state.tomb[r.id]){next[r.id]={id:r.id,gone:true,up:Math.max(up,r.up+1)};n++}
    if(n)await put(next).catch(()=>{})},
  // what sync.js reads and writes. rev names the content, so it means the same after a reload
  state:()=>named(all),
  join:(s,more)=>{const p=merge(s.pictures,more);return p===s.pictures?s:named(p)},
  // from another device or a backup: shown at once; the promise fails when this browser could not keep them
  take(more,remote){
    const before=all,next=merge(all,more);if(next===before)return Promise.resolve();
    const list=Object.values(next).filter(r=>before[r.id]!==r);all=next;emit(remote);
    return db?work('readwrite',s=>{for(const r of list)s.put(r)}).then(()=>{tell?.postMessage(1)}):Promise.reject(fail('blocked'));
  },
  news:more=>{const next=merge(all,more);return Object.values(next).filter(r=>all[r.id]!==r&&(r.data||all[r.id]?.data)).length},
  async wipe(){all={};if(db)await work('readwrite',s=>{s.clear()}).catch(()=>{});emit();tell?.postMessage(1)},
};
if(tell)tell.onmessage=()=>{if(db)read().then(()=>emit(true),()=>{})};
})();
