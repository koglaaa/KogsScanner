// Sync. Two ways that may run side by side, because merging does not care about the order or about hearing things twice:
//   live    the person's own Firebase Realtime Database: a change is on the other device in about a second (live.js)
//   sheet   the person's own Google Sheet: the whole document, every now and then. Slower; with live sync it is the backup
// This file keeps the settings of both on this device, decides when a round runs, and says in one word how things stand.
(function(){'use strict';
const {h,icon,toast,sheet}=App;
const {btn,txt,panel,field,input,row}=P;
const LIVE='kogsnutrition-live',OUT='kogsnutrition-outbox',CURSOR='kogsnutrition-cursor'; // settings of live sync, keys still to be sent, and the time up to which everything was heard
const KEY='kogsnutrition-sync'; // address, key, last rev and time; never part of the data, the backup or the code
const DRIVE='kogsnutrition-drive'; // inside Morrow: address and key of the script that takes photos
const HOST=window.HOST;
// inside Morrow there is nothing to enter: Morrow knows the sheet and answers in place of the web app of the sheet
const mine=c=>({...c,url:'morrow',key:'morrow'});
const talk=HOST?async(url,o)=>{const r=await HOST.ask('sheet',o.body);return{json:async()=>JSON.parse(r)}}:(...a)=>fetch(...a);
let cfg=null,client=null,status=null,timer=0,asked=0,wired=false;
let live=null,liveCfg=null,taking=false;

const load=()=>{if(HOST&&!HOST.sync)return null;try{if(HOST)return mine(JSON.parse(localStorage.getItem(KEY))||{rev:0,at:null});const c=JSON.parse(localStorage.getItem(KEY));return c&&cleanUrl(c.url)&&c.key?c:null}catch{return null}};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg));return true}catch{return false}};
function cleanUrl(t){try{const u=new URL(String(t).trim());return u.origin==='https://script.google.com'&&/^\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}

function connect(){
  cfg=load();client=status=null;if(!cfg)return;
  const mine=cfg,alive=()=>{if(cfg!==mine)throw Object.assign(new Error('off'),{code:'off'})};
  client=Sync.create({url:mine.url,key:mine.key,app:'nutrition',fetch:talk,read:()=>Store.fresh(),write:s=>{alive();Store.merge(s)},
    pack:s=>KN.exportData(s,Date.now()),merge:(s,f)=>KN.mergeData(s,f).state,load:()=>mine.rev,save:rev=>{alive();mine.rev=rev;save()},
    onStatus:s=>{if(cfg!==mine)return;if(s.state==='ok'){mine.at=s.at;save()}const was=late();status=s;show();if(HOST)App.notice();if(was!==late())App.refresh(null,true)}});
  oldPictures(mine);
}
// Until 3.6 the covers of recipes travelled through a tab of the sheet. They are taken from there once; photos have their own way now.
async function oldPictures(mine){
  if(mine.picsTaken)return;
  try{
    const r=await (await talk(mine.url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({key:mine.key,app:'recipe-pictures',op:'get'}),credentials:'omit'})).json();
    if(!r.ok&&r.code!=='notab')return;
    if(r.data)await Pictures.take(JSON.parse(r.data).state?.pictures);
    if(cfg===mine){mine.picsTaken=true;save()}
  }catch{} // tried again the next time the app opens
}
const run=async()=>{if(!client)return;asked=Date.now();await client.sync()};

// ---- live ----
const text=k=>{try{return localStorage.getItem(k)}catch{return null}},put=(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,v)}catch{}};
const parsed=k=>{try{return JSON.parse(text(k))}catch{return null}};
const keysOf=p=>{try{return Object.keys(localStorage).filter(k=>k.startsWith(p))}catch{return[]}};
// Every open window keeps an outbox of its own; what a closed one left behind is taken over.
const own=`${OUT}-${App.uid()}`;
const outbox={load:()=>{const all=keysOf(OUT),list=[...new Set(all.flatMap(k=>parsed(k)||[]))];put(own,JSON.stringify(list));for(const k of all)if(k!==own)put(k,null);return list},save:l=>put(own,l.length?JSON.stringify(l):null)};
// the network: a browser reaches the database itself; inside Morrow the computer does it, and only the installed app can
let lines=0;const open=new Map();
const net=!HOST?Live.browser:{
  send:(url,o)=>HOST.ask('net',{url,...o}),
  stream(url,on){const id=++lines,read=Live.reader(on.event);open.set(id,{read,end:on.end});
    HOST.ask('netOpen',{id,url}).catch(e=>{if(open.delete(id))on.end(e.code||'offline')});
    return{close(){if(open.delete(id))HOST.ask('netClose',{id}).catch(()=>{})}}}};
HOST?.on('net',m=>{const l=open.get(m.line);if(!l)return;if(m.text)l.read(m.text);if(m.end){open.delete(m.line);l.end(m.code)}});
function goLive(){
  live?.stop();live=null;liveCfg=parsed(LIVE);if(!liveCfg||HOST?.example)return;
  const mine=liveCfg;
  live=Live.create({cfg:mine,net,read:()=>Store.fresh(),take:s=>{taking=true;try{Store.merge(s)}finally{taking=false}},outbox,
    cursor:{load:()=>+text(CURSOR)||0,save:n=>put(CURSOR,n)},onCfg:c=>{if(liveCfg===mine)put(LIVE,JSON.stringify(c))},
    onStatus:s=>{if(liveCfg!==mine)return;if(s.state==='ok'&&s.at-(mine.at||0)>60000){mine.at=s.at;put(LIVE,JSON.stringify(mine))}const was=late();show();if(was!==late())App.refresh(null,true)}});
  live.start();
}
// what is changed before the line is up, as while the app is starting, waits in the outbox like everything else
Store.before=(prev,next)=>{
  if(taking||HOST?.example||Store.isExample)return;
  if(live)return live.changed(KN.changedKeys(prev,next));
  if(text(LIVE))put(own,JSON.stringify([...new Set([...parsed(own)||[],...KN.changedKeys(prev,next)])]));
};
const wake=()=>{if(document.hidden)return;live?.wake();run()};
function start(){
  if(HOST?.example||Store.isExample)return;
  connect();run();goLive();
  // Morrow wants to know at once what is new: with a sheet it would hear of it only after the next round
  if(HOST){let t=0;const tell=first=>HOST.send({op:'summary',arg:{first:first===true,text:JSON.stringify(KN.exportData(Store.state,Date.now()))}});tell(true);Store.on((s,remote)=>{if(remote==='plan')return;clearTimeout(t);t=setTimeout(tell,1500)})}
  if(wired)return;wired=true;
  // with live sync the sheet is only the backup and may wait until things are quiet
  Store.on((s,remote)=>{if(!client||remote)return;clearTimeout(timer);timer=setTimeout(run,live?20000:1500)});
  document.addEventListener('visibilitychange',()=>document.hidden?client&&live&&clearTimeout(timer):wake());
  addEventListener('online',wake);addEventListener('offline',show);addEventListener('pageshow',e=>{if(e.persisted)wake()});
  HOST?.on('sheet',run); // Morrow looks at the sheet every minute and says when it changed
  setInterval(()=>{if(!document.hidden&&Date.now()-asked>=pause())run()},2000);
}
// how long until the next look at the sheet
const pause=()=>HOST||live?.status.ready?300000:(App.loc.hash.startsWith('#shopping')?8000:20000);
function disconnect(){clearTimeout(timer);cfg=client=status=null;put(KEY,null);liveOff()}
function liveOff(){live?.stop();live=liveCfg=null;for(const k of [LIVE,CURSOR,...keysOf(OUT)])put(k,null)}

// Every line about a failed round begins with "Not sent", so it can't be read as done.
const WHY={notab:'they go out after your iPhone has synced once',connector:'Morrow cannot reach Google Sheets. The line at the top of this page says why',key:'the key is not right',busy:'Google is busy, will try again',damaged:'the copy in the sheet is damaged; nothing here was changed',
  bad_input:'the copy in the sheet is damaged; nothing here was changed',full:'the storage of this browser is full'};
function line(){
  if(!cfg)return 'Off';
  const at=cfg.at&&new Date(cfg.at),when=at?(KN.ymd(at)===App.today()?'':P.dshort(KN.ymd(at))+', ')+at.toTimeString().slice(0,5):'';
  if(status?.state==='error')return 'Not sent: '+(status.code==='offline'?navigator.onLine?'Google could not be reached, will try again':'offline, will send later':WHY[status.code]||'it did not work, will try again')+(when?`. The last time it worked was ${when}`:'');
  // the first round after opening is still under way: the old time alone would look like an answer
  if(when&&(!status||(status.state==='busy'&&Date.now()-cfg.at>120000)))return `Checking now. The last time it worked was ${when}`;
  return when?'Synced '+when:'Connecting…';
}
// ---- one word for all of it ----
const OFFLINE=['offline'],LWHY={login:'the sign-in is no longer valid. Turn live sync off and on again',rules:'your database does not allow it. Its rules are missing or not published',refused:'the database did not accept a change',full:'the storage of this browser is full',app:'live sync needs the installed Morrow app on this computer',allow:'Morrow has to be allowed to reach your database. Click “Sync now” and choose Allow',denied:'Morrow was not allowed to reach your database. Click “Sync now” to change that',config:'the settings are not right'};
const pendingText=n=>n?`${n} ${P.plural(n,'change')} ${n===1?'is':'are'} kept here and ${n===1?'goes':'go'} out by ${n===1?'itself':'themselves'}`:'Everything you change is kept here and goes out by itself';
// {s: off, ok, busy, offline or error, text}
function state(){
  if(Store.isExample||!liveCfg&&!cfg)return{s:'off',text:'Not connected'};
  if(!navigator.onLine)return{s:'offline',text:'Offline. '+pendingText(live?.status.pending||0)+'.'};
  if(liveCfg){
    const l=live?.status;if(!l||!l.state||l.state==='off')return{s:'busy',text:'Connecting…'};
    if(l.state==='ok')return l.pending?{s:'busy',text:`Sending ${l.pending} ${P.plural(l.pending,'change')}…`}:{s:'ok',text:'Up to date on all devices'+(Photos.state.waiting?`. ${Photos.state.waiting} ${P.plural(Photos.state.waiting,'photo')} still only here`:'')};
    if(l.state==='busy')return{s:'busy',text:l.pending?`Sending ${l.pending} ${P.plural(l.pending,'change')}…`:'Connecting…'};
    // the sheet still carries everything, only slower
    if(l.code==='app'&&cfg&&status?.state==='ok')return{s:'ok',text:line()};
    return OFFLINE.includes(l.code)?{s:'offline',text:'The database cannot be reached. '+pendingText(l.pending)+'.'}:{s:'error',text:`Not sent: ${LWHY[l.code]||'it did not work, will try again'}.`};
  }
  if(status?.state==='error')return{s:status.code==='offline'?'offline':'error',text:line()};
  return{s:!status||status.state==='busy'?'busy':'ok',text:line()};
}
// a small mark for the top of a page; nothing at all while sync is off
const MARK={ok:'check',busy:'sync',offline:'offline',error:'alert'},SAY={ok:'Synced',busy:'Syncing',offline:'Offline',error:'Not synced'};
function paint(e){const {s,text}=state();if(e.dataset.s===s&&e.title===text)return;
  e.hidden=s==='off';e.dataset.s=s;e.title=text;e.setAttribute('aria-label',SAY[s]?SAY[s]+'. Show details':'Sync');e.replaceChildren(...MARK[s]?[icon(MARK[s])]:[],h('span',null,s==='offline'||s==='error'?SAY[s]:''))}
const mark=()=>{const e=h('button',{type:'button',class:'smark',onclick:details});paint(e);return e};
function details(){
  const s=sheet({title:'Sync'}),l=h('p',{class:'statusline',role:'status'},state().text);
  s.body(h('div',{class:'stack'},l,h('p',{class:'photoline'},photoLine())));
  s.foot(h('div',{class:'btns'},btn('Settings',()=>{s.close();App.go('#more/sync')}),btn('Sync now',()=>again(),'main')));
}
const again=async()=>{if(HOST)await HOST.ask('netAllow').catch(()=>{});live?.wake();run();Photos.pump()};
const DWHY={allow:LWHY.allow,denied:LWHY.denied,off:'They stay on this device until Google Drive is connected',script:'Your Google Sheet still has the older script, which cannot take photos. The guide says how to replace it',app:'Google Drive needs the installed Morrow app on this computer',key:'the key is not right',offline:'they go to Google Drive when it can be reached'};
function photoLine(){
  const all=Object.keys(Store.state.media||{}).length,{code,waiting}=Photos.state;if(!all)return 'No photos yet.';
  const what=`${all} ${P.plural(all,'photo')}`;
  return !waiting&&code!=='off'?`${what}, all in your Google Drive`:`${what}, ${waiting} not in Google Drive yet. ${DWHY[code]?DWHY[code][0].toUpperCase()+DWHY[code].slice(1):'They go there by themselves'}.`;
}
function show(){
  for(const e of document.querySelectorAll('.smark'))paint(e);
  const put=(q,t)=>{for(const e of document.querySelectorAll(q))if(e.textContent!==t)e.textContent=t};
  put('.statusline,[data-k="m-sync"] small',state().text);put('.syncline',line());put('.photoline',photoLine());
}

// What this copy holds. The same numbers on another device show that both have the same; other numbers show that one is missing something.
function holds(){
  const s=Store.state,n=(t,one,many)=>{const c=t==='lots'?KN.stock(s,App.today()).length:Object.keys(s[t]).length;return `${c} ${P.plural(c,one,many)}`};
  const receipts=new Set(Object.values(s.buys).map(b=>b.rid).filter(Boolean)).size;
  return `In this copy of the app: ${n('lots','pantry item')}, ${receipts} ${P.plural(receipts,'receipt')}, ${n('shop','item on the list','items on the list')}, ${n('diary','diary entry','diary entries')}, ${n('recipes','recipe')}.`;
}
// Rounds have failed for a day or more, or never worked: that must be seen without opening the page Sync.
const bad=()=>liveCfg&&live?.status.state==='error'&&!['app','allow','offline'].includes(live.status.code)&&!(Date.now()-liveCfg.at<864e5);
const late=()=>!!bad()||!liveCfg&&!!cfg&&status?.state==='error'&&!(Date.now()-cfg.at<864e5);
const lateText=()=>{const at=(liveCfg||cfg).at;return at?'Not synced since '+P.dweek(KN.ymd(at)):'Sync has not worked yet'};
// Safari, the Home Screen icon and the browser inside another app each keep their own data.
const alone=()=>!Store.isExample&&!cfg&&!liveCfg&&['lots','diary','buys','shop'].some(t=>Object.keys(Store.state[t]).length);
const ALONE=HOST?'Kept in Morrow on this device only':'This copy of the app is not connected to your other devices';
const ALONE_WHY=HOST?'To have it on your iPhone too, open “More” at the top of this page and choose “Connect a Google Sheet”.':'Safari, the Home Screen icon and the browser inside the Claude app each keep their own data. Turn on Sync here to join them.';

// nothing here yet and the first round is still running
const bare=()=>!Object.keys(Store.state.profile).length&&!Object.keys(Store.state.foods).length;
const waiting=()=>bare()&&(!!cfg&&!cfg.at&&(!status||status.state==='busy')||!!liveCfg&&!liveCfg.at&&live?.status.state!=='error'&&!live?.status.ready);

// ---- the page ----
const GUIDE='https://github.com/koglaaa/morrow-table/blob/main/sync/SETUP.md';
const bodyOf=(...k)=>h('div',{class:'pbody stack'},...k);
const p={autocapitalize:'off',autocorrect:'off',spellcheck:'false'};
function livePanel(){
  if(liveCfg)return panel({title:'Live sync'},bodyOf(h('p',{class:'statusline',role:'status'},state().text),
    h('p',{class:'soft'},'Signed in as '+liveCfg.email),
    h('div',{class:'btns'},btn('Sync now',again),btn('Turn off here',()=>{const n=live?.status.pending||0;
      const s=sheet({title:'Turn off live sync here?'});s.body(h('p',null,(n?`${n} ${P.plural(n,'change')} from this device ${n===1?'has':'have'} not been sent yet. `:'')+'Your data stays on this device and on the others.'));
      s.foot(h('div',{class:'btns'},btn('Cancel',()=>s.close()),btn('Turn off',()=>{liveOff();s.close();App.redraw()},'main')))}))));
  const err=h('p',{class:'bad',role:'alert'}),conf=h('textarea',{class:'in',rows:'4',placeholder:'const firebaseConfig = { … }',...p}),mail=input({type:'email',inputmode:'email',autocomplete:'username',...p}),pass=input({type:'password',autocomplete:'current-password'}),go=h('button',{type:'submit',class:'btn main'},'Turn on live sync');
  return panel({title:'Live sync'},h('form',{class:'pbody stack',novalidate:true,onsubmit:async e=>{e.preventDefault();err.textContent='';
      let c;try{c=Live.readConfig(conf.value)}catch(x){err.textContent=x.message;conf.focus();return}
      if(!mail.value.trim()||!pass.value){err.textContent='Enter the email and password of the user you created in Firebase.';mail.focus();return}
      go.disabled=true;if(HOST)await HOST.ask('netAllow').catch(()=>{});
      try{c=await Live.signIn(net,c,mail.value.trim(),pass.value)}
      catch(x){err.textContent=x.code==='login'?'Email or password is not right.':x.code==='offline'?'Firebase could not be reached. Nothing was changed.'+(x.say?` (${x.say})`:''):['app','allow','denied'].includes(x.code)?{app:'Live sync needs the installed Morrow app. In a browser or inside Claude it cannot reach your database.',allow:'Morrow has to be allowed to reach your database. Click “Turn on live sync” again and choose Allow.',denied:'Morrow was not allowed to reach your database. Click “Turn on live sync” again to change that.'}[x.code]:'Firebase did not accept these settings. '+(x.message||'');go.disabled=false;return}
      pass.value='';liveOff();put(LIVE,JSON.stringify(c));if(!text(LIVE)){err.textContent='This browser does not allow saving.';go.disabled=false;return}
      document.activeElement?.blur();goLive();App.redraw();toast('Live sync is on')}},
    h('p',null,'A change on one device appears on the others in about a second. It runs in a free Firebase database that belongs to you alone.'),
    h('p',{class:'soft'},'Setting it up once takes about ten minutes. ',h('a',{href:GUIDE,target:'_blank',rel:'noopener'},'Open the guide')),
    field('Firebase configuration',conf,'from your project settings'),field('Email',mail),field('Password',pass,'not kept on this device'),err,h('div',{class:'btns'},go)));
}
const drivePanel=()=>panel({title:'Photos'},bodyOf(h('p',{class:'photoline',role:'status'},photoLine()),HOST&&driveForm()));
// inside Morrow the sheet is read through Morrow, but only its script may write photos: it needs the same address and key as the phone
function driveForm(){
  const c=parsed(DRIVE);
  if(c)return h('div',{class:'btns'},btn('Send photos now',()=>Photos.pump()),btn('Disconnect Google Drive',()=>{put(DRIVE,null);App.redraw()}));
  return scriptForm('Connect Google Drive',v=>{put(DRIVE,JSON.stringify(v));App.redraw();Photos.pump()});
}
function scriptForm(label,done,...top){
  const err=h('p',{class:'bad',role:'alert'}),url=input({type:'url',inputmode:'url',placeholder:'https://script.google.com/…/exec',...p}),key=input(p);
  return h('form',{class:'stack',novalidate:true,onsubmit:e=>{e.preventDefault();const u=cleanUrl(url.value),k=key.value.trim();
      if(!u){err.textContent='The address starts with https://script.google.com/ and ends with /exec.';url.focus();return}
      if(k.length<32||/\s/.test(k)){err.textContent='Copy the whole key from the tab “Key” of the sheet.';key.focus();return}
      document.activeElement?.blur();done({url:u,key:k},err)}},
    ...top,field('Web app address',url),field('Key',key,'both are in the tab “Key” of your sheet'),err,h('div',{class:'btns'},h('button',{type:'submit',class:'btn main'},label)));
}
function sheetPanel(){
  if(cfg)return panel({title:'Google Sheet'},bodyOf(h('p',{class:'syncline',role:'status'},line()),h('p',{class:'soft'},liveCfg?'With live sync on, the sheet is your backup and is written every few minutes.':'Changes go out after a moment. While you are shopping, the app looks for changes every eight seconds.'),
      h('div',{class:'btns'},btn(liveCfg?'Update the sheet now':'Sync now',run),!HOST&&btn('Turn off here',()=>{clearTimeout(timer);cfg=client=status=null;put(KEY,null);toast('The sheet is no longer used here. The data stays.');App.redraw()}))));
  if(HOST)return panel({title:'Google Sheet'},bodyOf(h('p',null,'Not connected. Open “More” at the top of this page and choose “Connect a Google Sheet”.')));
  return panel({title:'Google Sheet'},h('div',{class:'pbody'},scriptForm('Connect the sheet',(v,err)=>{cfg={...v,rev:0,at:null};if(!save()){cfg=null;err.textContent='This browser does not allow saving.';return}connect();App.redraw();run()},
    h('p',null,'A backup in a private Google Sheet of your own. It also joins your devices, more slowly than live sync, and it carries your photos to Google Drive.'))));
}
const page=()=>Store.isExample?panel(null,P.empty('The example is on. Nothing in it is sent anywhere, and your own data waits unchanged.')):[livePanel(),sheetPanel(),drivePanel(),h('details',{class:'panel syncmore'},h('summary',null,'How it works'),h('div',{class:'pbody prose'},h('p',{class:'holds'},holds()),
  h('p',null,'Photos go to the folder Morrow in your own Google Drive, through the script of your Google Sheet. It can open only files that it made itself.'),
  h('p',null,'What is on your devices is joined, never replaced. If the same detail was changed on two devices, the later change counts.'),
  !HOST&&h('p',null,'An iPhone stops websites in the background. What you change without internet goes out when you open the app again. Safari and the Home Screen icon each keep their own data, so connect the one you use.')))];
window.Syncing={start,waiting,disconnect,line:()=>state().text,page,state,mark,net,again,on:()=>!!cfg||!!liveCfg,
  // where photos go: the script of the sheet
  drive:()=>HOST?.example||Store.isExample?null:HOST?parsed(DRIVE):cfg,alone,late,lateText,ALONE,ALONE_WHY};
})();
