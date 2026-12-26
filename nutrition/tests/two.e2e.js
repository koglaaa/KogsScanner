// Two real browsers, one kitchen. NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/two.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world,until}=require('./devices.js');
(async()=>{
  const w=await world({shots:process.argv[2]});let code=0;
  try{
    const phone=await w.device('phone'),desk=await w.device('desk',{width:1280,height:800});
    const add=(p,name,q,u)=>p.evaluate(([name,q,u])=>App.run({t:'shop.add',items:[{name,q,u}]}),[name,q,u]),find=(p,name)=>p.evaluate(n=>Object.values(Store.state.shop).find(i=>i.name===n)||null,name);
    const ready=p=>until(()=>p.evaluate(()=>Syncing.state().s==='ok'),'synced');
    await ready(phone);await ready(desk);console.log('ok   both connected');
    const times=[];
    for(let i=0;i<12;i++){const [a,b]=i%2?[phone,desk]:[desk,phone];const t=Date.now();await add(a,'Item '+i,i+1,'pc');await b.waitForFunction(n=>Object.values(Store.state.shop).some(x=>x.name===n),'Item '+i,{polling:5});times.push(Date.now()-t)}
    times.sort((a,b)=>a-b);console.log(`ok   a new item on the other device: median ${times[6]} ms, slowest ${times.at(-1)} ms (one computer, no real network)`);
    await phone.offline(true);await phone.evaluate(()=>dispatchEvent(new Event('offline')));
    const id=(await find(phone,'Item 1')).id;await phone.evaluate(id=>App.run({t:'shop.check',itemId:id,checked:true}),id);await add(desk,'From the desk',1,'pc');
    await until(()=>phone.evaluate(()=>Syncing.state().s==='offline'),'says offline');assert.ok(!(await find(desk,'Item 1')).checked);
    await phone.offline(false);await until(async()=>(await find(desk,'Item 1')).checked&&await find(phone,'From the desk'),'both sides after offline',15000);console.log('ok   offline tick and a new item from the other side meet');
    // a photo: at once here, then in Drive, then there
    const png=await phone.evaluate(()=>{const c=document.createElement('canvas');c.width=2400;c.height=1800;const x=c.getContext('2d');x.fillStyle='#c52';x.fillRect(0,0,2400,1800);return c.toDataURL('image/jpeg',.9)});
    await phone.evaluate(()=>App.run({t:'recipe.save',recipe:{id:'r1',name:'Lachs mit Reis',serves:2,ing:[{n:'Rice',q:200,u:'g'}],steps:['Cook.']}}));
    const ms=await phone.evaluate(async d=>{const f=new File([await (await fetch(d)).blob()],'IMG.jpg',{type:'image/jpeg'}),t=performance.now();await Photos.add({kind:'cover',ref:'r1',file:f,title:'Lachs mit Reis'});return Math.round(performance.now()-t)},png);
    assert.ok(await phone.evaluate(()=>!!Pictures.get('r1')));
    const there=await until(()=>desk.evaluate(()=>!!Pictures.get('r1')),'photo on the other device',15000);
    const m=await desk.evaluate(()=>Store.state.media['cover:r1']);assert.match(m.name,/^Lachs mit Reis — \d{4}-\d\d-\d\d — \w{4}\.webp$/);assert.equal(m.w,1600);
    const kept=[...w.script.files.values()].filter(f=>f.bytes);assert.equal(kept.length,1);assert.ok(!JSON.stringify([...w.live.data.values()]).includes('data:image'));
    assert.ok((await desk.evaluate(()=>Photos.detail('cover:r1'))).startsWith('data:image'));
    console.log(`ok   photo kept in ${ms} ms, in Drive once, on the other device after ${there} ms`);
    // Drive is away: the photo waits and goes out by itself; a replaced photo is not mixed up with the first
    w.googleDown=true;await phone.evaluate(async d=>{const c=document.createElement('canvas');c.width=900;c.height=900;const x=c.getContext('2d');x.fillStyle='#25c';x.fillRect(0,0,900,900);await Photos.add({kind:'cover',ref:'r1',file:c.toDataURL('image/jpeg'),title:'Lachs mit Reis'})});
    await until(()=>desk.evaluate(v=>Store.state.media['cover:r1'].v!==v,m.v),'the record arrives');assert.equal(await desk.evaluate(()=>Store.state.media['cover:r1'].file),null);
    w.googleDown=false;await phone.reload();await until(()=>desk.evaluate(()=>!!Photos.card('cover:r1')),'second photo',15000);
    assert.equal([...w.script.files.values()].filter(f=>f.bytes).length,2);console.log('ok   photo waits for Drive over a restart, then arrives');
    // one of two photos was deleted in Drive: the other still comes, and the first is sent again by who has it
    await phone.evaluate(async()=>{App.run({t:'recipe.save',recipe:{id:'r2',name:'Zweites',serves:1,ing:[],steps:[]}});const c=document.createElement('canvas');c.width=c.height=500;c.getContext('2d').fillRect(0,0,500,500);await Photos.add({kind:'cover',ref:'r2',file:c.toDataURL('image/jpeg'),title:'Zweites'})});
    await until(()=>phone.evaluate(()=>['r1','r2'].every(i=>Store.state.media['cover:'+i]?.file)),'both in Drive');
    w.script.files.delete(await phone.evaluate(()=>Store.state.media['cover:r1'].file));
    const third=await w.device('third',{width:820,height:900});await until(()=>third.evaluate(()=>!!Photos.card('cover:r2')&&!!Photos.card('cover:r1')),'both photos on a third device',20000);
    assert.deepEqual(third.errors,[]);console.log('ok   a photo deleted in Drive holds up nothing and comes back');await third.close();
    await phone.shot('today');await desk.shot('today');await phone.go('#more/sync');await phone.shot('sync');
    const demo=await w.device('example',{example:true});assert.equal(await demo.evaluate(()=>Object.keys(Store.state.recipes).length),30);assert.equal(await demo.evaluate(()=>localStorage.getItem('kogsnutrition-v1')),null);await demo.shot('today');
    await demo.go('#shopping');await demo.shot('shopping');console.log('ok   example: in memory only');
    for(const p of [phone,desk,demo])assert.deepEqual(p.errors,[],p.name);
  }catch(e){code=1;console.log('FAIL',e)}
  await w.close();process.exit(code);
})();
