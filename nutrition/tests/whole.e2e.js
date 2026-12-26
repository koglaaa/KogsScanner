// The three stories the app is made for, played on a computer and a phone that share one database and one Drive (stand-ins on
// this computer). NODE_PATH=/opt/node-tools/node_modules node nutrition/tests/whole.e2e.js [folder for screenshots]
'use strict';
const assert=require('assert'),{world,until}=require('./devices.js');
const b=(p,name)=>p.getByRole('button',{name,exact:true});
const picture=(p,color)=>p.evaluate(color=>{const c=document.createElement('canvas');c.width=1600;c.height=1200;const x=c.getContext('2d');x.fillStyle=color;x.fillRect(0,0,1600,1200);return c.toDataURL('image/jpeg').split(',')[1]},color);
const give=async(p,click,b64)=>{const [ch]=await Promise.all([p.waitForEvent('filechooser'),p.click(click)]);await ch.setFiles({name:'IMG_0001.jpg',mimeType:'image/jpeg',buffer:Buffer.from(b64,'base64')})};
const run=(p,op)=>p.evaluate(op=>App.run(op),op),get=(p,f,a)=>p.evaluate(f,a);
const shop=p=>get(p,()=>Object.fromEntries(Object.values(Store.state.shop).map(i=>[i.name,`${i.q}${i.u} ${i.bought?'bought':i.checked?'basket':'open'}`])));
const type=async(p,t)=>{const i=p.locator('.ps-add input');if(await i.count()){await i.fill(t);await i.press('Enter')}else{await p.getByLabel('Add to the list').fill(t);await p.keyboard.press('Enter')}};
const all=p=>get(p,()=>KN.plain(Object.fromEntries(KN.recordKeys(Store.state).map(k=>[k,KN.recordText(k,KN.record(Store.state,k))]))));
async function agree(...l){await until(async()=>{const x=await Promise.all(l.map(all)),s=await Promise.all(l.map(p=>get(p,()=>Syncing.state().s)));return x.every(t=>t===x[0])&&s.every(v=>v==='ok')},'both devices hold the same',15000)}
async function pair(f){const w=await world({shots:process.argv[2]});try{const phone=await w.device('phone',{hash:'#shopping'}),desk=await w.device('desk',{width:1280,height:800,hash:'#shopping'});
  for(const p of [phone,desk])await until(()=>get(p,()=>Syncing.state().s==='ok'),'connected');await f(phone,desk,w);assert.deepEqual([phone.errors,desk.errors],[[],[]])}finally{await w.close()}}

const stories={
  async shopping(){await pair(async(phone,desk)=>{
    await type(desk,'600g Salmon');await phone.locator('.ps-row',{hasText:'Salmon'}).waitFor(); // 1, 2
    await run(phone,{t:'shop.edit',itemId:await get(phone,()=>Object.values(Store.state.shop)[0].id),q:800,u:'g'});await desk.getByText('800 g').first().waitFor(); // 3, 4
    for(const t of ['6 Eggs','1l Milk','500g Rice','2 Leeks','1 Bread'])await type(desk,t);await phone.locator('.ps-row',{hasText:'Bread'}).waitFor();
    await phone.offline(true);await phone.evaluate(()=>dispatchEvent(new Event('offline'))); // 5
    for(const n of ['Eggs','Milk','Rice','Leeks','Bread'])await phone.locator('.ps-row',{hasText:n}).locator('input').click(); // 6
    await type(desk,'250g Butter');await run(desk,{t:'shop.edit',itemId:await get(desk,()=>Object.values(Store.state.shop).find(i=>i.name==='Eggs').id),q:10}); // 7
    assert.match((await shop(desk)).Eggs,/open/);await phone.offline(false);await phone.evaluate(()=>dispatchEvent(new Event('online'))); // 8
    await agree(phone,desk);let s=await shop(desk);assert.deepEqual(s,{Salmon:'800g open',Eggs:'10pc basket',Milk:'1l basket',Rice:'500g basket',Leeks:'2pc basket',Bread:'1pc basket',Butter:'250g open'}); // 9
    await phone.click('.ps-bar');await phone.waitForSelector('.ps-buy');await phone.shot('shopping-finish');await b(phone,'Move 5 to Pantry').dblclick().catch(()=>{}); // 10
    await agree(phone,desk);const stock=p=>get(p,()=>KN.stock(Store.state,App.today()).map(x=>x.lot.name+' '+P.lotQty(x.q,x.lot)).sort());
    const l=await stock(desk);assert.equal(l.length,5,l.join());assert.deepEqual(await stock(phone),l);assert.equal(await get(desk,()=>Object.keys(Store.state.buys).length),5); // 11
    await phone.reload();await desk.reload();await agree(phone,desk);assert.deepEqual(await stock(desk),l);s=await shop(phone);assert.equal(s.Salmon,'800g open');assert.equal(s.Butter,'250g open')})}, // 12, 13
  async photography(){await pair(async(phone,desk,w)=>{
    await run(desk,{t:'recipe.save',recipe:{id:'r1',name:'Teriyaki salmon with rice',serves:2,ing:[{n:'Rice',q:200,u:'g'}],steps:['Cook.']}});await until(()=>get(phone,()=>!!Store.state.recipes.r1),'recipe');
    await phone.go('#cook/r1');await phone.waitForSelector('.ck-name');const t=Date.now();await phone.click('[data-k=ck-photo]');await give(phone,'[data-k=ph-camera]',await picture(phone,'#c52')); // 1
    await until(()=>get(phone,()=>!!Photos.cover('r1')),'shown here');console.log(`     photo shown after ${Date.now()-t} ms, picking included`); // 2
    const m=await get(phone,()=>Store.state.media['cover:r1']);assert.match(m.name,/^Teriyaki salmon with rice — \d{4}-\d\d-\d\d — \w{4}\.(webp|jpg)$/); // 3
    await until(()=>get(desk,()=>!!Photos.cover('r1')),'on the computer',15000);const files=()=>[...w.script.files.values()].filter(f=>f.bytes);assert.equal(files().length,1); // 4, 5
    const names=[...w.script.files.values()].filter(f=>!f.bytes).map(f=>f.name).sort();assert.deepEqual(names,['Backups','Meal History','Morrow','Products','Receipts','Recipes','Table'],'each folder once');
    await run(desk,{t:'recipe.save',recipe:{...await get(desk,()=>Store.state.recipes.r1),name:'Salmon bowl'}});await until(()=>get(phone,()=>Store.state.recipes.r1.name==='Salmon bowl'&&!!Photos.cover('r1')),'renamed, same photo'); // 6, 7
    const first=await get(phone,()=>Photos.card('cover:r1'));await desk.evaluate(async d=>{await Photos.add({kind:'cover',ref:'r1',file:'data:image/jpeg;base64,'+d,title:'Salmon bowl'})},await picture(desk,'#25c'));
    await until(()=>get(phone,f=>Photos.card('cover:r1')&&Photos.card('cover:r1')!==f,first),'replacement on the phone',15000); // 8, 9
    await phone.offline(true);await phone.evaluate(async d=>{await Photos.add({kind:'cover',ref:'r1',file:'data:image/jpeg;base64,'+d,title:'Salmon bowl'})},await picture(phone,'#2a5'));const mine=await get(phone,()=>Photos.card('cover:r1')); // 10
    assert.equal(await get(phone,()=>Store.state.media['cover:r1'].file),null);await phone.offline(false);await phone.reload();assert.equal(await get(phone,()=>Photos.card('cover:r1'))||mine,mine); // 11
    const v=await get(phone,()=>Store.state.media['cover:r1'].v);await until(()=>get(desk,v=>Store.state.media['cover:r1'].v===v&&!!Photos.card('cover:r1'),v),'the offline photo on the computer',15000);
    assert.equal(files().length,3);assert.ok(![...w.live.data.values()].some(x=>/data:image|base64/.test(x.j)),'no picture in the database')})},
  async food(){await pair(async(phone,desk)=>{
    await run(desk,{t:'food.save',food:{id:'rice',name:'Rice',per:'g',n:{kcal:350,protein:7}}});await run(desk,{t:'food.save',food:{id:'salmon',name:'Salmon',per:'g',n:{kcal:200,protein:20}}});
    await run(desk,{t:'lot.add',foodId:'rice',q:500,u:'g',loc:'pantry',date:{kind:'unknown',d:null}});
    await run(desk,{t:'recipe.save',recipe:{id:'r1',name:'Teriyaki salmon with rice',serves:2,total:25,keeps:3,ing:[{n:'Rice',q:200,u:'g',foodId:'rice'},{n:'Salmon',q:300,u:'g',foodId:'salmon'}],steps:['Cook the rice.','Fry the salmon for 5 min.']}});
    const today=await get(desk,()=>App.today());await run(desk,{t:'plan.set',d:today,meal:'dinner',kind:'cook',recipeId:'r1',portions:2}); // 1
    await phone.go('#today');await phone.locator('.pt-meal',{hasText:'Teriyaki'}).waitFor();await phone.shot('food-today');
    await phone.click('.pt-miss');await phone.shot('food-missing');await phone.locator('.sheet button',{hasText:/Add .*Shopping/}).first().click();await agree(phone,desk);assert.deepEqual(await shop(desk),{Salmon:'300g open'}); // 2
    await phone.keyboard.press('Escape');await phone.go('#shopping');await phone.locator('.ps-row input').first().click(); // 3
    await phone.click('.ps-bar');await b(phone,'Move 1 to Pantry').click(); // 4
    await phone.go('#receipt');await phone.getByLabel('Text of the receipt').fill(['BILLA AG','SALMON 300G   8,99 B','SUMME   8,99','Datum: '+today.split('-').reverse().join('.')+' 12:00'].join('\n'));await b(phone,'Read this text').click();await phone.getByText('1 matching').waitFor();await phone.shot('food-receipt'); // 5
    await phone.locator('[data-k=save]').click();await phone.locator('.toast',{hasText:'spent'}).waitFor();await agree(phone,desk);
    const qty=(p,id)=>get(p,id=>KN.stock(Store.state,App.today()).filter(x=>x.lot.foodId===id).reduce((s,x)=>s+x.q,0),id);
    assert.equal(await qty(desk,'salmon'),300,'bought once');assert.deepEqual(await get(desk,()=>Object.values(Store.state.buys).map(x=>x.cents)),[899]); // 6
    await phone.go('#cook/r1');await phone.waitForSelector('.ck-name');await phone.getByText('All at home').first().waitFor(); // 7
    await phone.click('[data-k=pn0]');assert.match(await phone.locator('.ck-ing').innerText(),/150 g/);await phone.click('[data-k=pn1]'); // 8
    await phone.click('[data-k=ck-go]');await phone.waitForSelector('.cm');await phone.click('[data-k=cm-next]');await phone.click('[data-k=cm-next]');await phone.waitForSelector('[data-k=ck-save]'); // 9
    await give(phone,'[data-k=ck-camera]',await picture(phone,'#a63'));await phone.waitForSelector('.ck-done-photo .ph-shot');await phone.shot('food-done'); // 10
    await phone.click('[data-k=ck-save]');await phone.waitForSelector('.sheet',{state:'detached'});await agree(phone,desk); // 11, 12
    for(const p of [phone,desk]){ // 13, 14
      assert.deepEqual([await qty(p,'rice'),await qty(p,'salmon')],[300,0],p.name);
      const s=await p.state(),lot=Object.values(s.lots).find(l=>l.kind==='batch'),e=Object.values(s.diary);assert.equal(await get(p,id=>KN.lotQty(Store.state,id),lot.id),1);
      assert.equal(e.length,1);assert.equal(Math.round(e[0].n.kcal),650);assert.equal(e[0].slot,today+'.dinner');assert.equal(Object.values(s.media).filter(m=>m.kind==='meal').length,1)}
    await phone.go('#today');await phone.locator('.pt-meal.s-eaten',{hasText:'Teriyaki'}).waitFor();await phone.shot('food-eaten')})},
};
(async()=>{
  let code=0;
  await Promise.all(Object.entries(stories).map(async([name,f])=>{if(process.env.ONLY&&process.env.ONLY!==name)return;try{await f();console.log('ok   '+name)}catch(e){code=1;console.log('FAIL '+name,e)}}));
  process.exit(code);
})();
