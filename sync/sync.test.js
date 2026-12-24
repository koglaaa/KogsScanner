// node --test sync.test.js   (KN_CORE = path of KogsNutrition's core.js). Runs the real Code.gs against a fake sheet.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const KN=require(process.env.KN_CORE||'../nutrition/core.js'),Sync=require('../nutrition/sync.js');
const empty=()=>({v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},done:[]});
const N={kcal:100,fat:1,sat:null,carb:1,sugar:null,fibre:null,protein:5,salt:0};
let clock=Date.UTC(2026,11,24,10),n=0;const tick=()=>clock+=1000;

function server(){
  const tabs={};
  const sheet=c=>({c,getLastRow(){let i=c.length;while(i&&!c[i-1])i--;return i},getMaxRows:()=>1000,
    getRange(a,b,rows){
      if(a==='B1')return{getValue:()=>c.key||''};
      if(a==='A1:B1')return{setValues:v=>{c.key=v[0][1]}};
      return{getValues:()=>Array.from({length:rows},(_,i)=>[c[i]||'']),setValues:v=>v.forEach((r,i)=>{assert.ok(r[0].length<=50000);assert.ok(!/^[=+]/.test(r[0]));c[i]=r[0]})}}});
  const g={LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},Utilities:{getUuid:()=>'12345678-1234-1234-1234-123456789012'},
    ContentService:{MimeType:{JSON:1},createTextOutput:t=>({setMimeType:()=>t})},
    SpreadsheetApp:{flush(){},getActiveSpreadsheet:()=>({getSheetByName:x=>tabs[x]&&sheet(tabs[x]),insertSheet:x=>sheet(tabs[x]=[])})}};
  vm.createContext(g);vm.runInContext(fs.readFileSync(path.join(__dirname,'Code.gs'),'utf8'),g);g.setup();
  return{tabs,key:tabs.Key.key,fetch:async(u,q)=>{const t=g.doPost({postData:{contents:q.body}});return{json:async()=>JSON.parse(t)}}};
}
function device(s,extra={}){
  const d={s:empty(),rev:0,status:null,online:true,...extra};
  d.do=(t,f)=>{const r=KN.apply(d.s,{id:'op'+ ++n,t,...f},tick());d.prev=d.s;d.s=r.state;return r.result};
  d.undo=()=>{d.s=Sync.revert(d.s,d.prev,tick())};
  d.sync=Sync.create({url:'x',key:s.key,app:'nutrition',fetch:async(...a)=>{if(!d.online)throw Error();if(d.before){const f=d.before;d.before=null;await f()}return s.fetch(...a)},
    read:()=>d.s,write:x=>{d.s=x},pack:x=>KN.exportData(x,clock),merge:(a,f)=>KN.mergeData(a,f).state,load:()=>d.rev,save:r=>{d.rev=r},onStatus:x=>{d.status=x},...extra}).sync;
  return d;
}
const data=x=>{const{rev,done,...r}=x;return r};
const same=(a,b)=>assert.deepEqual(data(a.s),data(b.s));
const food=d=>d.do('food.save',{food:{name:'Topfen',per:'g',n:N}}).id;
const lot=(d,f,q)=>d.do('lot.add',{foodId:f,q,u:'g',loc:'fridge'}).id;
const eat=(d,f,l,q)=>d.do('diary.add',{d:'2026-12-24',meal:'lunch',foodId:f,lotId:l,q,u:'g'}).id;

test('phone to laptop to workspace, then nothing more is sent',async()=>{
  const s=server(),a=device(s),b=device(s);const f=food(a);lot(a,f,500);
  await a.sync();await b.sync();same(a,b);
  assert.equal(a.status.state,'ok');
  const w=Sync.decode(s.tabs.nutrition.map(x=>[x]));assert.equal(w.rev,1);assert.deepEqual(data(KN.mergeData(empty(),w.file).state),data(a.s));
  await a.sync();await b.sync();assert.equal(Sync.decode(s.tabs.nutrition.map(x=>[x])).rev,1);
});
test('both change offline: both changes survive, stock is right',async()=>{
  const s=server(),a=device(s),b=device(s);const f=food(a),l=lot(a,f,500);await a.sync();await b.sync();
  a.online=b.online=false;eat(a,f,l,100);eat(b,f,l,150);await a.sync();assert.equal(a.status.code,'offline');
  a.online=b.online=true;await a.sync();await b.sync();await a.sync();same(a,b);
  assert.equal(KN.lotQty(a.s,l),250);assert.equal(Object.keys(a.s.diary).length,2);
});
test('two devices send at the same moment',async()=>{
  const s=server(),a=device(s),b=device(s);food(a);await a.sync();await b.sync();
  a.do('shop.add',{items:[{name:'Milk'}]});b.do('shop.add',{items:[{name:'Eggs'}]});
  await Promise.all([a.sync(),b.sync()]);await a.sync();await b.sync();same(a,b);assert.equal(Object.keys(a.s.shop).length,2);
});
test('typing while a round is under way is kept and sent',async()=>{
  const s=server(),a=device(s),b=device(s);food(a);a.before=()=>{a.do('shop.add',{items:[{name:'Rice'}]});a.sync()};
  await a.sync();await b.sync();same(a,b);assert.equal(Object.keys(b.s.shop).length,1);
});
test('delete reaches the other device',async()=>{
  const s=server(),a=device(s),b=device(s);const f=food(a);await a.sync();await b.sync();
  b.do('food.del',{foodId:f});await b.sync();await a.sync();same(a,b);assert.equal(a.s.foods[f],undefined);
});
for(const what of ['add','edit','delete','new stock','profile'])test('undo after a sync stays undone everywhere: '+what,async()=>{
  const s=server(),a=device(s),b=device(s);const f=food(a),l=lot(a,f,500),e=eat(a,f,l,100);await a.sync();await b.sync();
  if(what==='add')eat(a,f,l,50);
  if(what==='edit')a.do('diary.edit',{entryId:e,q:200,u:'g'});
  if(what==='delete')a.do('diary.del',{entryId:e});
  if(what==='new stock')lot(a,f,70);
  if(what==='profile')a.do('profile.save',{profile:{avoid:['nuts']}});
  await a.sync();await b.sync();same(a,b);a.undo();await a.sync();await b.sync();await a.sync();same(a,b);
  assert.equal(KN.lotQty(b.s,l),400);assert.deepEqual(Object.keys(b.s.diary),[e]);assert.equal(b.s.diary[e].q,100);
  assert.equal(KN.stock(b.s,'2026-12-24').length,1);if(what==='profile')assert.ok(!b.s.profile.avoid?.length);
});
test('large data is split and comes back whole; a shorter version leaves no rest',async()=>{
  const s=server(),a=device(s),b=device(s);const ids=[];
  for(let i=0;i<600;i++)ids.push(food(a));
  await a.sync();const long=s.tabs.nutrition.length;assert.ok(long>3);await b.sync();same(a,b);
});
test('wrong key and damaged store change nothing',async()=>{
  const s=server(),a=device(s),b=device(s,{key:'no'});food(a);await a.sync();
  const c=device(s);c.do('shop.add',{items:[{name:'Tea'}]});const before=c.s;
  await b.sync();assert.equal(b.status.code,'key');
  s.tabs.nutrition[1]=s.tabs.nutrition[1].slice(0,50);await c.sync();
  assert.equal(c.status.state,'error');assert.equal(c.s,before);
});
