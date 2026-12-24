// Sync with the person's own Google Sheet: settings on this device, when a round runs, and one quiet line.
(function(){'use strict';
const {h,toast}=App;
const {btn,panel,field,input}=P;
const KEY='kogsnutrition-sync'; // address, key, last rev and time; never part of the data, the backup or the code
let cfg=null,client=null,status=null,timer=0,wired=false;

const load=()=>{try{const c=JSON.parse(localStorage.getItem(KEY));return c&&cleanUrl(c.url)&&c.key?c:null}catch{return null}};
const save=()=>{try{localStorage.setItem(KEY,JSON.stringify(cfg));return true}catch{return false}};
function cleanUrl(t){try{const u=new URL(String(t).trim());return u.origin==='https://script.google.com'&&/^\/(a\/macros\/[^/]+|macros)\/s\/[\w-]+\/exec$/.test(u.pathname)?u.origin+u.pathname:null}catch{return null}}

function connect(){
  cfg=load();client=null;status=null;if(!cfg)return;
  const mine=cfg,alive=()=>{if(cfg!==mine)throw Object.assign(new Error('off'),{code:'off'})};
  client=Sync.create({url:mine.url,key:mine.key,app:'nutrition',fetch:(...a)=>fetch(...a),read:()=>Store.fresh(),write:s=>{alive();Store.merge(s)},
    pack:s=>KN.exportData(s,Date.now()),merge:(s,f)=>KN.mergeData(s,f).state,load:()=>mine.rev,save:rev=>{alive();mine.rev=rev;save()},
    onStatus:s=>{if(cfg!==mine)return;if(s.state==='ok'){mine.at=s.at;save()}status=s;show()}});
}
const run=()=>client?client.sync():Promise.resolve();
function start(){
  connect();run();
  if(wired)return;wired=true;
  Store.on((s,remote)=>{if(!client||remote===true)return;clearTimeout(timer);timer=setTimeout(run,1500)});
  document.addEventListener('visibilitychange',run);addEventListener('online',run);
  setInterval(()=>{if(!document.hidden)run()},60000);
}
function disconnect(){clearTimeout(timer);cfg=client=status=null;try{localStorage.removeItem(KEY)}catch{}}

const WHY={key:'The key is not right',busy:'Busy, will try again',damaged:'The copy in the sheet is damaged; nothing here was changed',
  bad_input:'The copy in the sheet is damaged; nothing here was changed',full:'The storage of this browser is full'};
function line(){
  if(!cfg)return 'Off';
  const at=cfg.at&&new Date(cfg.at),when=at?(KN.ymd(at)===App.today()?'':P.dshort(KN.ymd(at))+', ')+at.toTimeString().slice(0,5):'';
  if(status?.state==='error')return (status.code==='offline'?navigator.onLine?'Google could not be reached, will try again':'Offline, will send later':WHY[status.code]||'Did not work, will try again')+(when?`. Last synced ${when}`:'');
  return when?'Synced '+when:'Connecting…';
}
function show(){for(const e of document.querySelectorAll('.syncline,[data-k="m-sync"] small'))if(e.textContent!==line())e.textContent=line()}

function page(){
  if(cfg)return [panel({title:'Google Sheet'},h('div',{class:'pbody stack'},h('p',{class:'syncline',role:'status'},line()),
      h('p',null,'Changes go out by themselves after a moment, and every minute the app looks for changes from your other devices.'),
      h('div',{class:'btns'},btn('Sync now',run,'main'),btn('Turn off sync here',()=>{disconnect();toast('Sync is off. The data stays here.');App.redraw()})))),
    panel(null,h('div',{class:'pbody prose'},h('p',null,'If the same entry is changed on two devices, the later change counts.'),h('p',null,'An iPhone stops websites in the background. A change made without internet goes out when you open the app again.')))];
  const err=h('p',{class:'bad',role:'alert'}),p={autocapitalize:'off',autocorrect:'off',spellcheck:'false'},url=input({type:'url',inputmode:'url',placeholder:'https://script.google.com/…/exec',...p}),key=input(p);
  return panel(null,h('form',{class:'pbody stack',novalidate:true,onsubmit:e=>{e.preventDefault();
      const u=cleanUrl(url.value),k=key.value.trim();
      if(!u){err.textContent='The address starts with https://script.google.com/ and ends with /exec.';url.focus();return}
      if(k.length<32||/\s/.test(k)){err.textContent='Copy the whole key from the tab “Key” of the sheet.';key.focus();return}
      cfg={url:u,key:k,rev:0,at:null};if(!save()){cfg=null;err.textContent='This browser does not allow saving.';return}
      document.activeElement?.blur();connect();App.redraw();run()}},
    h('p',null,'Keeps your devices the same through a private Google Sheet of your own. What is on this device and in the sheet is joined; nothing is overwritten.'),
    field('Web app address',url),field('Key',key,'both are in the tab “Key” of your sheet'),err,h('p',{class:'note'},'Kept on this device only. Enter both on every device.'),
    h('div',{class:'btns'},h('button',{type:'submit',class:'btn main'},'Turn on sync'))));
}
window.Syncing={start,disconnect,line,page,on:()=>!!cfg};
})();
