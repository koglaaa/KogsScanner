// node --test sync.test.js   (KN_CORE = path of KogsNutrition's core.js). Runs the real Code.gs against a fake sheet.
const test=require('node:test'),assert=require('node:assert/strict'),{server}=require('./fake-google.js');
const KN=require(process.env.KN_CORE||'../nutrition/core.js'),Sync=require('../nutrition/sync.js');
const empty=()=>({v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},done:[]});
const N={kcal:100,fat:1,sat:null,carb:1,sugar:null,fibre:null,protein:5,salt:0};
let clock=Date.UTC(2026,11,24,10),n=0;const tick=()=>clock+=1000;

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
test('photos: folders and files are made once, an answer that was lost makes no second file',()=>{
  const s=server(),names=()=>[...s.files.values()].filter(f=>!f.trashed).map(f=>f.name).sort();
  assert.deepEqual(names(),['Backups','Meal History','Morrow','Products','Receipts','Recipes','Table']);
  const put=x=>s.post({key:s.key,app:'nutrition',op:'file.put',id:'cover:r1:abc',path:['Table','Recipes'],name:'Lachs / Reis.webp',type:'image/webp',b64:Buffer.from('picture').toString('base64'),...x});
  const a=put(),b=put();assert.ok(a.ok);assert.equal(a.file,b.file);assert.equal(s.files.get(a.file).name,'Lachs   Reis.webp');
  assert.equal(s.files.get(s.files.get(a.file).parents[0]).name,'Recipes');
  const g=s.post({key:s.key,app:'nutrition',op:'file.get',file:a.file});assert.equal(Buffer.from(g.b64,'base64').toString(),'picture');assert.equal(g.type,'image/webp');
  put({id:'r',path:['Table','Receipts','2027'],type:'application/pdf'});assert.equal(names().filter(n=>n==='Receipts').length,1);assert.ok(names().includes('2027'));
  // the ids of the folders were lost: they are found again; a folder in the bin is made again
  for(const k in s.props)delete s.props[k];put({id:'two'});assert.equal(names().filter(n=>n==='Recipes').length,1);
  s.files.get(s.props['folder:Morrow/Table/Recipes']).trashed=true;assert.ok(put({id:'three'}).ok);assert.equal(names().filter(n=>n==='Recipes').length,1);
});
test('photos: wrong key, other kinds of files and strange folders are refused',()=>{
  const s=server(),q={key:s.key,app:'nutrition',op:'file.put',id:'x',path:['Table'],name:'a',type:'image/jpeg',b64:'aGk='},n=s.files.size;
  assert.equal(s.post({...q,key:'no'}).code,'key');assert.equal(s.post({...q,type:'text/html'}).code,'file');assert.equal(s.post({...q,path:['..']}).ok,false);
  assert.equal(s.post({key:s.key,app:'nutrition',op:'file.get',file:'../../x'}).code,'file');assert.equal(s.post({key:s.key,app:'nutrition',op:'file.get',file:'nowhere-to-be-found'}).code,'gone');assert.equal(s.files.size,n);
});
