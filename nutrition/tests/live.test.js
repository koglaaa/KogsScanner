// Two devices and one database. node --test nutrition/tests/live.test.js
// With the official emulator: LIVE_DB=http://127.0.0.1:9000 node --test nutrition/tests/live.test.js
'use strict';
const {test}=require('node:test'),assert=require('node:assert'),http=require('http');
const KN=require('../core.js'),Live=require('../live.js'),Sync=require('../sync.js'),{start}=require('./live-server.js');
const DB=process.env.LIVE_DB,D='2026-12-26';
const empty=()=>({v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},marks:{},water:{},plan:{},media:{},done:[]});
const wait=ms=>new Promise(r=>setTimeout(r,ms));
const until=async(f,what)=>{for(let i=0;i<400;i++){if(f())return;await wait(5)}throw new Error('did not happen: '+what)};
let space=0;
function net(dev){
  return{async send(url,{method,type,body}){if(dev.off)throw new Error('off');if(dev.lose){dev.lose--;await fetch(url,{method,body,headers:{'content-type':type}});throw new Error('answer lost')}const r=await fetch(url,{method,body,headers:{'content-type':type}});return{status:r.status,text:await r.text()}},
    stream(url,on){let open=true;const q=http.get(url,{headers:{accept:'text/event-stream'}},r=>{const read=Live.reader((t,d)=>open&&on.event(t,d));r.setEncoding('utf8');r.on('data',read);r.on('close',()=>{if(open)on.end()})});q.on('error',()=>{if(open)on.end()});
      const l={close(){open=false;q.destroy()},cut(){q.destroy()}};dev.line=l;return l}};
}
function device(server,saved={}){
  const dev={s:saved.s||empty(),box:saved.box||[],cur:saved.cur||0,off:false,n:0};
  const cfg=saved.cfg||{apiKey:'k',url:DB||server.url,uid:'person',refresh:'refresh-1',api:{auth:server.url+'/auth',token:server.url+'/token'}};
  const n=net(dev),ns=server.ns;if(DB){const send=n.send,stream=n.stream;const at=u=>u.startsWith(DB)?u+'&ns='+ns:u;n.send=(u,x)=>send(at(u),x);n.stream=(u,x)=>stream(at(u),x)}
  dev.live=Live.create({cfg,net:n,read:()=>dev.s,take:s=>{dev.s=s},outbox:{load:()=>dev.box,save:k=>{dev.box=k}},cursor:{load:()=>dev.cur,save:x=>{dev.cur=x}},onStatus:x=>{dev.status=x}});
  dev.do=(t,x={})=>{const r=KN.apply(dev.s,{t,id:`op-${++space}`,...x},Date.now());dev.live.changed(KN.changedKeys(dev.s,r.state));dev.s=r.state;return r.result};
  dev.go=off=>{dev.off=off;if(off){dev.line?.cut()}else dev.live.wake()};
  dev.save=()=>({s:JSON.parse(JSON.stringify(dev.s)),box:[...dev.box],cur:dev.cur,cfg:{...cfg}});
  dev.live.start();return dev;
}
const open=d=>Object.values(d.s.shop).filter(i=>!i.bought).map(i=>`${i.name} ${i.q}${i.u||''}${i.checked?' x':''}`).sort();
const strip=s=>{const{rev,done,...x}=s;return KN.plain({...x,shop:Object.fromEntries(Object.entries(x.shop).map(([k,r])=>[k,KN.recordText('shop|'+k,r)]))})};
const quiet=(...l)=>until(()=>l.every(d=>!d.box.length&&d.live.status.ready&&d.live.status.state==='ok')&&l.every(d=>strip(d.s)===strip(l[0].s)),'both the same');
async function pair(f){const server=await start();server.ns='t'+Date.now()+Math.random().toString(36).slice(2);
  if(DB){const r=await fetch(`${DB}/.settings/rules.json?ns=${server.ns}`,{method:'PUT',headers:{authorization:'Bearer owner'},body:require('fs').readFileSync(require('path').join(__dirname,'../../sync/firebase/database.rules.json'))});assert.equal(r.status,200)}
const a=device(server),b=device(server);
  try{await until(()=>a.live.status.ready&&b.live.status.ready,'both connected');await f(a,b,server)}finally{a.live.stop();b.live.stop();server.stop()}}
const item=(name,q,u)=>({items:[{name,q,u,need:[],src:'me'}]});
const find=(d,n)=>Object.values(d.s.shop).find(i=>i.name===n&&!i.bought);
const stockOf=(d,n)=>KN.stock(d.s,D).filter(x=>x.lot.name===n&&x.q>0).reduce((s,x)=>s+x.q,0);
const buy=(d,i)=>({itemId:i.id,name:i.name,q:i.q??1,u:i.u||'pack',d:D,stock:{loc:'pantry',date:{kind:'unknown',d:null}}});

test('an item reaches the other device, and a change comes back',()=>pair(async(a,b)=>{
  a.do('shop.add',item('Salmon',600,'g'));await until(()=>find(b,'Salmon'),'arrives');
  b.do('shop.edit',{itemId:find(b,'Salmon').id,q:800,u:'g'});await until(()=>find(a,'Salmon').q===800,'comes back');await quiet(a,b);
}));
test('offline: ticks here and a new item there both survive, shopping ends once',()=>pair(async(a,b)=>{
  for(const n of ['Eggs','Bread','Rice','Leeks','Milk','Tea'])a.do('shop.add',item(n,2,'pc'));await quiet(a,b);
  b.go(true);for(const n of ['Eggs','Bread','Rice','Leeks','Milk'])b.do('shop.check',{itemId:find(b,n).id,checked:true});
  a.do('shop.add',item('Butter',1,'pc'));a.do('shop.edit',{itemId:find(a,'Eggs').id,q:10,u:'pc'});a.do('shop.del',{itemId:find(a,'Tea').id});
  assert.equal(b.box.length,5);b.go(false);await quiet(a,b);
  assert.deepEqual(open(a),['Bread 2pc x','Butter 1pc','Eggs 10pc x','Leeks 2pc x','Milk 2pc x','Rice 2pc x']);
  for(const i of Object.values(b.s.shop).filter(i=>i.checked))b.do('shop.buy',buy(b,i));await quiet(a,b);
  assert.deepEqual(open(a),['Butter 1pc']);assert.equal(stockOf(a,'Eggs'),10);assert.equal(stockOf(a,'Milk'),2);
}));
test('both devices buy the same line while apart: one purchase, one stock',()=>pair(async(a,b)=>{
  a.do('shop.add',item('Milk',2,'pc'));await quiet(a,b);a.go(true);b.go(true);
  for(const d of [a,b])d.do('shop.buy',buy(d,find(d,'Milk')));a.go(false);b.go(false);await quiet(a,b);
  assert.equal(stockOf(a,'Milk'),2);assert.equal(Object.keys(a.s.buys).length,1);assert.deepEqual(open(a),[]);
}));
test('the same thing added on both becomes one line; additions to one line add up',()=>pair(async(a,b)=>{
  a.go(true);b.go(true);a.do('shop.add',item('Milk',1,'l'));b.do('shop.add',item('milk',500,'ml'));a.go(false);b.go(false);await quiet(a,b);
  assert.deepEqual(open(a),['Milk 1.5l']);
  a.go(true);b.go(true);a.do('shop.add',item('Milk',1,'l'));b.do('shop.add',item('Milk',2,'l'));b.do('shop.check',{itemId:find(b,'Milk').id,checked:true});a.go(false);b.go(false);await quiet(a,b);
  assert.deepEqual(open(a),['Milk 4.5l x']);
}));
test('a deleted line does not come back from an old copy, a later change does win',()=>pair(async(a,b)=>{
  a.do('shop.add',item('Bread',1,'pc'));await quiet(a,b);const old=b.save();
  a.do('shop.del',{itemId:find(a,'Bread').id});await quiet(a,b);
  b.s=old.s;b.live.everything();b.go(true);b.go(false);await quiet(a,b);assert.deepEqual(open(a),[]);
}));
test('an answer that got lost sends the same again, and nothing doubles',()=>pair(async(a,b)=>{
  a.do('shop.add',item('Rice',1,'kg'));await quiet(a,b);a.lose=2;a.do('shop.buy',buy(a,find(a,'Rice')));await quiet(a,b);
  assert.equal(Object.keys(b.s.buys).length,1);assert.equal(stockOf(b,'Rice'),1000);
}));
test('closed while offline: what waits is sent after the app opens again',()=>pair(async(a,b,server)=>{
  b.go(true);b.do('shop.add',item('Tea',1,'pack'));b.do('water.add',{d:D,ml:500});const saved=b.save();b.live.stop();assert.ok(saved.box.length>=2);
  const c=device(server,JSON.parse(JSON.stringify(saved)));await quiet(a,c);c.live.stop();
  assert.deepEqual(open(a),['Tea 1pack']);assert.equal(KN.water(a.s,D).ml,500);b.go=()=>{};
}));
test('a planned meal logged on both devices is one entry',()=>pair(async(a,b)=>{
  a.do('recipe.save',{recipe:{name:'Soup',serves:2,ing:[],steps:[],est:{kcal:400}}});await quiet(a,b);const id=Object.keys(a.s.recipes)[0];
  a.go(true);b.go(true);for(const d of [a,b])d.do('diary.add',{d:D,meal:'dinner',slot:D+'.dinner',recipeId:id,q:1,u:'portion'});a.go(false);b.go(false);await quiet(a,b);
  assert.equal(Object.keys(a.s.diary).length,1);
}));
test('undo takes back the own change only, on both devices',()=>pair(async(a,b)=>{
  a.do('shop.add',item('Milk',1,'l'));await quiet(a,b);
  const before=a.s;a.do('shop.buy',buy(a,find(a,'Milk')));const after=a.s;await quiet(a,b);b.do('shop.add',item('Honey',1,'pc'));await quiet(a,b);
  const back=Sync.revert(a.s,KN.withoutChange(a.s,before,after),Date.now());a.live.changed(KN.changedKeys(a.s,back));a.s=back;await quiet(a,b);
  assert.deepEqual(open(b),['Honey 1pc','Milk 1l']);assert.equal(stockOf(b,'Milk'),0);
  // bought again after the undo: counted once, not lost
  b.do('shop.buy',buy(b,find(b,'Milk')));await quiet(a,b);assert.equal(stockOf(a,'Milk'),1000);
}));
test('random changes on both, with cuts, end the same',()=>pair(async(a,b)=>{
  let x=7;const rnd=n=>(x=(x*1103515245+12345)%2147483648)%n,names=['Milk','Eggs','Rice','Tea','Leeks'];
  for(let i=0;i<120;i++){const d=rnd(2)?a:b,l=Object.values(d.s.shop).filter(i=>!i.bought),i1=l[rnd(l.length||1)];
    [()=>d.do('shop.add',item(names[rnd(5)],1+rnd(4),'pc')),()=>i1&&d.do('shop.check',{itemId:i1.id,checked:!i1.checked}),()=>i1&&d.do('shop.edit',{itemId:i1.id,q:1+rnd(9),u:'pc'}),()=>i1&&d.do('shop.del',{itemId:i1.id}),()=>i1&&d.do('shop.buy',buy(d,i1)),()=>d.go(!d.off),()=>wait(rnd(15))][rnd(7)]?.();if(!rnd(4))await wait(3)}
  a.go(false);b.go(false);await quiet(a,b);
}));
test('how fast',()=>pair(async(a,b)=>{
  const ms=[];for(let i=0;i<30;i++){const t=performance.now();a.do('shop.add',item('Thing '+i,1,'pc'));await until(()=>find(b,'Thing '+i),'arrives');ms.push(performance.now()-t)}
  ms.sort((x,y)=>x-y);console.log(`# shopping change to the other device: median ${ms[15].toFixed(0)} ms, slowest ${ms[29].toFixed(0)} ms (${DB?'official emulator':'stand-in'}, same machine)`);
}));
test('configuration and events',()=>{
  assert.deepEqual(Live.readConfig('const firebaseConfig = {\n apiKey: "AIzaSyA1234567890123456789012",\n databaseURL: "https://x-default-rtdb.europe-west1.firebasedatabase.app",\n};'),{apiKey:'AIzaSyA1234567890123456789012',url:'https://x-default-rtdb.europe-west1.firebasedatabase.app'});
  assert.throws(()=>Live.readConfig('apiKey: "AIzaSyA1234567890123456789012", databaseURL: "https://evil.example"'));
  const got=[],r=Live.reader((t,d)=>got.push([t,d]));r('event: pu');r('t\ndata: {"a"');r(':1}\n\nevent: keep-alive\ndata: null\n\n');assert.deepEqual(got,[['put','{"a":1}'],['keep-alive','null']]);
  for(const k of ['shop|a.b/c#$[]','marks|m:Öl 5%'])assert.equal(Live.dec(Live.enc(k)),k);
});

if(!DB)test('a record that the database refuses waits alone, everything else goes on',()=>pair(async(a,b,server)=>{
  server.refuse=/Odd/;for(let i=0;i<9;i++)a.do('shop.add',item(i===4?'Odd':'Item '+i,1,'pc'));
  await until(()=>Object.keys(b.s.shop).length===8,'the other eight');await until(()=>a.status.code==='refused','says so');assert.equal(a.box.length,1);
  a.do('shop.add',item('Later',1,'pc'));await until(()=>find(b,'Later'),'still sends');
  server.refuse=null;a.do('shop.edit',{itemId:find(a,'Odd').id,name:'Even'});await until(()=>find(b,'Even'),'repaired');await quiet(a,b);assert.equal(a.status.state,'ok');
  // rules that let nothing through are named as such
  b.go(true);await wait(20);server.refuse=/./;b.do('shop.add',item('x',1,'pc'));b.go(false);await until(()=>b.status.code==='rules','the rules');
}));
