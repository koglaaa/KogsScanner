// Sync with the person's own Google Sheet: settings on this device, when a round runs, and one quiet line.
(function(){'use strict';
const {h,toast}=App;
const {btn,panel,field,input}=P;
const KEY='kogsnutrition-sync'; // address, key, last rev and time; never part of the data, the backup or the code
const HOST=window.HOST;
// inside Morrow there is nothing to enter: Morrow knows the sheet and answers in place of the web app of the sheet
const mine=c=>({...c,url:'morrow',key:'morrow'});
const talk=HOST?async(url,o)=>{const r=await HOST.ask('sheet',o.body);return{json:async()=>JSON.parse(r)}}:(...a)=>fetch(...a);
let cfg=null,client=null,pics=null,status=null,picStatus=null,picAsked=0,timer=0,picTimer=0,wired=false;

const load=()=>{if(HOST&&!HOST.sync)return null;try{if(HOST)return mine(JSON.parse(localStorage.getItem(KEY))||{rev:0,at:null});const c=JSON.parse(localStorage.getItem(KEY));return c&&cleanUrl(c.url)&&c.key?c:null}catch{return null}};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg));return true}catch{return false}};
function cleanUrl(t){try{const u=new URL(String(t).trim());return u.origin==='https://script.google.com'&&/^\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}

function connect(){
  cfg=load();client=pics=status=picStatus=null;picAsked=0;if(!cfg)return;
  const mine=cfg,alive=()=>{if(cfg!==mine)throw Object.assign(new Error('off'),{code:'off'})};
  client=Sync.create({url:mine.url,key:mine.key,app:'nutrition',fetch:talk,read:()=>Store.fresh(),write:s=>{alive();Store.merge(s)},
    pack:s=>KN.exportData(s,Date.now()),merge:(s,f)=>KN.mergeData(s,f).state,load:()=>mine.rev,save:rev=>{alive();mine.rev=rev;save()},
    onStatus:s=>{if(cfg!==mine)return;if(s.state==='ok'){mine.at=s.at;save()}const was=late();status=s;show();if(HOST)App.notice();if(was!==late())App.refresh(null,true)}});
  // Pictures travel by themselves, in a tab of their own: they are large, and if they fail the food data still goes through.
  pics=Sync.create({url:mine.url,key:mine.key,app:'recipe-pictures',fetch:talk,read:()=>Pictures.state(),write:s=>{alive();Pictures.take(s.pictures,true).catch(()=>{})},
    merge:(s,f)=>Pictures.join(s,f?.state?.pictures),pack:s=>({app:'KogsNutrition',v:1,state:s}),
    load:()=>mine.picRev||0,sent:mine.picSent,save:(rev,sent)=>{alive();mine.picRev=rev;mine.picSent=sent;save()},
    onStatus:s=>{if(cfg!==mine||s.state==='busy')return;picStatus=s;show()}});
}
// `all`: the pictures too. Without it they are only looked for every five minutes.
const run=async all=>{if(!client)return;const p=pics;await client.sync();
  if(p&&p===pics&&(all===true||Date.now()-picAsked>300000)){picAsked=Date.now();await p.sync()}};
function start(){
  connect();run();
  // Morrow wants to know at once what is new: with a sheet it would hear of it only after the next round
  if(HOST){let t=0;const tell=first=>HOST.send({op:'summary',arg:{first:first===true,text:JSON.stringify(KN.exportData(Store.state,Date.now()))}});tell(true);Store.on(()=>{clearTimeout(t);t=setTimeout(tell,1500)})}
  if(wired)return;wired=true;
  Store.on((s,remote)=>{if(!client||remote===true)return;clearTimeout(timer);timer=setTimeout(run,1500)});
  Pictures.on(remote=>{if(client&&remote!==true){clearTimeout(picTimer);picTimer=setTimeout(run,1500,true)}});
  document.addEventListener('visibilitychange',run);addEventListener('online',run);
  HOST?.on('sheet',run); // Morrow looks at the sheet every minute and says when it changed
  setInterval(()=>{if(!document.hidden)run()},HOST?300000:60000);
}
function disconnect(){clearTimeout(timer);clearTimeout(picTimer);cfg=client=pics=status=picStatus=null;try{localStorage.removeItem(KEY)}catch{}}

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
// pictures have a line of their own, because they are sent on their own
function picLine(){
  const n=Pictures.count(),what=`${n} ${P.plural(n,'recipe picture')}`;
  if(!cfg||!n&&picStatus?.state!=='error')return '';
  return picStatus?.state==='error'?`Recipe pictures not sent: ${picStatus.code==='offline'?'Google could not be reached, will try again':WHY[picStatus.code]||'it did not work, will try again'}. Everything else is not affected.`
    :picStatus?`${what} synced`:`${what}, checking now`;
}
function show(){for(const e of document.querySelectorAll('.picline'))if(e.textContent!==picLine())e.textContent=picLine();
  for(const e of document.querySelectorAll('.syncline,[data-k="m-sync"] small'))if(e.textContent!==line())e.textContent=line()}

// What this copy holds. The same numbers on another device show that both have the same; other numbers show that one is missing something.
function holds(){
  const s=Store.state,n=(t,one,many)=>{const c=t==='lots'?KN.stock(s,App.today()).length:Object.keys(s[t]).length;return `${c} ${P.plural(c,one,many)}`};
  const receipts=new Set(Object.values(s.buys).map(b=>b.rid).filter(Boolean)).size;
  return `In this copy of the app: ${n('lots','pantry item')}, ${receipts} ${P.plural(receipts,'receipt')}, ${n('shop','item on the list','items on the list')}, ${n('diary','diary entry','diary entries')}, ${n('recipes','recipe')}.`;
}
// Rounds have failed for a day or more, or never worked: that must be seen without opening the page Sync.
const late=()=>!!cfg&&status?.state==='error'&&!(Date.now()-cfg.at<864e5);
const lateText=()=>cfg.at?'Not synced since '+P.dweek(KN.ymd(cfg.at)):'Sync has not worked yet';
// Safari, the Home Screen icon and the browser inside another app each keep their own data.
const alone=()=>!cfg&&['lots','diary','buys','shop'].some(t=>Object.keys(Store.state[t]).length);
const ALONE=HOST?'Kept in Morrow on this device only':'This copy of the app is not connected to your other devices';
const ALONE_WHY=HOST?'To have it on your iPhone too, open “More” at the top of this page and choose “Connect a Google Sheet”.':'Safari, the Home Screen icon and the browser inside the Claude app each keep their own data. Turn on Sync here to join them.';

// nothing here yet and the first round is still running
const waiting=()=>!!cfg&&!cfg.at&&(!status||status.state==='busy')&&!Object.keys(Store.state.profile).length&&!Object.keys(Store.state.foods).length;
function inside(){
  if(!cfg)return panel({title:'No Google Sheet connected'},h('div',{class:'pbody stack'},h('p',null,'What you enter is kept in Morrow on this device only. Open “More” at the top of this page and choose “Connect a Google Sheet”, and it is the same on your iPhone.'),h('p',{class:'holds'},holds())));
  return [panel({title:'Google Sheet'},h('div',{class:'pbody stack'},h('p',{class:'syncline',role:'status'},line()),h('p',{class:'picline',role:'status'},picLine()),h('p',{class:'holds'},holds()),
      h('p',null,'Changes go to your sheet after a moment, and changes from your iPhone arrive here within a minute.'),h('div',{class:'btns'},btn('Sync now',()=>run(true),'main')))),
    panel(null,h('div',{class:'pbody prose'},h('p',null,'If the same entry is changed on two devices, the later change counts.')))];
}
function page(){
  if(HOST)return inside();
  if(cfg)return [panel({title:'Google Sheet'},h('div',{class:'pbody stack'},h('p',{class:'syncline',role:'status'},line()),h('p',{class:'picline',role:'status'},picLine()),h('p',{class:'holds'},holds()),
      h('p',null,'Changes go out by themselves after a moment, and every minute the app looks for changes from your other devices.'),
      h('div',{class:'btns'},btn('Sync now',()=>run(true),'main'),btn('Turn off sync here',()=>{disconnect();toast('Sync is off. The data stays here.');App.redraw()})))),
    panel(null,h('div',{class:'pbody prose'},h('p',null,'If the same entry is changed on two devices, the later change counts.'),h('p',null,'Pictures of recipes are kept in their own tab of the sheet, “recipe-pictures”. The app looks for new ones every five minutes, or at once with “Sync now”.'),h('p',null,'An iPhone stops websites in the background. A change made without internet goes out when you open the app again.')))];
  const err=h('p',{class:'bad',role:'alert'}),note=alone()?h('p',{class:'holds'},holds()):null,p={autocapitalize:'off',autocorrect:'off',spellcheck:'false'},url=input({type:'url',inputmode:'url',placeholder:'https://script.google.com/…/exec',...p}),key=input(p);
  return panel(null,h('form',{class:'pbody stack',novalidate:true,onsubmit:e=>{e.preventDefault();
      const u=cleanUrl(url.value),k=key.value.trim();
      if(!u){err.textContent='The address starts with https://script.google.com/ and ends with /exec.';url.focus();return}
      if(k.length<32||/\s/.test(k)){err.textContent='Copy the whole key from the tab “Key” of the sheet.';key.focus();return}
      cfg={url:u,key:k,rev:0,at:null};if(!save()){cfg=null;err.textContent='This browser does not allow saving.';return}
      document.activeElement?.blur();connect();App.redraw();run()}},
    h('p',null,'Keeps your devices the same through a private Google Sheet of your own. What is on this device and in the sheet is joined; nothing is overwritten.'),note,
    field('Web app address',url),field('Key',key,'both are in the tab “Key” of your sheet'),err,h('p',{class:'note'},'Kept in this copy of the app only. Enter both on every device, and on the iPhone once in Safari and once in the app on the Home Screen.'),
    h('div',{class:'btns'},h('button',{type:'submit',class:'btn main'},'Turn on sync'))));
}
window.Syncing={start,waiting,disconnect,line,page,on:()=>!!cfg,alone,late,lateText,ALONE,ALONE_WHY};
})();
