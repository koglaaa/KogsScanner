'use strict';
// Two and three devices that change the same things while apart: whatever the order in which they hear of each other, they end
// up with the same data, and nothing that one of them did is lost. Run: node --test nutrition/tests/devices.test.js
const test=require('node:test'),assert=require('node:assert/strict');
const KN=require('../core.js'),Sync=require('../sync.js');
const D='2026-12-26',DAY={kind:'unknown',d:null},STOCK={loc:'pantry',date:DAY};
const empty=()=>({v:1,rev:0,foods:{},diary:{},lots:{},moves:{},recipes:{},shop:{},buys:{},profile:{},hints:{},tomb:{},marks:{},water:{},plan:{},media:{},done:[]});
let n=0,T=Date.parse('2026-12-26T08:00:00Z');
const go=(s,t,x,now)=>KN.apply(s,{t,id:'op'+(++n),...x},now||(T+=1000)).state;
const recs=s=>KN.recordKeys(s).map(k=>[k,KN.record(s,k)]);
const meet=(a,b)=>[KN.repair(KN.joinRecords(a,recs(b))),KN.repair(KN.joinRecords(b,recs(a)))];
const text=s=>KN.plain(Object.fromEntries(recs(s).map(([k,r])=>[k,KN.recordText(k,r)])));
const add=(s,name,q,u)=>go(s,'shop.add',{items:[{name,q,u}]});
const lines=s=>Object.values(s.shop).map(i=>`${i.name} ${i.q}${i.u||''} ${i.bought?'bought':i.checked?'ticked':'open'}`).sort();
const line=s=>Object.values(s.shop)[0];
const buy=(s,q,u='l')=>go(s,'shop.buy',{itemId:line(s).id,name:line(s).name,q,u,d:D,stock:STOCK});
const pair=s=>meet(s,empty());
const same=(a,b)=>assert.equal(text(a),text(b),'both devices hold the same');

test('bought on one device while more was added on the other: the rest stays open',()=>{
  let [a,b]=pair(add(empty(),'Milk',1,'l'));
  a=buy(a,1);b=add(b,'Milk',2,'l');[a,b]=meet(a,b);same(a,b);assert.deepEqual(lines(a),['Milk 2l open']);
  // ticked and bought too, then it is done; and a new amount typed into the open line is the new amount
  let c=go(a,'shop.edit',{itemId:line(a).id,q:4});assert.deepEqual(lines(c),['Milk 4l open']);[c,b]=meet(c,b);same(b,c);assert.deepEqual(lines(b),['Milk 4l open']);
  c=buy(c,4);[c,b]=meet(c,b);same(b,c);assert.equal(line(b).bought,true);assert.equal(Object.keys(b.buys).length,2);
});
test('bought on one device while the amount was raised on the other',()=>{
  let [a,b]=pair(add(empty(),'Milk',2,'l'));
  a=buy(a,2);b=go(b,'shop.edit',{itemId:line(b).id,q:5});[a,b]=meet(a,b);same(a,b);assert.deepEqual(lines(a),['Milk 3l open']);
});
test('two parts of one line, bought apart, are two purchases',()=>{
  let [a,b]=pair(add(empty(),'Milk',3,'l'));
  a=buy(a,1);b=buy(b,2);[a,b]=meet(a,b);same(a,b);
  assert.equal(line(a).bought,true);assert.equal(Object.keys(a.buys).length,2);
  assert.equal(KN.stock(a,D).reduce((s,x)=>s+KN.lotQty(a,x.lot.id),0),Object.values(a.lots)[0].unit==='ml'?3000:3);
  // the same purchase confirmed on both is one
  let [c,d]=pair(add(empty(),'Milk',3,'l'));c=buy(c,3);d=buy(d,3);[c,d]=meet(c,d);same(c,d);assert.equal(Object.keys(c.buys).length,1);assert.deepEqual(lines(c),['Milk 3l bought']);
});
test('a line that was joined with another one and ticked elsewhere counts once',()=>{
  let [a,b]=pair(empty());a=add(a,'Milk',1,'l');b=add(b,'Milk',2,'l');
  const own=line(b).id,[joined]=meet(a,b);b=go(b,'shop.check',{itemId:own,checked:true});
  [a,b]=meet(joined,b);[a,b]=meet(a,b);same(a,b);
  assert.equal(Object.values(a.shop).reduce((s,i)=>s+i.q,0),3,lines(a).join());
});
test('undo takes back its own change and leaves what the other device did',()=>{
  let [a,b]=pair(add(empty(),'Milk',1,'l'));
  const before=a;a=go(a,'shop.check',{itemId:line(a).id,checked:true});const after=a;
  [a,b]=meet(a,b);b=go(b,'shop.edit',{itemId:line(b).id,q:5});[a,b]=meet(a,b);
  a=Sync.revert(a,KN.withoutChange(a,before,after),T+=1000);[a,b]=meet(a,b);same(a,b);assert.deepEqual(lines(b),['Milk 5l open']);
  // an addition taken back, while the other device added too
  const x=b;b=add(b,'Milk',1,'l');const y=b;a=add(a,'Milk',2,'l');[a,b]=meet(a,b);assert.deepEqual(lines(b),['Milk 8l open']);
  b=Sync.revert(b,KN.withoutChange(b,x,y),T+=1000);[a,b]=meet(a,b);same(a,b);assert.deepEqual(lines(a),['Milk 7l open']);
  // a purchase taken back
  const p=a;a=buy(a,7);const q=a;[a,b]=meet(a,b);a=Sync.revert(a,KN.withoutChange(a,p,q),T+=1000);[a,b]=meet(a,b);same(a,b);
  assert.deepEqual(lines(b),['Milk 7l open']);assert.equal(KN.stock(b,D).length,0);
});
test('different changes of one recipe, one stock and one entry all stay',()=>{
  let [a,b]=pair(go(empty(),'recipe.save',{recipe:{id:'r',name:'Soup',serves:2,ing:[],steps:['a']}}));
  a=go(a,'recipe.save',{recipe:{...a.recipes.r,fav:true}});b=go(b,'recipe.save',{recipe:{...b.recipes.r,steps:['a','b']}});
  [a,b]=meet(a,b);same(a,b);assert.equal(a.recipes.r.fav,true);assert.deepEqual(a.recipes.r.steps,['a','b']);
  const before=a;a=go(a,'recipe.save',{recipe:{...a.recipes.r,fav:false}});const after=a;[a,b]=meet(a,b);
  b=go(b,'recipe.save',{recipe:{...b.recipes.r,name:'Good soup'}});[a,b]=meet(a,b);
  a=Sync.revert(a,KN.withoutChange(a,before,after),T+=1000);[a,b]=meet(a,b);same(a,b);assert.deepEqual([b.recipes.r.name,b.recipes.r.fav],['Good soup',true]);
  // stock
  [a,b]=pair(go(empty(),'food.save',{food:{id:'rice',name:'Rice',per:'g',n:{kcal:350}}}));
  a=go(a,'lot.add',{foodId:'rice',q:500,u:'g',...STOCK});[a,b]=meet(a,b);const id=Object.keys(a.lots)[0];
  a=go(a,'lot.edit',{lotId:id,loc:'freezer'});b=go(b,'lot.edit',{lotId:id,date:{kind:'best_before',d:'2027-02-01'}});
  [a,b]=meet(a,b);same(a,b);assert.equal(a.lots[id].loc,'freezer');assert.ok(a.lots[id].frozen);assert.equal(a.lots[id].date.d,'2027-02-01');
  // counted on both: one correction
  a=go(a,'lot.set',{lotId:id,q:100});b=go(b,'lot.set',{lotId:id,q:100});[a,b]=meet(a,b);same(a,b);assert.equal(KN.lotQty(a,id),100);
  // eaten here, note there
  a=go(a,'diary.add',{d:D,meal:'lunch',lotId:id,q:40,u:'g'});[a,b]=meet(a,b);const e=Object.keys(a.diary)[0];
  a=go(a,'diary.edit',{entryId:e,q:60});b=go(b,'diary.edit',{entryId:e,note:'nice'});[a,b]=meet(a,b);same(a,b);
  assert.deepEqual([a.diary[e].q,a.diary[e].note,KN.lotQty(a,id)],[60,'nice',40]);
});
test('the later change wins, whatever the clock of a device says',()=>{
  let [a,b]=pair(go(empty(),'recipe.save',{recipe:{id:'r',name:'Soup',serves:1,ing:[],steps:[]}},T+600000));
  b=go(b,'recipe.save',{recipe:{...b.recipes.r,name:'Better soup'}},T+1000);[a,b]=meet(a,b);assert.equal(a.recipes.r.name,'Better soup');same(a,b);
});
test('stock and its changes that arrive in any order and in pieces are not corrected too early',()=>{
  let a=go(empty(),'food.save',{food:{id:'rice',name:'Rice',per:'g',n:{kcal:350}}});
  a=go(a,'lot.add',{foodId:'rice',q:500,u:'g',...STOCK});const id=Object.keys(a.lots)[0];a=go(a,'diary.add',{d:D,meal:'lunch',lotId:id,q:100,u:'g'});
  let b=empty();for(const r of recs(a).reverse())b=KN.joinRecords(b,[r]);b=KN.repair(b);assert.equal(KN.lotQty(b,id),400);same(a,b);
});
test('the same planned meal cooked and eaten on two devices is one meal',()=>{
  let [a,b]=pair(go(empty(),'recipe.save',{recipe:{id:'r',name:'Soup',serves:2,ing:[],steps:[]}}));
  const cook=s=>go(s,'recipe.cook',{recipeId:'r',portions:2,uses:[],date:null,eat:{portions:1,d:D,meal:'dinner',slot:D+'.dinner'}});
  a=cook(a);b=cook(b);[a,b]=meet(a,b);same(a,b);assert.equal(Object.keys(a.diary).length,1);assert.equal(Object.keys(a.lots).length,1);
});
test('an older version of the app that does not know the times of the fields loses nothing',()=>{
  let [a,b]=pair(add(empty(),'Milk',1,'l'));a=add(a,'Milk',2,'l');[a,b]=meet(a,b);
  const l=line(b);b={...b,shop:{[l.id]:{...l,q:6,up:T+=1000}}};[a,b]=meet(a,b);same(a,b);assert.deepEqual(lines(a),['Milk 6l open']);
});
test('clearing the whole list syncs as tombstones and reapplying the operation is harmless',()=>{
  let [a,b]=pair(add(add(empty(),'Milk',1,'l'),'Bread',2,'pc'));
  const op={id:'clear-whole-list',t:'shop.clearAll'},before=Object.keys(a.shop).sort(),cleared=KN.apply(a,op,T+=1000);
  assert.deepEqual(cleared.result.ids.sort(),before);
  a=cleared.state;
  assert.equal(KN.apply(a,op,T+=1000).state,a,'the same operation id is applied only once');
  [a,b]=meet(a,b);[a,b]=meet(a,b);same(a,b);
  assert.deepEqual(lines(a),[]);
  assert.ok(before.every(id=>a.tomb[id]));
});

// many random days: three devices with clocks that are off, hearing of each other now and then and in any order
const RUNS=+process.env.RUNS||300;
test(`${RUNS} random stories end the same on three devices`,()=>{
  let seed=7;const rnd=k=>{seed=(seed*1103515245+12345)&0x7fffffff;return Math.floor(seed/0x7fffffff*k)%k},pick=l=>l[rnd(l.length)];
  for(let run=0;run<RUNS;run++){
    let base=go(empty(),'food.save',{food:{id:'rice',name:'Rice',per:'g',n:{kcal:350}}});
    base=go(base,'recipe.save',{recipe:{id:'r',name:'Soup',serves:2,ing:[],steps:['a']}});base=add(base,'Milk',2,'l');
    base=go(base,'lot.add',{foodId:'rice',q:500,u:'g',...STOCK});
    const dev=[base,base,base],off=[0,-400000,300000],undo=[null,null,null];let now=T+=1e7;const story=[];
    for(let i=0;i<14;i++){
      const w=rnd(3),s=dev[w];now+=rnd(5)*700;
      const open=Object.values(s.shop).filter(x=>!x.bought),any=pick(open.length?open:[null]),lots=KN.stock(s,D).map(x=>x.lot),lot=pick(lots.length?lots:[null]);
      const acts=[['shop.add',{items:[{name:pick(['Milk','Bread']),q:1+rnd(3),u:'l'}]}],any&&['shop.check',{itemId:any.id,checked:!any.checked}],any&&['shop.edit',{itemId:any.id,q:1+rnd(6),u:'l'}],
        any&&any.q&&['shop.buy',{itemId:any.id,name:any.name,q:1+rnd(any.q),u:any.u,d:D,stock:STOCK}],any&&!rnd(3)&&['shop.del',{itemId:any.id}],
        ['recipe.save',{recipe:{...s.recipes.r,...pick([{fav:!!rnd(2)},{name:'Soup '+rnd(9)},{steps:['s'+rnd(9)]}])}}],
        lot&&['lot.edit',{lotId:lot.id,...pick([{loc:pick(['fridge','freezer'])},{date:{kind:'best_before',d:'2027-01-0'+(1+rnd(9))}}])}],lot&&['lot.set',{lotId:lot.id,q:rnd(400)}],
        lot&&lot.foodId&&['diary.add',{d:D,meal:'lunch',lotId:lot.id,q:1+rnd(50),u:'g'}]].filter(Boolean);
      const act=rnd(5);
      if(act===0){const v=(w+1+rnd(2))%3;story.push(w+' hears '+v);const l=recs(dev[v]);let x=s;while(l.length)x=KN.joinRecords(x,l.splice(rnd(l.length),1+rnd(6)));dev[w]=x;continue}
      if(act===1&&undo[w]){story.push(w+' undo');dev[w]=Sync.revert(s,KN.withoutChange(s,...undo[w]),now+off[w]);undo[w]=null;continue}
      const [t,x]=pick(acts);try{const next=go(s,t,x,now+off[w]);story.push(w+' '+t+' '+JSON.stringify(x).slice(0,90));undo[w]=[s,next];dev[w]=next}catch(e){if(!(e instanceof KN.KNError))throw e}
    }
    let round=0;const all=()=>dev.map(text);
    do{for(let w=0;w<3;w++)for(let v=0;v<3;v++)if(v!==w)dev[w]=KN.repair(KN.joinRecords(dev[w],recs(dev[v])))}while(++round<6&&new Set(all()).size>1);
    assert.equal(new Set(all()).size,1,`run ${run} does not settle:\n${story.join('\n')}`);
    const calm=text(dev[0]);dev[0]=KN.repair(KN.joinRecords(dev[0],recs(dev[1])));assert.equal(text(dev[0]),calm,'hearing the same again changes nothing, run '+run);
    for(const l of Object.keys(dev[0].lots))assert.ok(KN.lotQty(dev[0],l)>=0,'no stock below zero, run '+run);
  }
});

// ---- receipts on two devices (MOR-0102) ----
const salmon=()=>{let s=add(empty(),'Salmon',300,'g');return pair(s)};
const bill=(s,x={},row={})=>go(s,'receipt.add',{rid:'r:77',receiptId:'r:77',kind:'receipt',store:'Billa',d:D,total:899,time:'12:00',rows:[{name:'Salmon',printed:'SALMON 300G',cents:899,count:1,q:300,u:'g',stock:true,loc:'fridge',...row}],...x});
const qty=s=>Object.keys(s.lots).reduce((n,id)=>n+KN.lotQty(s,id),0),spent=s=>Object.values(s.buys).filter(b=>!b.reversed&&!b.excluded).reduce((n,b)=>n+(b.cents||0),0);
const calm=(a,b)=>{same(a,b);const [x,y]=meet(a,b);assert.equal(text(x),text(a),'nothing more to say');assert.equal(text(y),text(b))};

test('an empty field and a missing one do not keep two devices apart: the receipt after the purchase',()=>{
  let [a,b]=salmon();a=buy(a,300,'g');[a,b]=meet(a,b);calm(a,b);
  a=bill(a,{},{buyId:Object.keys(a.buys)[0]});
  assert.equal(Object.values(a.buys)[0].unitWarning,null,'the case: a field that is empty on one side and not there on the other');
  [a,b]=meet(a,b);calm(a,b);
  for(const s of [a,b])assert.deepEqual([Object.keys(s.buys).length,spent(s),qty(s)],[1,899,300]);
});
test('one receipt entered on both devices, and once more, is one purchase',()=>{
  let [a,b]=salmon();a=bill(a);b=bill(b);[a,b]=meet(a,b);calm(a,b);
  for(const s of [a,b]){assert.deepEqual([Object.keys(s.buys).length,spent(s),qty(s)],[1,899,300]);assert.throws(()=>bill(s),e=>e.code==='repeat')}
});
test('a receipt taken back on both devices while apart: stock and spending go once, the list is open again, the history stays',()=>{
  let [a,b]=salmon();const id=line(a).id;a=bill(a,{},{itemId:id});[a,b]=meet(a,b);assert.equal(line(b).bought,true);
  a=go(a,'receipt.reverse',{receiptId:'r:77'});b=go(b,'receipt.reverse',{receiptId:'r:77'});[a,b]=meet(a,b);calm(a,b);
  for(const s of [a,b]){assert.deepEqual([qty(s),spent(s),Object.keys(s.buys).length,line(s).bought],[0,0,1,false]);assert.ok(Object.keys(s.lots).every(l=>KN.lotQty(s,l)>=0))}
  a=go(a,'receipt.reverse',{receiptId:'r:77'});[a,b]=meet(a,b);calm(a,b);assert.equal(qty(a),0,'a third time changes nothing');
});
test('a receipt corrected here and taken back there, and one that was eaten from: never less than nothing, and the same on both',()=>{
  let [a,b]=salmon();a=bill(a);[a,b]=meet(a,b);const buyId=Object.keys(a.buys)[0],lotId=a.buys[buyId].lotId;
  a=go(a,'buy.correct',{buyId,q:500,u:'g',cents:1299});b=go(b,'receipt.reverse',{receiptId:'r:77'});[a,b]=meet(a,b);calm(a,b);
  assert.equal(spent(a),0);assert.equal(KN.lotQty(a,lotId),0,'nothing of a receipt that was taken back stays in the pantry');
  let [c,d]=salmon();c=bill(c);[c,d]=meet(c,d);const lot=Object.values(c.buys)[0].lotId;
  c=go(c,'receipt.reverse',{receiptId:'r:77'});d=go(d,'diary.add',{d:D,meal:'lunch',lotId:lot,q:100,u:'g'});[c,d]=meet(c,d);calm(c,d);
  assert.equal(KN.lotQty(c,lot),0);assert.equal(Object.keys(c.diary).length,1,'what was eaten stays in the diary');
});
test('a planned line: taking back a receipt opens what it covered, the plan sent again asks for that amount once',()=>{
  const plan=(s,q)=>go(s,'shop.plan',{plan:'W',items:q?[{name:'Salmon',key:'salmon',q,u:'g',need:['Rice bowl']}]:[]}),open=s=>Object.values(s.shop).filter(i=>!i.bought).map(i=>[i.q,i.plan?.q]);
  for(const [q,stock,left] of [[300,true,0],[200,true,100],[300,false,300],[200,false,300]]){
    let s=plan(empty(),300);s=bill(s,{},{itemId:line(s).id,q,stock});s=plan(s,left);
    assert.deepEqual(open(s),q===300?[]:[[100,100]],`bought ${q}, ${stock?'':'not '}kept`);
    s=go(s,'receipt.reverse',{receiptId:'r:77'});assert.deepEqual(open(s),[[300,300]]);
    const before=text(s);s=plan(s,300);assert.equal(text(s),before);
  }
  // 200 g more than planned stay the person's own
  let s=plan(empty(),300);s=go(s,'shop.edit',{itemId:line(s).id,q:500,u:'g'});s=bill(s,{},{itemId:line(s).id,q:400});s=go(s,'receipt.reverse',{receiptId:'r:77'});s=plan(s,300);assert.deepEqual(open(s),[[500,300]]);
});
