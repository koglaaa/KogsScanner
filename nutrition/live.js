// Live sync: every device keeps an open line to one private Firebase Realtime Database of the user and sends single records,
// never the whole document. No library: the database speaks plain HTTP, and a stream of events tells what is new.
//   u/<user>/r/<record key> = {s: time of the server, j: the record as text}
// Merging is core.js alone, so the order in which things arrive does not matter. A record that was changed here is noted in
// the outbox before it is saved and leaves it only when the server has it: a closed app or a dead connection loses nothing.
(function(root){'use strict';
const KN=typeof module!=='undefined'&&module.exports?require('./core.js'):root.KN;
const fail=(code,text)=>Object.assign(new Error(text||code),{code});
const FIRST=['shop','buys','lots','moves','diary','water','tomb','plan'],SOON=250,CHUNK=300,FRESH=300000,OVERLAP=10000,SILENT=75000,CALM=3000;
// characters that a key of the database may not have
const enc=k=>encodeURIComponent(k).replace(/\./g,'%2E');
const dec=k=>decodeURIComponent(k);
const API={auth:'https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword',token:'https://securetoken.googleapis.com/v1/token'};
const HOSTS=/^https:\/\/[a-z0-9-]+(\.[a-z0-9-]+)*\.(firebaseio\.com|firebasedatabase\.app)$/;

// What the Firebase console shows for a web app, pasted as it is; only the two values that are needed are taken.
function readConfig(text){
  const get=n=>(new RegExp(`["']?${n}["']?\\s*[:=]\\s*["']([^"']+)["']`).exec(String(text))||[])[1]?.trim();
  const key=get('apiKey'),url=get('databaseURL')?.replace(/\/+$/,'');
  if(!key||!/^[\w-]{20,60}$/.test(key))throw fail('config','No apiKey was found in this text.');
  if(!url||!HOSTS.test(url))throw fail('config','No databaseURL was found. Create the Realtime Database first, then copy the configuration again.');
  return{apiKey:key,url};
}
// only plain letters travel, so a line that arrives in pieces cannot tear an umlaut apart
const ascii=t=>t.replace(/[\u0080-\uffff]/g,c=>'\\u'+c.charCodeAt(0).toString(16).padStart(4,'0'));
const json=t=>{try{return JSON.parse(t)}catch{return null}};
async function signIn(net,cfg,email,password){
  const r=await net.send((cfg.api?.auth||API.auth)+'?key='+encodeURIComponent(cfg.apiKey),{method:'POST',type:'application/json',body:JSON.stringify({email,password,returnSecureToken:true})}).catch(e=>{throw Object.assign(fail(['app','allow','denied'].includes(e?.code)?e.code:'offline'),{say:e?.say||''})});
  const a=json(r.text);
  if(r.status!==200||!a?.refreshToken){const m=a?.error?.message||'';throw fail(/PASSWORD|EMAIL|CREDENTIAL|USER/.test(m)?'login':/KEY/.test(m)?'config':'error',m)}
  return{...cfg,uid:a.localId,email,refresh:a.refreshToken};
}

/* create({cfg, net, read, take, now, outbox, cursor, onStatus, onCfg})
   read() → state as saved; take(state) saves what was merged; outbox {load() → [keys], save([keys])}; cursor {load(), save(ms)} */
function create(o){
  const {cfg,net}=o,now=o.now||Date.now;
  const out=new Set(o.outbox.load()),seen=new Map(); // seen: record key → text the server has, as far as heard in this session
  let on=false,token=null,line=null,lineNo=0,sending=null,timer=0,retry=0,wait=1000,limit=CHUNK,calm=0,watch=0,heard=0,ready=false,cursor=o.cursor.load()||0,last={state:'off'};
  const bad=new Set();let good=false; // bad: records the database refuses; they wait here, and nothing waits for them
  const tell=x=>{const next={...last,...x,pending:out.size};if(KN.plain(next)===KN.plain(last))return;last=next;o.onStatus?.(last)};
  const keep=()=>o.outbox.save([...out]);
  const base=()=>`${cfg.url}/u/${encodeURIComponent(cfg.uid)}/r.json`;

  async function auth(){
    if(token&&token.until>now())return token.id;
    let r;try{r=await net.send((cfg.api?.token||API.token)+'?key='+encodeURIComponent(cfg.apiKey),{method:'POST',type:'application/x-www-form-urlencoded',body:'grant_type=refresh_token&refresh_token='+encodeURIComponent(cfg.refresh)})}catch{throw fail('offline')}
    const a=json(r.text);
    if(r.status===400||r.status===401||r.status===403)throw fail('login');
    if(r.status!==200||!a?.id_token)throw fail('offline');
    token={id:a.id_token,until:now()+Math.max(60,(+a.expires_in||3600)-FRESH/1000)*1000};
    if(a.refresh_token&&a.refresh_token!==cfg.refresh){cfg.refresh=a.refresh_token;o.onCfg?.(cfg)}
    return token.id;
  }

  // ---- in ----
  function receive(children){
    const got=[];let top=cursor;
    for(const [k,v] of Object.entries(children||{})){
      if(!v||typeof v.j!=='string')continue;
      let key,r;try{key=dec(k);r=JSON.parse(v.j)}catch{continue}
      if(v.s>top)top=v.s;
      seen.set(key,KN.recordText(key,r));got.push([key,r]);
    }
    if(got.length){
      const mine=o.read(),next=KN.joinRecords(mine,got);
      if(next!==mine)o.take(next);
      const had=out.size;
      // one test for both: what the server has is sent again only when we know more, and is done when we know the same
      for(const [key] of got)same(next,key)?out.delete(key):known(next,key)&&out.add(key);
      if(next!==mine)for(const key of KN.changedKeys(mine,next))if(!same(next,key))out.add(key);
      if(out.size||had!==out.size)keep();
    }
    // a stock and its changes may come in several pieces: it is put right once nothing more arrives
    if(got.some(([k])=>/^(moves|lots|diary|tomb|buys)\|/.test(k))){clearTimeout(calm);calm=setTimeout(mend,CALM)}
    // kept only after everything was taken in; the overlap is for writes that the server finished out of order
    if(top>cursor){cursor=top;o.cursor.save(cursor)}
  }
  function mend(){
    if(!on)return;const mine=o.read(),next=KN.repair(mine);if(next===mine)return;
    o.take(next);changed(KN.changedKeys(mine,next));
  }
  const known=(s,key)=>KN.record(s,key)!=null;
  const same=(s,key)=>seen.has(key)&&seen.get(key)===KN.recordText(key,KN.record(s,key));

  // ---- out ----
  const due=()=>[...out].filter(k=>!bad.has(k));
  const urgent=()=>due().some(k=>FIRST.includes(k.slice(0,k.indexOf('|'))));
  function changed(keys){ // before the document is saved
    let n=0;for(const k of keys)bad.delete(k);for(const k of keys)if(!out.has(k)){out.add(k);n++}
    if(n)keep();
    if(on)queue();
    tell({});
  }
  function queue(){if(sending)return;clearTimeout(timer);timer=setTimeout(send,urgent()?0:SOON)}
  function send(){
    clearTimeout(timer);
    if(!on||!ready||sending||!due().length)return sending;
    return sending=(async()=>{
      tell({state:'busy'});
      try{
        while(on&&due().length){
          const s=o.read(),order=k=>{const i=FIRST.indexOf(k.slice(0,k.indexOf('|')));return i<0?99:i};
          const keys=due(),now1=keys.length>limit?keys.sort((a,b)=>order(a)-order(b)).slice(0,limit):keys;
          const body={},texts=new Map();
          for(const k of now1){const r=KN.record(s,k);if(r==null){out.delete(k);continue}texts.set(k,KN.recordText(k,r));body[enc(k)]={s:{'.sv':'timestamp'},j:ascii(JSON.stringify(r))}}
          if(!texts.size){keep();continue}
          const t=now(),r=await net.send(`${base()}?auth=${encodeURIComponent(await auth())}&print=silent`,{method:'PATCH',type:'application/json',body:JSON.stringify(body)}).catch(e=>{throw e.code?e:fail('offline')});
          if(r.status>=400){
            const no=/permission/i.test(r.text)||r.status===403;if(r.status===401&&!no)token=null;
            if(!no&&r.status!==400&&r.status!==413)throw fail('offline');
            // one record can spoil a whole delivery: smaller ones find it. Nothing gets through: then it is the rules
            if(texts.size>1){limit=Math.max(1,texts.size>>1);continue}
            const [k]=texts.keys();bad.add(k);
            if(!good&&(bad.size>2||!due().length)){bad.clear();limit=CHUNK;token=null;throw fail(no?'rules':'refused')}
            continue;
          }
          good=true;limit=Math.min(CHUNK,limit*2);
          const after=o.read();
          for(const [k,x] of texts){seen.set(k,x);if(KN.recordText(k,KN.record(after,k))===x)out.delete(k)}
          keep();last.ms=now()-t;
        }
        wait=1000;if(bad.size)console.warn('refused by the database:',[...bad].map(k=>k.slice(0,k.indexOf('|'))));
        tell(bad.size?{state:'error',at:now(),code:'refused'}:{state:'ok',at:now(),code:null});
      }catch(e){broken(e)}
      finally{sending=null}
      if(on&&ready&&due().length&&last.state==='ok')queue();
    })();
  }

  // ---- the open line ----
  async function open(){
    clearTimeout(retry);line?.close();line=null;ready=good=false;const no=++lineNo;
    if(!on)return;
    tell({state:'busy'});
    try{
      const id=await auth();if(no!==lineNo)return;
      const from=Math.max(0,cursor-OVERLAP);heard=now();
      line=net.stream(`${base()}?auth=${encodeURIComponent(id)}&orderBy=${encodeURIComponent('"s"')}&startAt=${from}`,{
        event(type,text){
          if(no!==lineNo)return;heard=now();
          if(type==='keep-alive')return;
          if(type==='cancel')return broken(fail('rules'));
          if(type==='auth_revoked'){token=null;return open()}
          const m=json(text);if(!m||(type!=='put'&&type!=='patch'))return;
          const path=m.path||'/',name=path.slice(1);
          try{
            if(path==='/')receive(m.data);
            else if(!name.includes('/'))receive({[name]:m.data});
          }catch(e){console.error(e);return broken(fail(e.code==='full'?'full':'error'))}
          if(!ready){ // the first event is everything since last time: now it is known what is new here
            ready=true;wait=1000;if(!cfg.sent){everything();cfg.sent=true;o.onCfg?.(cfg)}tell({state:'ok',at:now(),code:null});
          }else tell(bad.size?{}:{state:out.size?'busy':'ok',at:now()});
          if(out.size)send();
        },
        end(code){if(no===lineNo)broken(fail(code||'offline'))}});
      // the token of the line runs out: a new line in time, without a gap
      clearInterval(watch);watch=setInterval(()=>{if(no!==lineNo)return clearInterval(watch);if(now()-heard>SILENT||(token&&token.until<now()))open()},15000);
    }catch(e){if(no===lineNo)broken(e)}
  }
  // the first time on this device: everything the server does not have yet
  function everything(){const s=o.read();for(const k of KN.recordKeys(s))if(!same(s,k))out.add(k);keep()}
  function broken(e){
    if(!on)return;
    line?.close();line=null;lineNo++;ready=false;clearTimeout(retry);
    tell({state:'error',code:e.code||'error'});
    if(e.code==='login')return; // only the person can help
    retry=setTimeout(open,wait+Math.random()*300);wait=Math.min(wait*2,60000);
  }
  return{
    start(){if(on)return;on=true;open()},
    stop(){on=false;lineNo++;line?.close();line=null;clearTimeout(retry);clearTimeout(timer);clearTimeout(calm);clearInterval(watch)},
    // the app is in front again or the network is back: the phone may have cut the line without a word
    wake(){if(!on)return;if(!line||!ready||now()-heard>35000){wait=1000;open()}else send()},
    changed,everything,
    get status(){return{...last,pending:out.size,ready}},
  };
}

// ---- the network of a browser ----
const browser={
  async send(url,{method,type,body}){
    const stop=new AbortController(),t=setTimeout(()=>stop.abort(),20000);
    try{const r=await fetch(url,{method,headers:type?{'Content-Type':type}:{},body,credentials:'omit',signal:stop.signal});return{status:r.status,text:await r.text()}}
    finally{clearTimeout(t)}
  },
  stream(url,on){
    const s=new EventSource(url);
    for(const t of ['put','patch','keep-alive','cancel','auth_revoked'])s.addEventListener(t,e=>on.event(t,e.data));
    s.onerror=()=>{s.close();on.end('offline')}; // not its own retry: the address holds the old time and the old token
    return{close:()=>s.close()};
  }};
// Events out of raw text, for a line that does not come from EventSource (curl, in Morrow on the computer).
function reader(event){
  let rest='';
  return chunk=>{rest+=chunk;let i;while((i=rest.search(/\r?\n\r?\n/))>=0){
    const block=rest.slice(0,i);rest=rest.slice(i).replace(/^(\r?\n){2}/,'');
    const f={};for(const l of block.split(/\r?\n/)){const c=l.indexOf(':');if(c>0)f[l.slice(0,c)]=(f[l.slice(0,c)]!==undefined?f[l.slice(0,c)]+'\n':'')+l.slice(c+1).replace(/^ /,'')}
    if(f.event)event(f.event,f.data)}};
}
const Live={create,signIn,readConfig,reader,browser,enc,dec};
if(typeof module!=='undefined'&&module.exports)module.exports=Live;else root.Live=Live;
})(typeof self!=='undefined'?self:this);
