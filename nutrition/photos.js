// Photographs: covers of recipes, pictures of meals, products and receipts.
// What a picture is and where it lies is a small record in the shared data (table `media`, see core.js). The picture itself is
// here on the device, and a copy goes to the user's own Google Drive by itself. Nothing waits for that copy.
//   full   the whole picture, turned the right way, at most 1600 px, without place, time or camera
//   card   what lists and pages show, 4:3 and 640 px wide, made from `full` and the chosen crop; never sent anywhere
// `v` names the content of `full`, so a replaced picture can never be mistaken for the one before.
(function(){'use strict';
const HOST=window.HOST,ask=HOST?.ask;
const NAME='kogsnutrition-photos',LONG=1600,CARD=[640,480],DETAIL=[1200,900],MAX=7e6;
const OK=/^data:(image\/(?:jpeg|webp)|application\/pdf);base64,[A-Za-z0-9+/]+=*$/;
const listeners=new Set(),cards=new Map(),old=new Map(); // cards: card key → data URL. old: recipe id → picture of an earlier version
let db=null,pumping=false,again=false,timer=0,wait=4000,state={code:null,waiting:0};
const fail=(code,text)=>Object.assign(new Error(text||code),{code});
const emit=remote=>{for(const f of listeners)f(remote)};

// ---- where they are kept: IndexedDB, or Morrow's when the app runs inside it ----
const open=()=>new Promise((yes,no)=>{const r=indexedDB.open(NAME,1);r.onupgradeneeded=()=>{for(const s of ['card','full','todo'])r.result.createObjectStore(s,{keyPath:'id'})};r.onsuccess=()=>yes(r.result);r.onerror=()=>no(fail('blocked'));r.onblocked=()=>no(fail('blocked'))});
const work=(table,mode,f)=>new Promise((yes,no)=>{if(!db)return no(fail('blocked'));const t=db.transaction(table,mode),r=f(t.objectStore(table));t.oncomplete=()=>yes(r?.result);t.onerror=t.onabort=()=>no(fail(t.error?.name==='QuotaExceededError'?'full':'blocked'))});
// the example keeps its pictures in memory, like everything else of it
const shelf=new Map(),memory={all:async t=>[...shelf].filter(([k])=>k.startsWith(t+'|')).map(([,r])=>r),get:async(t,id)=>shelf.get(t+'|'+id),put:async(t,r)=>{shelf.set(t+'|'+r.id,r)},del:async(t,id)=>{shelf.delete(t+'|'+id)},wipe:async()=>shelf.clear()};
let disk=ask?{all:t=>ask('photo',{do:'all',t}),get:(t,id)=>ask('photo',{do:'get',t,id}),put:(t,r)=>ask('photo',{do:'put',t,r}),del:(t,id)=>ask('photo',{do:'del',t,id}),wipe:()=>ask('photo',{do:'wipe'})}
  :{all:t=>work(t,'readonly',s=>s.getAll()),get:(t,id)=>work(t,'readonly',s=>s.get(id)),put:(t,r)=>work(t,'readwrite',s=>s.put(r)),del:(t,id)=>work(t,'readwrite',s=>s.delete(id)),
    wipe:async()=>{for(const t of ['card','full','todo'])await work(t,'readwrite',s=>s.clear())}};
// a full device: whole pictures that are safe in Drive make room first
async function store(t,r){
  try{await disk.put(t,r)}catch(e){
    if(e.code!=='full')throw e;
    const safe=new Set(rows().filter(m=>m.file).map(m=>m.v));let n=0;
    for(const x of await disk.all('full'))if(safe.has(x.id)){await disk.del('full',x.id);n++}
    if(!n)throw e;await disk.put(t,r);
  }
}
async function pictures(){ // covers of the version before this one, and those of the example inside Morrow
  if(ask)return ask('pictures');
  return new Promise(yes=>{const r=indexedDB.open('kogsnutrition-pictures',1);r.onupgradeneeded=()=>r.result.createObjectStore('p',{keyPath:'id'});r.onerror=()=>yes([]);
    r.onsuccess=()=>{const q=r.result.transaction('p').objectStore('p').getAll();q.onsuccess=()=>{yes(q.result);r.result.close()};q.onerror=()=>yes([])}});
}

// ---- making the picture ----
const name53=t=>{let a=0xdeadbeef,b=0x41c6ce57;for(let i=0;i<t.length;i++){const c=t.charCodeAt(i);a=Math.imul(a^c,2654435761);b=Math.imul(b^c,1597334677)}
  a=Math.imul(a^a>>>16,2246822507)^Math.imul(b^b>>>13,3266489909);b=Math.imul(b^b>>>16,2246822507)^Math.imul(a^a>>>13,3266489909);return(4294967296*(2097151&b)+(a>>>0)).toString(36)};
const toData=blob=>new Promise((yes,no)=>{const r=new FileReader();r.onload=()=>yes(r.result);r.onerror=()=>no(fail('unreadable'));r.readAsDataURL(blob)});
async function image(src){const i=new Image();i.src=src;try{await i.decode()}catch{throw fail('unreadable')}if(!i.naturalWidth||!i.naturalHeight)throw fail('unreadable');return i}
let webp=null;
function encode(c,q){ // Safari reads WebP but does not write it; it answers with a PNG then
  if(webp!==false){const d=c.toDataURL('image/webp',q);webp=d.startsWith('data:image/webp');if(webp)return d}
  return c.toDataURL('image/jpeg',q);
}
function draw(img,w,h,from){
  const c=document.createElement('canvas'),x=c.getContext('2d');c.width=w;c.height=h;x.fillStyle='#fff';x.fillRect(0,0,w,h);x.imageSmoothingQuality='high';x.drawImage(img,...from,0,0,w,h);return c;
}
// crop: [x, y, zoom]; x and y say where the middle of the part lies (0 to 1), zoom 1 is the largest part that fits
function part(img,[w,h],crop){
  const [cx,cy,z]=crop||[.5,.5,1],W=img.naturalWidth,H=img.naturalHeight,k=Math.min(W/w,H/h)/z,pw=w*k,ph=h*k;
  const x=Math.min(W-pw,Math.max(0,cx*W-pw/2)),y=Math.min(H-ph,Math.max(0,cy*H-ph/2));return[x,y,pw,ph];
}
function cut(img,size,crop,q){const from=part(img,size,crop),k=Math.min(1,from[2]/size[0]);return encode(draw(img,Math.max(1,Math.round(size[0]*k)),Math.max(1,Math.round(size[1]*k)),from),q)}
const HEIC=/heic|heif/i;
async function whole(file){ // a file or a data URL → the whole picture, small and without anything about where it was taken
  if(typeof file!=='string'){
    if(file.type==='application/pdf'){if(file.size>MAX)throw fail('big');const d=await toData(file);return{full:d,type:'application/pdf',w:null,h:null}}
    if(file.type&&!file.type.startsWith('image/'))throw fail('unreadable');
  }
  const url=typeof file==='string'?file:URL.createObjectURL(file);
  try{
    let img;try{img=await image(url)}catch(e){throw HEIC.test(file.type||'')||HEIC.test(file.name||'')?fail('heic'):e}
    const k=Math.min(1,LONG/Math.max(img.naturalWidth,img.naturalHeight)),w=Math.max(1,Math.round(img.naturalWidth*k)),h=Math.max(1,Math.round(img.naturalHeight*k));
    const full=encode(draw(img,w,h,[0,0,img.naturalWidth,img.naturalHeight]),.82);
    if(!OK.test(full))throw fail('unreadable');
    return{full,type:full.slice(5,full.indexOf(';')),w,h};
  }finally{if(typeof file!=='string')URL.revokeObjectURL(url)}
}
const WHY={heic:'This browser cannot open HEIC photos. On the iPhone it works directly; here, save the photo as JPEG first.',unreadable:'This file could not be read as a picture. Nothing was changed.',big:'This PDF is larger than 7 MB.',full:'The storage of this device is full, so the photo could not be kept.',blocked:'This browser does not allow keeping photos.'};

// ---- the records ----
const rows=()=>Object.values(Store.state.media||{});
const row=id=>Store.state.media?.[id]||null;
const cardKey=m=>m.v+(m.crop?'|'+m.crop.join(','):'');
const EXT={'image/webp':'webp','image/jpeg':'jpg','application/pdf':'pdf'};
const fileName=(m,title)=>`${(title||m.kind).replace(/[\\/:*?"<>|\n]+/g,' ').trim().slice(0,80)} — ${m.d} — ${m.v.slice(0,4)}.${EXT[m.type]||'jpg'}`;

/* add({kind, ref, file, title, d, meal, slot, crop, id}) → id. The picture shows at once; keeping, naming and sending it happen by themselves.
   What was picked is first noted as it is, so that a closed app does not lose it. */
async function add(o){
  const id=['cover','product'].includes(o.kind)?`${o.kind}:${o.ref}`:o.id||App.uid(),{file,...rest}=o,todo={...rest,id};
  if(!ask&&file instanceof Blob)await disk.put('todo',{id,...todo,name:file.name||'',type:file.type,bytes:await file.arrayBuffer()}).catch(()=>{});
  try{return await finish({...todo,file})}finally{if(!ask)disk.del('todo',id).catch(()=>{})}
}
async function finish(o){
  const p=await whole(o.file),v=name53(p.full),m={id:o.id,kind:o.kind,ref:o.ref||null,v,type:p.type,w:p.w,h:p.h,d:o.d||App.today(),...(o.crop&&{crop:o.crop}),...(o.meal&&{meal:o.meal}),...(o.slot&&{slot:o.slot})};
  await store('full',{id:v,data:p.full});
  if(p.type!=='application/pdf')await makeCard(m,p.full);
  Store.commit([{id:App.uid(),t:'media.set',media:{...m,name:fileName(m,o.title)}}]);
  legacy(m);emit();pump();return o.id;
}
async function makeCard(m,full){const k=cardKey(m);if(cards.has(k))return;const d=cut(await image(full),CARD,m.crop,.8);cards.set(k,d);await store('card',{id:k,data:d}).catch(()=>{})}
// Meal planning of Morrow looks for a picture under the id of the recipe
const legacy=m=>{if(ask&&m.kind==='cover')ask('keep',[{id:m.ref,data:cards.get(cardKey(m)),up:Date.now()}]).catch(()=>{})};
async function crop(id,c){
  const m=row(id);if(!m)return;const next={...m,crop:c},f=await full(id);if(!f)throw fail('offline');
  await makeCard(next,f);Store.commit([{id:App.uid(),t:'media.set',media:next}]);legacy(next);emit();
}
function remove(id){if(!row(id))return;Store.commit([{id:App.uid(),t:'media.del',mediaId:id}]);if(ask&&id.startsWith('cover:'))ask('keep',[{id:id.slice(6),gone:true,up:Date.now()}]).catch(()=>{});emit()}
const card=id=>{const m=row(id);return m?cards.get(cardKey(m))||null:null};
async function full(id){
  const m=row(id);if(!m)return null;
  const have=await disk.get('full',m.v).catch(()=>null);if(have)return have.data;
  return m.file?fetchOne(m):null;
}
// the size a page of a recipe shows
async function detail(id){const m=row(id),f=m&&await full(id);return f&&m.type!=='application/pdf'?cut(await image(f),DETAIL,m.crop,.85):f}
const cover=id=>{const m=row('cover:'+id);return m?cards.get(cardKey(m))||null:Store.state.tomb['cover:'+id]?null:old.get(id)||null};
const list=(kind,test=()=>true)=>rows().filter(m=>m.kind===kind&&test(m)).sort((a,b)=>b.at-a.at);

// ---- Google Drive, through the script of the user's own sheet: it may touch only files that it made itself ----
async function drive(body){
  const c=Syncing.drive();if(!c)throw fail('off');
  let r;try{r=await Syncing.net.send(c.url,{method:'POST',type:'text/plain;charset=utf-8',body:JSON.stringify({key:c.key,app:'nutrition',...body})})}catch(e){throw fail(['app','allow','denied'].includes(e.code)?e.code:'offline')}
  let a;try{a=JSON.parse(r.text)}catch{throw fail('offline')}
  if(!a.ok)throw fail(a.code==='op'?'script':a.code||'error',a.message);
  return a;
}
const FOLDER={cover:['Table','Recipes'],product:['Table','Products'],meal:['Table','Meal History']};
const folder=m=>m.kind==='receipt'?['Table','Receipts',m.d.slice(0,4)]:FOLDER[m.kind];
async function send(m){
  const f=await disk.get('full',m.v).catch(()=>null);if(!f)return false;
  const a=await drive({op:'file.put',id:m.id+':'+m.v,path:folder(m),name:m.name,type:m.type,b64:f.data.slice(f.data.indexOf(',')+1)});
  Store.quiet({id:App.uid(),t:'media.sent',mediaId:m.id,v:m.v,file:a.file});return true;
}
async function fetchOne(m){
  const a=await drive({op:'file.get',file:m.file}),d=`data:${m.type};base64,${a.b64}`;
  if(!OK.test(d))throw fail('damaged');
  await store('full',{id:m.v,data:d}).catch(()=>{});
  if(m.type!=='application/pdf'){await makeCard(m,d);legacy(m)}
  return d;
}
// The data itself says what is left to do: a picture without a file goes out, a file without a picture comes in. So nothing is
// forgotten when the app is closed, and nothing goes twice. Dishes that are planned come first.
const ALL=['offline','app','script','key','allow','denied','busy','off'];
async function pump(){
  if(pumping){again=true;return}
  if(typeof Syncing==='undefined'||!Syncing.drive()){state={code:'off',waiting:rows().filter(m=>!m.file).length};return}
  pumping=true;clearTimeout(timer);let code=null,odd=null;
  // trouble with one picture does not hold up the others; without a connection there is no use in going on
  const each=async f=>{try{return await f()}catch(e){if(ALL.includes(e.code)||!e.code)throw e;if(e.code!=='gone')odd=e;return false}};
  try{
    do{again=false;
      const soon=new Set(KN.plan(Store.state).filter(x=>x.d>=App.today()).map(x=>x.recipeId)),todo=rows().filter(m=>!m.file);
      for(const m of todo){state.waiting=todo.length;if(await each(()=>send(m)))wait=4000}
      const missing=rows().filter(m=>m.file&&m.type!=='application/pdf'&&!cards.has(cardKey(m))).sort((a,b)=>soon.has(b.ref)-soon.has(a.ref));
      for(const m of missing){
        const f=await disk.get('full',m.v).catch(()=>null);
        if(await each(async()=>{if(f)await makeCard(m,f.data);else await fetchOne(m).catch(e=>{
          // deleted in Drive: whichever device still has the picture sends it again
          if(e.code==='gone')Store.quiet({id:App.uid(),t:'media.sent',mediaId:m.id,v:m.v,file:null});throw e});return true}))emit(true);
      }
    }while(again);
  if(odd)throw odd;
  }catch(e){code=e.code||'error';if(!['app','script','key'].includes(code)){timer=setTimeout(pump,wait);wait=Math.min(wait*2,600000)}}
  pumping=false;state={code,waiting:rows().filter(m=>!m.file&&cards.has(cardKey(m))).length};emit(true);
}
async function start(){
  const example=Store.isExample||HOST?.example;if(Store.isExample)disk=memory;
  else if(!ask)try{db=await open();db.onversionchange=()=>{db.close();db=null}}catch{db=null}
  try{for(const r of await disk.all('card'))cards.set(r.id,r.data)}catch{}
  if(!Store.isExample)try{for(const r of await pictures())if(r.data)old.set(r.id,r.data)}catch{}
  emit(true);
  if(!ask&&!Store.isExample)for(const t of await disk.all('todo').catch(()=>[]))await finish({...t,file:new File([t.bytes],t.name,{type:t.type})}).catch(()=>{}).then(()=>disk.del('todo',t.id)).catch(()=>{});
  // covers of the version before this one become records of their own; the example inside Morrow keeps nothing
  if(!example)for(const [id,data] of old)if(Store.state.recipes[id]&&!row('cover:'+id)&&!Store.state.tomb['cover:'+id])await add({kind:'cover',ref:id,file:data,title:Store.state.recipes[id].name}).catch(()=>{});
  // the data may have learned of a new picture
  let seen=Store.state.media;Store.on(()=>{if(Store.state.media!==seen){seen=Store.state.media;for(const m of rows())if(!m.file||m.type!=='application/pdf'&&!cards.has(cardKey(m))){pump();return}}});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)pump()});addEventListener('online',pump);
}
window.Photos={start,add,crop,remove,card,full,detail,cover,list,row,pump,part,why:e=>WHY[e?.code]||'That did not work. Your photo was not changed.',get state(){return state},on:f=>listeners.add(f)};

// ---- what the pages of recipes and the backup have always used ----
const title=id=>Store.state.recipes[id]?.name||'Recipe';
window.Pictures={
  get:cover,on:f=>listeners.add(f),start,tidy:async()=>{},count:()=>rows().filter(m=>m.kind==='cover'&&cards.has(cardKey(m))).length,
  shrink:async f=>(await whole(f)).full,
  async set(id,data){
    const was=row('cover:'+id),f=was&&await full('cover:'+id).catch(()=>null);
    if(data)await add({kind:'cover',ref:id,file:data,title:title(id)});else remove('cover:'+id);
    return()=>f?Pictures.set(id,f):data?Pictures.set(id,null):undefined;
  },
  // for the backup file: the cover of each recipe
  state:()=>({pictures:Object.fromEntries(rows().filter(m=>m.kind==='cover'&&cards.has(cardKey(m))).map(m=>[m.ref,{id:m.ref,data:cards.get(cardKey(m)),up:m.up}]))}),
  news:more=>Object.values(more||{}).filter(r=>r?.data&&OK.test(r.data)&&!cover(r.id)).length,
  async take(more){for(const r of Object.values(more||{}))if(r?.data&&OK.test(r.data)&&!cover(r.id)&&Store.state.recipes[r.id])await add({kind:'cover',ref:r.id,file:r.data,title:title(r.id)})},
  async wipe(){cards.clear();old.clear();await disk.wipe().catch(()=>{});if(!ask)try{indexedDB.deleteDatabase('kogsnutrition-pictures')}catch{}emit()},
};
})();
